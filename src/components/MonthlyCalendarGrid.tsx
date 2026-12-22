import React, { useEffect, useMemo, useState } from 'react';
import { PersonalEvent, ScheduleEntry, StudyEntry } from '../types';
import {
  WEEKDAY_DISPLAY,
  formatCoveredShiftLabel,
  getWeekdayKeyFromDate,
  resolveScheduleIsoDate
} from '../utils/scheduleParser';
import {
  STUDY_SESSION_SHORT,
  formatStudyTimeRange,
  parseFlexibleStudyDate
} from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  findEventConflicts,
  formatEventTimeDisplay,
  getEffectiveEventDate
} from '../utils/eventHelpers';
import {
  LunarDateInfo,
  VietnameseHoliday,
  getLunarDateFromDate,
  getVietnameseHolidaysForDate
} from '../utils/vietnameseLunar';

export type CalendarViewMode = 'list' | 'week' | 'month' | 'year';

interface MonthlyCalendarGridProps {
  mode: 'work' | 'study' | 'events' | 'unified';
  workSchedules: ScheduleEntry[];
  studyEntries?: StudyEntry[];
  events?: PersonalEvent[];
  compact?: boolean;
  initialYear?: number;
  initialMonth?: number;
  onAddCoveredShift?: (isoDate: string) => void;
  onEditShift?: (entry: ScheduleEntry) => void;
  onEditStudy?: (entry: StudyEntry) => void;
  onEditEvent?: (event: PersonalEvent) => void;
  onHaptic?: () => void;
}

interface DayBucket {
  isoKey: string;
  dateObj: Date;
  weekdayKey: string;
  inCurrentMonth: boolean;
  isToday: boolean;
  shifts: ScheduleEntry[];
  studies: StudyEntry[];
  events: PersonalEvent[];
  lunar: LunarDateInfo;
  holidays: VietnameseHoliday[];
  hasConflict: boolean;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

function toIsoDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatFullDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function resolveDatedEntryForMonth(
  rawDate: string | undefined,
  fallbackText: string | undefined,
  viewYear: number,
  now: Date
): string | null {
  const candidate = (rawDate || '').trim() || (fallbackText || '').trim();
  if (!candidate) return null;

  // Check if the text has an explicit 4-digit year
  const hasExplicitYear = /\b20\d{2}\b/.test(candidate);
  const parsed = parseFlexibleStudyDate(candidate);
  if (!parsed) return null;

  if (hasExplicitYear) {
    return parsed.isoDate;
  }

  // For DD/MM without year, anchor to the viewed year if it aligns with nearby calendar context
  const day = parsed.dateObj.getDate();
  const month = parsed.dateObj.getMonth();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let inferred = new Date(now.getFullYear(), month, day);
  // If more than 60 days in the past (e.g. today is Dec and date is Jan), roll into next year
  if (inferred.getTime() < todayStart.getTime() - 60 * 86400000) {
    inferred = new Date(now.getFullYear() + 1, month, day);
  }
  if (inferred.getFullYear() === viewYear) {
    return toIsoDateKey(inferred);
  }
  return toIsoDateKey(inferred);
}

export const MonthlyCalendarGrid: React.FC<MonthlyCalendarGridProps> = ({
  mode,
  workSchedules,
  studyEntries = [],
  events = [],
  compact = false,
  initialYear,
  initialMonth,
  onAddCoveredShift,
  onEditShift,
  onEditStudy,
  onEditEvent,
  onHaptic
}) => {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toIsoDateKey(now), [now]);

  const [viewYear, setViewYear] = useState<number>(() => initialYear ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => initialMonth ?? now.getMonth()); // 0-indexed
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);

  useEffect(() => {
    if (typeof initialYear === 'number') setViewYear(initialYear);
    if (typeof initialMonth === 'number') setViewMonth(initialMonth);
  }, [initialYear, initialMonth]);

  const isViewingCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const handlePrevMonth = () => {
    onHaptic?.();
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    onHaptic?.();
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    onHaptic?.();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedIso(todayIso);
  };

  // Find nearest upcoming month with items (helpful jump shortcut when current month is empty)
  const nextUpcomingMonthHint = useMemo(() => {
    const candidates: Date[] = [];
    if (mode === 'events' || mode === 'unified') {
      for (const ev of events) {
        const eff = getEffectiveEventDate(ev, now);
        if (eff && eff.diffDays >= 0) candidates.push(eff.dateObj);
      }
    }
    if (mode === 'study' || mode === 'unified') {
      for (const st of studyEntries) {
        if (!st.dateStr) continue;
        const parsed = parseFlexibleStudyDate(st.dateStr);
        if (parsed && parsed.dateObj.getTime() >= now.getTime() - 86400000) {
          candidates.push(parsed.dateObj);
        }
      }
    }
    candidates.sort((a, b) => a.getTime() - b.getTime());
    const firstDifferent = candidates.find(
      (d) => d.getFullYear() !== viewYear || d.getMonth() !== viewMonth
    );
    return firstDifferent || null;
  }, [mode, events, studyEntries, now, viewYear, viewMonth]);

  // Build 35 or 42 calendar cells starting on Monday (T2)
  const { cells, monthItemCount, monthCoveredCount, monthHolidayCount } = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to Monday-first offset (0 = Mon ... 6 = Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

    // Pre-index dated shifts
    const shiftsByIso = new Map<string, ScheduleEntry[]>();
    if (mode === 'work' || mode === 'unified') {
      for (const sh of workSchedules) {
        const hasExplicitYear = /\b20\d{2}\b/.test(`${sh.dateStr || ''} ${sh.dayLabel || ''}`);
        const iso = hasExplicitYear
          ? resolveScheduleIsoDate(sh, viewYear)
          : resolveDatedEntryForMonth(sh.dateStr, sh.dayLabel, viewYear, now);
        if (iso) {
          const list = shiftsByIso.get(iso) || [];
          list.push(sh);
          shiftsByIso.set(iso, list);
        }
      }
    }

    // Pre-index studies (both dated & weekly recurring without dateStr)
    const datedStudiesByIso = new Map<string, StudyEntry[]>();
    const recurringStudiesByWk = new Map<string, StudyEntry[]>();
    if (mode === 'study' || mode === 'unified') {
      for (const st of studyEntries) {
        const iso = resolveDatedEntryForMonth(st.dateStr, undefined, viewYear, now);
        if (iso) {
          const list = datedStudiesByIso.get(iso) || [];
          list.push(st);
          datedStudiesByIso.set(iso, list);
        } else if (st.weekdayKey) {
          const list = recurringStudiesByWk.get(st.weekdayKey) || [];
          list.push(st);
          recurringStudiesByWk.set(st.weekdayKey, list);
        }
      }
    }

    // Pre-index events
    const eventsByIso = new Map<string, PersonalEvent[]>();
    const yearlyEventsByMd = new Map<string, PersonalEvent[]>();
    const conflictEventIds = new Set<string>();
    if (mode === 'events' || mode === 'unified') {
      for (const ev of events) {
        const conf = findEventConflicts(ev, workSchedules, studyEntries);
        if (conf.total > 0) conflictEventIds.add(ev.id);

        if (ev.repeatYearly) {
          const parsed = parseFlexibleStudyDate(ev.dateStr);
          if (parsed) {
            const mdKey = `${String(parsed.dateObj.getMonth() + 1).padStart(2, '0')}-${String(
              parsed.dateObj.getDate()
            ).padStart(2, '0')}`;
            const list = yearlyEventsByMd.get(mdKey) || [];
            list.push(ev);
            yearlyEventsByMd.set(mdKey, list);
          }
        } else {
          const eff = getEffectiveEventDate(ev, now);
          if (eff) {
            const iso = toIsoDateKey(eff.dateObj);
            const list = eventsByIso.get(iso) || [];
            list.push(ev);
            eventsByIso.set(iso, list);
          }
        }
      }
    }

    const built: DayBucket[] = [];
    let countInMonth = 0;
    let coveredInMonth = 0;
    let holidaysInMonth = 0;

    for (let i = 0; i < totalCells; i++) {
      const dateObj = new Date(viewYear, viewMonth, 1 - startOffset + i);
      const isoKey = toIsoDateKey(dateObj);
      const weekdayKey = getWeekdayKeyFromDate(dateObj);
      const inCurrentMonth = dateObj.getMonth() === viewMonth;
      const mdKey = `${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(
        dateObj.getDate()
      ).padStart(2, '0')}`;

      const lunar = getLunarDateFromDate(dateObj);
      const holidays = getVietnameseHolidaysForDate(dateObj, lunar);

      const dayShifts = shiftsByIso.get(isoKey) || [];
      const dayStudies = [
        ...(datedStudiesByIso.get(isoKey) || []),
        ...(inCurrentMonth ? recurringStudiesByWk.get(weekdayKey) || [] : [])
      ];
      const dayEvents = [
        ...(eventsByIso.get(isoKey) || []),
        ...(yearlyEventsByMd.get(mdKey) || [])
      ];

      const hasConflict =
        dayEvents.some((ev) => conflictEventIds.has(ev.id)) ||
        (dayShifts.length > 0 &&
          dayStudies.length > 0 &&
          dayShifts.some((sh) => sh.shiftType !== 'off' && !sh.isCoveredByOther));

      if (inCurrentMonth) {
        countInMonth += dayShifts.length + dayStudies.length + dayEvents.length;
        coveredInMonth += dayShifts.filter((s) => s.isCoveredByOther).length;
        holidaysInMonth += holidays.length;
      }

      built.push({
        isoKey,
        dateObj,
        weekdayKey,
        inCurrentMonth,
        isToday: isoKey === todayIso,
        shifts: dayShifts,
        studies: dayStudies,
        events: dayEvents,
        lunar,
        holidays,
        hasConflict
      });
    }

    return {
      cells: built,
      monthItemCount: countInMonth,
      monthCoveredCount: coveredInMonth,
      monthHolidayCount: holidaysInMonth
    };
  }, [viewYear, viewMonth, mode, workSchedules, studyEntries, events, now, todayIso]);

  const selectedDay = useMemo(() => {
    const exact = cells.find((c) => c.isoKey === selectedIso);
    if (exact) return exact;
    return (
      cells.find((c) => c.isToday) ||
      cells.find(
        (c) =>
          c.inCurrentMonth &&
          c.shifts.length + c.studies.length + c.events.length > 0
      ) ||
      cells.find((c) => c.inCurrentMonth) ||
      cells[0]
    );
  }, [cells, selectedIso]);

  const selectedTotal =
    selectedDay.shifts.length + selectedDay.studies.length + selectedDay.events.length;

  return (
    <div className="flex flex-col">
      {/* Month Navigator Bar */}
      <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/50 dark:bg-dark-background/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Tháng trước"
            className="w-8 h-8 rounded-[9px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_left
            </span>
          </button>

          <span className="min-w-[126px] text-center text-[13.5px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
            Tháng {String(viewMonth + 1).padStart(2, '0')} / {viewYear}
          </span>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Tháng sau"
            className="w-8 h-8 rounded-[9px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_right
            </span>
          </button>

          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={handleGoToday}
              className="h-8 px-2.5 rounded-[9px] border border-[#C7DDFC] dark:border-[#2C4978] bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] text-[12px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Hôm nay
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          {monthHolidayCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[11px] font-semibold tabular-nums">
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                celebration
              </span>
              <span>{monthHolidayCount} ngày lễ</span>
            </span>
          )}
          {monthCoveredCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 text-[11px] font-semibold tabular-nums">
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                swap_horiz
              </span>
              <span>{monthCoveredCount} làm hộ</span>
            </span>
          )}
          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {monthItemCount > 0 ? `${monthItemCount} lịch trong tháng` : 'Chưa có lịch tháng này'}
          </span>
          {monthItemCount === 0 && nextUpcomingMonthHint && (
            <button
              type="button"
              onClick={() => {
                onHaptic?.();
                setViewYear(nextUpcomingMonthHint.getFullYear());
                setViewMonth(nextUpcomingMonthHint.getMonth());
                setSelectedIso(toIsoDateKey(nextUpcomingMonthHint));
              }}
              className="text-[12px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] hover:underline whitespace-nowrap cursor-pointer"
            >
              Đến T{String(nextUpcomingMonthHint.getMonth() + 1).padStart(2, '0')}/
              {nextUpcomingMonthHint.getFullYear()} →
            </button>
          )}
        </div>
      </div>

      {/* 7-Column Calendar Matrix */}
      <div className={compact ? 'p-2.5' : 'p-2.5 sm:p-4'}>
        {/* Weekday Column Labels */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1.5">
          {WEEKDAY_HEADERS.map((wk, idx) => (
            <div
              key={wk}
              className={`text-center text-[11px] sm:text-[12px] font-semibold py-1 ${
                idx >= 5
                  ? 'text-rose-600/85 dark:text-rose-400/85'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {wk}
            </div>
          ))}
        </div>

        {/* Date Cells */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {cells.map((cell) => {
            const isSelected = selectedDay.isoKey === cell.isoKey;
            const total = cell.shifts.length + cell.studies.length + cell.events.length;
            const hasHoliday = cell.holidays.length > 0;
            const hasPublicHoliday = cell.holidays.some((h) => h.isPublicHoliday);

            // Compact chips for desktop cells
            const hasCoveredShift = cell.shifts.some((sh) => sh.isCoveredByOther);
            const chips: { key: string; label: string; tone: string }[] = [];
            for (const hol of cell.holidays) {
              chips.push({
                key: `hol-${hol.id}`,
                label: hol.shortName,
                tone: hol.isPublicHoliday
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold'
                  : 'bg-orange-500/12 text-orange-700 dark:text-orange-300'
              });
            }
            for (const sh of cell.shifts) {
              chips.push({
                key: `sh-${sh.id}`,
                label: sh.isCoveredByOther
                  ? sh.coveredBy?.trim()
                    ? `Làm hộ: ${sh.coveredBy.trim()}`
                    : `Làm hộ · ${sh.shiftName}`
                  : sh.shiftName,
                tone: sh.isCoveredByOther
                  ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 font-semibold'
                  : sh.shiftType === 'off'
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              });
            }
            for (const st of cell.studies) {
              chips.push({
                key: `st-${st.id}`,
                label: st.subject,
                tone: 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
              });
            }
            for (const ev of cell.events) {
              chips.push({
                key: `ev-${ev.id}`,
                label: ev.title,
                tone: 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
              });
            }

            return (
              <button
                key={cell.isoKey}
                type="button"
                onClick={() => {
                  onHaptic?.();
                  setSelectedIso(cell.isoKey);
                  if (!cell.inCurrentMonth) {
                    setViewYear(cell.dateObj.getFullYear());
                    setViewMonth(cell.dateObj.getMonth());
                  }
                }}
                className={`relative rounded-[10px] sm:rounded-[11px] border p-1 ${
                  compact ? 'min-h-[46px]' : 'sm:p-1.5 min-h-[56px] sm:min-h-[88px]'
                } flex flex-col justify-between text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-light-primary dark:border-dark-primary bg-[#F2F7FF] dark:bg-[#16233B] ring-1 ring-light-primary/30 dark:ring-dark-primary/30'
                    : cell.hasConflict
                    ? 'border-delete-red/40 bg-[#FFF5F5] dark:bg-[#241519]'
                    : hasCoveredShift && cell.inCurrentMonth
                    ? 'border-amber-500/45 bg-amber-500/[0.06] dark:bg-amber-400/[0.07] hover:border-amber-500/70'
                    : hasPublicHoliday && cell.inCurrentMonth
                    ? 'border-rose-500/35 bg-rose-500/[0.04] dark:bg-rose-400/[0.06] hover:border-rose-500/60'
                    : cell.inCurrentMonth
                    ? 'border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-light-surface dark:bg-dark-surface hover:border-light-primary/50 dark:hover:border-dark-primary/50'
                    : 'border-transparent bg-light-background/55 dark:bg-dark-background/35 opacity-45 hover:opacity-75'
                }`}
              >
                <div className="w-full flex items-center justify-between gap-0.5">
                  <span
                    className={`w-5.5 h-5.5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[11px] sm:text-[12px] font-semibold tabular-nums leading-none shrink-0 ${
                      cell.isToday
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : hasPublicHoliday && cell.inCurrentMonth
                        ? 'text-rose-600 dark:text-rose-400 font-bold'
                        : cell.inCurrentMonth
                        ? 'text-light-on-surface dark:text-dark-on-surface'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {cell.dateObj.getDate()}
                  </span>
                  <div className="flex items-center gap-0.5 min-w-0">
                    <span
                      className={`text-[9px] sm:text-[10px] leading-none tabular-nums truncate ${
                        hasPublicHoliday && cell.inCurrentMonth
                          ? 'text-rose-600 dark:text-rose-400 font-bold'
                          : cell.lunar.isSpecialMoonDay && cell.inCurrentMonth
                          ? 'text-amber-700 dark:text-amber-300 font-semibold'
                          : 'text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/70'
                      }`}
                      title={cell.lunar.fullLabel}
                    >
                      {cell.lunar.shortLabel}
                    </span>
                    {cell.hasConflict && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-delete-red shrink-0"
                        title="Có lịch bị trùng"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>

                {/* Mobile / Compact Dots */}
                {(total > 0 || hasHoliday) && (
                  <div className={`${compact ? 'flex' : 'flex sm:hidden'} items-center justify-center gap-0.5 pt-0.5 flex-wrap`}>
                    {hasHoliday && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          hasPublicHoliday ? 'bg-rose-500' : 'bg-orange-400'
                        }`}
                        title={cell.holidays.map((h) => h.name).join(', ')}
                        aria-hidden="true"
                      />
                    )}
                    {hasCoveredShift && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-amber-500"
                        title="Ca người khác làm hộ"
                        aria-hidden="true"
                      />
                    )}
                    {cell.shifts.some((sh) => !sh.isCoveredByOther) && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    )}
                    {cell.studies.length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0B57D0] dark:bg-[#7AB3FF]" aria-hidden="true" />
                    )}
                    {cell.events.length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-pink-500" aria-hidden="true" />
                    )}
                  </div>
                )}

                {/* Desktop Compact Labels */}
                {!compact && chips.length > 0 && (
                  <div className="hidden sm:flex flex-col gap-0.5 w-full mt-1 min-w-0">
                    {chips.slice(0, 2).map((chip) => (
                      <span
                        key={chip.key}
                        className={`block w-full truncate rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-medium leading-tight ${chip.tone}`}
                      >
                        {chip.label}
                      </span>
                    ))}
                    {chips.length > 2 && (
                      <span className="text-[10px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-1 leading-tight tabular-nums">
                        +{chips.length - 2} nữa
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Detail Drawer */}
      <div className={`border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/35 ${compact ? 'px-3 py-2.5' : 'px-4 py-3'} flex flex-col gap-2`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-[12.5px] sm:text-[13px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {WEEKDAY_DISPLAY[selectedDay.weekdayKey] || selectedDay.weekdayKey} ·{' '}
                <span className="font-mono tabular-nums">{formatFullDate(selectedDay.dateObj)}</span>
              </span>
              {selectedDay.isToday && (
                <span className="px-1.5 py-0.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[10px] font-semibold">
                  Hôm nay
                </span>
              )}
              {selectedDay.hasConflict && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-delete-red">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    warning
                  </span>
                  <span>Trùng lịch</span>
                </span>
              )}
            </div>
            <div className="inline-flex items-center gap-1 text-[11.5px] text-amber-800/90 dark:text-amber-300/90 font-medium">
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                brightness_2
              </span>
              <span>{selectedDay.lunar.fullLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onAddCoveredShift && (
              <button
                type="button"
                onClick={() => {
                  onHaptic?.();
                  onAddCoveredShift(selectedDay.isoKey);
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[8px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/35 text-[11px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  swap_horiz
                </span>
                <span>+ Ca làm hộ</span>
              </button>
            )}
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {selectedTotal} mục
            </span>
          </div>
        </div>

        {/* Vietnamese Holidays on Selected Day */}
        {selectedDay.holidays.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {selectedDay.holidays.map((hol) => (
              <div
                key={hol.id}
                className={`rounded-[10px] border px-3 py-2 flex items-center justify-between gap-2 ${
                  hol.isPublicHoliday
                    ? 'border-rose-500/35 bg-rose-500/[0.08] dark:bg-rose-400/[0.1]'
                    : 'border-orange-500/30 bg-orange-500/[0.07] dark:bg-orange-400/[0.08]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[16px] shrink-0 ${
                      hol.isPublicHoliday
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                    aria-hidden="true"
                  >
                    celebration
                  </span>
                  <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {hol.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hol.isPublicHoliday && (
                    <span className="px-1.5 py-0.5 rounded-[6px] bg-rose-500/18 text-rose-700 dark:text-rose-300 text-[10.5px] font-semibold">
                      Nghỉ lễ
                    </span>
                  )}
                  <span className="text-[10.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {hol.calendar === 'lunar' ? 'Âm lịch' : 'Dương lịch'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedTotal === 0 ? (
          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant py-0.5">
            {selectedDay.holidays.length > 0
              ? 'Chưa có lịch cá nhân nào trong ngày này.'
              : 'Không có lịch nào trong ngày này.'}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {selectedDay.shifts.map((sh) => {
              const isCovered = Boolean(sh.isCoveredByOther);
              const coveredLabel = formatCoveredShiftLabel(sh);
              const Wrapper = onEditShift ? 'button' : 'div';
              return (
                <Wrapper
                  key={`sel-sh-${sh.id}`}
                  {...(onEditShift
                    ? {
                        type: 'button' as const,
                        onClick: () => {
                          onHaptic?.();
                          onEditShift(sh);
                        }
                      }
                    : {})}
                  className={`w-full text-left rounded-[10px] border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                    isCovered
                      ? 'border-amber-500/40 bg-amber-500/[0.08] dark:bg-amber-400/[0.09] hover:border-amber-500/65'
                      : 'border-emerald-500/25 bg-light-surface dark:bg-dark-surface hover:border-light-primary/55'
                  } ${onEditShift ? 'cursor-pointer' : ''}`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCovered ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        isCovered
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {isCovered ? coveredLabel : 'Lịch làm'}
                    </span>
                    <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {sh.shiftName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {sh.timeRange || (sh.shiftType === 'off' ? 'Nghỉ OFF' : 'Theo ca')}
                    </span>
                    {onEditShift && (
                      <span
                        className="material-symbols-outlined text-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        aria-hidden="true"
                      >
                        {isCovered ? 'edit' : 'swap_horiz'}
                      </span>
                    )}
                  </div>
                </Wrapper>
              );
            })}

            {selectedDay.studies.map((st) => (
              <button
                key={`sel-st-${st.id}`}
                type="button"
                onClick={() => onEditStudy?.(st)}
                className="w-full text-left rounded-[10px] border border-[#0B57D0]/25 dark:border-[#7AB3FF]/25 bg-light-surface dark:bg-dark-surface hover:border-light-primary/60 px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0 bg-[#0B57D0] dark:bg-[#7AB3FF]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] shrink-0">
                    Lịch học
                  </span>
                  <span className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {st.subject}
                  </span>
                </div>
                <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                  {formatStudyTimeRange(st)
                    ? `${STUDY_SESSION_SHORT[st.session]} ${formatStudyTimeRange(st)}`
                    : STUDY_SESSION_SHORT[st.session]}
                  {st.mode === 'online' ? ' · Online' : st.room ? ` · ${st.room}` : ''}
                </span>
              </button>
            ))}

            {selectedDay.events.map((ev) => {
              const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
              return (
                <button
                  key={`sel-ev-${ev.id}`}
                  type="button"
                  onClick={() => onEditEvent?.(ev)}
                  className="w-full text-left rounded-[10px] border border-rose-500/25 bg-light-surface dark:bg-dark-surface hover:border-light-primary/60 px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                    <span className={`text-[11px] font-semibold shrink-0 ${cat.text}`}>
                      {cat.shortLabel}
                    </span>
                    <span className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {ev.title}
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                    {formatEventTimeDisplay(ev)}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
