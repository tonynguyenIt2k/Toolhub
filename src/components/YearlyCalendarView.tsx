import React, { useMemo, useState } from 'react';
import { PersonalEvent, ScheduleEntry, StudyEntry } from '../types';
import {
  formatCoveredShiftLabel,
  resolveScheduleIsoDate
} from '../utils/scheduleParser';
import { parseFlexibleStudyDate, formatStudyTimeRange } from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  formatEventTimeDisplay
} from '../utils/eventHelpers';
import {
  VietnameseHoliday,
  getCanChiYear,
  getVietnameseHolidaysInMonth
} from '../utils/vietnameseLunar';

export interface YearlyCalendarViewProps {
  mode: 'work' | 'study' | 'events' | 'unified';
  workSchedules: ScheduleEntry[];
  studyEntries?: StudyEntry[];
  events?: PersonalEvent[];
  compact?: boolean;
  onAddCoveredShift?: (isoDate: string) => void;
  onEditShift?: (entry: ScheduleEntry) => void;
  onEditStudy?: (entry: StudyEntry) => void;
  onEditEvent?: (event: PersonalEvent) => void;
  onSelectMonthForMonthlyView?: (year: number, monthIndex: number) => void;
  onHaptic?: () => void;
}

interface MonthBucket {
  monthIndex: number; // 0..11
  shifts: Array<{ iso: string; day: number; entry: ScheduleEntry }>;
  coveredShifts: Array<{ iso: string; day: number; entry: ScheduleEntry }>;
  studies: Array<{ iso: string; day: number; entry: StudyEntry }>;
  events: Array<{ iso: string; day: number; event: PersonalEvent }>;
  holidays: VietnameseHoliday[];
}

const MONTH_LABELS = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12'
];

export const YearlyCalendarView: React.FC<YearlyCalendarViewProps> = ({
  mode,
  workSchedules,
  studyEntries = [],
  events = [],
  compact = false,
  onAddCoveredShift,
  onEditShift,
  onEditStudy,
  onEditEvent,
  onSelectMonthForMonthlyView,
  onHaptic
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const [viewYear, setViewYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [colleagueFilter, setColleagueFilter] = useState<string>('ALL');

  const buckets = useMemo<MonthBucket[]>(() => {
    const arr: MonthBucket[] = Array.from({ length: 12 }, (_, idx) => ({
      monthIndex: idx,
      shifts: [],
      coveredShifts: [],
      studies: [],
      events: [],
      holidays: getVietnameseHolidaysInMonth(viewYear, idx)
    }));

    const includeWork = mode === 'work' || mode === 'unified' || mode === 'study' || mode === 'events';
    if (includeWork) {
      for (const entry of workSchedules) {
        // Resolve with currentYear as fallback when no explicit year is stored on legacy DD/MM entries
        const iso = resolveScheduleIsoDate(entry, currentYear);
        if (!iso) continue;
        const [yStr, mStr, dStr] = iso.split('-');
        const y = Number(yStr);
        const m = Number(mStr) - 1;
        const d = Number(dStr);
        if (y !== viewYear || m < 0 || m > 11) continue;
        arr[m].shifts.push({ iso, day: d, entry });
        if (entry.isCoveredByOther) {
          arr[m].coveredShifts.push({ iso, day: d, entry });
        }
      }
    }

    if (mode === 'study' || mode === 'unified') {
      for (const st of studyEntries) {
        if (!st.dateStr) continue;
        const parsed = parseFlexibleStudyDate(st.dateStr);
        if (!parsed) continue;
        if (parsed.dateObj.getFullYear() !== viewYear) continue;
        const m = parsed.dateObj.getMonth();
        const d = parsed.dateObj.getDate();
        arr[m].studies.push({ iso: parsed.isoDate, day: d, entry: st });
      }
    }

    if (mode === 'events' || mode === 'unified') {
      for (const ev of events) {
        const parsed = parseFlexibleStudyDate(ev.dateStr);
        if (!parsed) continue;
        if (!ev.repeatYearly && parsed.dateObj.getFullYear() !== viewYear) continue;
        const m = parsed.dateObj.getMonth();
        const d = parsed.dateObj.getDate();
        const iso = `${viewYear}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        arr[m].events.push({ iso, day: d, event: ev });
      }
    }

    for (const bucket of arr) {
      bucket.shifts.sort((a, b) => a.day - b.day);
      bucket.coveredShifts.sort((a, b) => a.day - b.day);
      bucket.studies.sort((a, b) => a.day - b.day);
      bucket.events.sort((a, b) => a.day - b.day);
    }

    return arr;
  }, [mode, workSchedules, studyEntries, events, viewYear, currentYear]);

  const yearlyCoveredSummary = useMemo(() => {
    const allCovered: Array<{ iso: string; monthIndex: number; day: number; entry: ScheduleEntry }> = [];
    const byPerson = new Map<string, number>();

    buckets.forEach((b) => {
      b.coveredShifts.forEach((item) => {
        allCovered.push({ ...item, monthIndex: b.monthIndex });
        const key = (item.entry.coveredBy || '').trim() || 'Chưa ghi tên';
        byPerson.set(key, (byPerson.get(key) || 0) + 1);
      });
    });

    const colleagues = Array.from(byPerson.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi')
    );

    return {
      totalCovered: allCovered.length,
      colleagues,
      allCovered
    };
  }, [buckets]);

  const activeBucket = buckets[selectedMonth] || buckets[0];

  const getDefaultIsoForMonth = (year: number, monthIdx: number): string => {
    if (year === currentYear && monthIdx === currentMonth) {
      return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    return `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`;
  };

  const filteredCoveredForSelectedMonth = useMemo(() => {
    if (colleagueFilter === 'ALL') return activeBucket.coveredShifts;
    return activeBucket.coveredShifts.filter((item) => {
      const key = (item.entry.coveredBy || '').trim() || 'Chưa ghi tên';
      return key === colleagueFilter;
    });
  }, [activeBucket, colleagueFilter]);

  const visibleShiftsForSelectedMonth = useMemo(() => {
    if (colleagueFilter !== 'ALL') {
      return filteredCoveredForSelectedMonth;
    }
    // Put covered shifts clearly visible and sorted by date
    return activeBucket.shifts;
  }, [activeBucket.shifts, colleagueFilter, filteredCoveredForSelectedMonth]);

  return (
    <div className={compact ? 'p-3 flex flex-col gap-3' : 'p-3.5 md:p-4 flex flex-col gap-3.5'}>
      {/* Year Navigation Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onHaptic?.();
              setViewYear((y) => y - 1);
              setColleagueFilter('ALL');
            }}
            aria-label="Năm trước"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-[9px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_left
            </span>
          </button>

          <div className="flex items-center gap-1.5 px-1">
            <span className="text-[14px] sm:text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              Năm {viewYear}
            </span>
            <span className="px-1.5 py-0.5 rounded-[6px] bg-amber-500/12 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
              {getCanChiYear(viewYear)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              onHaptic?.();
              setViewYear((y) => y + 1);
              setColleagueFilter('ALL');
            }}
            aria-label="Năm sau"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-[9px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chevron_right
            </span>
          </button>

          {viewYear !== currentYear && (
            <button
              type="button"
              onClick={() => {
                onHaptic?.();
                setViewYear(currentYear);
                setSelectedMonth(currentMonth);
                setColleagueFilter('ALL');
              }}
              className="h-7 px-2 rounded-[8px] text-[11.5px] font-semibold text-light-primary dark:text-dark-primary bg-[#E8F1FF] dark:bg-[#1B2E4E] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Năm nay
            </button>
          )}
        </div>

        {onAddCoveredShift && (
          <button
            type="button"
            onClick={() => {
              onHaptic?.();
              onAddCoveredShift(getDefaultIsoForMonth(viewYear, selectedMonth));
            }}
            className="inline-flex items-center gap-1 h-7 sm:h-8 px-2.5 sm:px-3 rounded-[9px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/35 text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              swap_horiz
            </span>
            <span>+ Ca làm hộ</span>
          </button>
        )}
      </div>

      {/* Yearly Covered Shift Summary Strip */}
      <div className="rounded-[13px] border border-amber-500/25 bg-amber-500/[0.06] dark:bg-amber-400/[0.07] px-3 py-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] sm:text-[12.5px] font-semibold text-amber-800 dark:text-amber-200">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              swap_horiz
            </span>
            <span className="tabular-nums">
              {yearlyCoveredSummary.totalCovered > 0
                ? `${yearlyCoveredSummary.totalCovered} ca người khác làm hộ trong năm ${viewYear}`
                : `Chưa có ca làm hộ nào trong năm ${viewYear}`}
            </span>
          </div>
          {colleagueFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setColleagueFilter('ALL')}
              className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              Bỏ lọc ({colleagueFilter})
            </button>
          )}
        </div>

        {yearlyCoveredSummary.colleagues.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {yearlyCoveredSummary.colleagues.map(([person, count]) => {
              const active = colleagueFilter === person;
              return (
                <button
                  key={person}
                  type="button"
                  onClick={() => {
                    onHaptic?.();
                    setColleagueFilter((prev) => (prev === person ? 'ALL' : person));
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] text-[11px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'bg-amber-600 text-white border-amber-600 dark:bg-amber-400 dark:text-[#1C1404] dark:border-amber-400'
                      : 'bg-light-surface/80 dark:bg-dark-surface/80 text-light-on-surface dark:text-dark-on-surface border-amber-500/25 hover:border-amber-500/50'
                  }`}
                >
                  <span>{person}</span>
                  <span className="opacity-80">· {count} ca</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 12-Month Grid */}
      <div
        className={
          compact
            ? 'grid grid-cols-3 gap-1.5'
            : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2'
        }
      >
        {buckets.map((bucket) => {
          const isCurrentMonth = viewYear === currentYear && bucket.monthIndex === currentMonth;
          const isSelected = bucket.monthIndex === selectedMonth;
          const coveredCount =
            colleagueFilter === 'ALL'
              ? bucket.coveredShifts.length
              : bucket.coveredShifts.filter(
                  (c) => ((c.entry.coveredBy || '').trim() || 'Chưa ghi tên') === colleagueFilter
                ).length;
          const shiftCount = bucket.shifts.length;
          const studyCount = bucket.studies.length;
          const eventCount = bucket.events.length;
          const holidayCount = bucket.holidays.length;
          const hasPublicHoliday = bucket.holidays.some((h) => h.isPublicHoliday);

          return (
            <button
              key={bucket.monthIndex}
              type="button"
              onClick={() => {
                onHaptic?.();
                setSelectedMonth(bucket.monthIndex);
              }}
              className={`rounded-[12px] border text-left transition-all cursor-pointer flex flex-col justify-between ${
                compact ? 'p-2 min-h-[66px]' : 'p-2.5 sm:p-3 min-h-[82px]'
              } ${
                isSelected
                  ? 'border-light-primary dark:border-dark-primary bg-[#EDF4FF] dark:bg-[#172640]'
                  : coveredCount > 0
                  ? 'border-amber-500/35 bg-amber-500/[0.04] dark:bg-amber-400/[0.05] hover:border-amber-500/60'
                  : isCurrentMonth
                  ? 'border-light-primary/45 dark:border-dark-primary/45 bg-light-surface dark:bg-dark-surface'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/75 dark:bg-dark-surface/75 hover:border-light-outline dark:hover:border-dark-outline'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span
                  className={`${
                    compact ? 'text-[11.5px]' : 'text-[12.5px]'
                  } font-semibold truncate ${
                    isSelected || isCurrentMonth
                      ? 'text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {compact ? `T${bucket.monthIndex + 1}` : MONTH_LABELS[bucket.monthIndex]}
                </span>
                {isCurrentMonth && (
                  <span className="text-[9.5px] font-semibold px-1.5 py-0.2 rounded-full bg-light-primary/15 text-light-primary dark:text-dark-primary shrink-0">
                    Nay
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1 tabular-nums">
                {holidayCount > 0 && (
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-[6px] text-[10px] font-semibold ${
                      hasPublicHoliday
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-orange-500/12 text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {holidayCount} lễ
                  </span>
                )}
                {coveredCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-amber-500/18 text-amber-800 dark:text-amber-200 text-[10px] font-semibold">
                    {coveredCount} làm hộ
                  </span>
                )}
                {shiftCount > 0 && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-[6px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                    {shiftCount} ca
                  </span>
                )}
                {!compact && studyCount > 0 && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-[6px] bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] text-[10px] font-medium">
                    {studyCount} học
                  </span>
                )}
                {!compact && eventCount > 0 && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-[6px] bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[10px] font-medium">
                    {eventCount} SK
                  </span>
                )}
                {holidayCount === 0 &&
                  coveredCount === 0 &&
                  shiftCount === 0 &&
                  studyCount === 0 &&
                  eventCount === 0 && (
                    <span className="text-[10.5px] text-light-on-surface-variant/65 dark:text-dark-on-surface-variant/60">
                      Trống
                    </span>
                  )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Month Detail Drawer */}
      <div className="rounded-[14px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background/55 dark:bg-dark-background/45 p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/80 dark:border-dark-outline-variant/80">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[13px] sm:text-[13.5px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {MONTH_LABELS[selectedMonth]} / {viewYear}
            </h3>
            {activeBucket.coveredShifts.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-[6px] bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[10.5px] font-semibold tabular-nums">
                {activeBucket.coveredShifts.length} ca làm hộ
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onSelectMonthForMonthlyView && (
              <button
                type="button"
                onClick={() => {
                  onHaptic?.();
                  onSelectMonthForMonthlyView(viewYear, selectedMonth);
                }}
                className="h-7 px-2.5 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary text-[11.5px] font-semibold cursor-pointer transition-colors"
              >
                Mở lịch tháng
              </button>
            )}
            {onAddCoveredShift && (
              <button
                type="button"
                onClick={() => {
                  onHaptic?.();
                  onAddCoveredShift(getDefaultIsoForMonth(viewYear, selectedMonth));
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[8px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/30 text-[11.5px] font-semibold cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  add
                </span>
                <span>Thêm ca làm hộ</span>
              </button>
            )}
          </div>
        </div>

        {/* Vietnamese Holidays in Selected Month */}
        {colleagueFilter === 'ALL' && activeBucket.holidays.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 uppercase tracking-[0.03em]">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                celebration
              </span>
              <span>Ngày lễ trong {MONTH_LABELS[selectedMonth]}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeBucket.holidays.map((hol) => {
                const dd = String(hol.dateObj.getDate()).padStart(2, '0');
                const mm = String(hol.dateObj.getMonth() + 1).padStart(2, '0');
                return (
                  <div
                    key={hol.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] border text-[11.5px] ${
                      hol.isPublicHoliday
                        ? 'border-rose-500/35 bg-rose-500/[0.09] dark:bg-rose-400/[0.1] text-rose-800 dark:text-rose-200'
                        : 'border-orange-500/25 bg-orange-500/[0.06] dark:bg-orange-400/[0.08] text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <span className="font-mono font-semibold tabular-nums">
                      {dd}/{mm}
                    </span>
                    <span className="text-[10.5px] opacity-75 tabular-nums">
                      ({hol.lunar.compactDateLabel})
                    </span>
                    <span className="font-semibold">{hol.name}</span>
                    {hol.isPublicHoliday && (
                      <span className="px-1 py-0.2 rounded-[5px] bg-rose-500/20 text-rose-700 dark:text-rose-200 text-[9.5px] font-bold">
                        Nghỉ lễ
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Entries in Selected Month */}
        {visibleShiftsForSelectedMonth.length === 0 &&
        (colleagueFilter !== 'ALL' ||
          (activeBucket.studies.length === 0 && activeBucket.events.length === 0)) ? (
          <div className="py-3 text-center flex flex-col items-center gap-1.5">
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {colleagueFilter !== 'ALL'
                ? `Không có ca do ${colleagueFilter} làm hộ trong ${MONTH_LABELS[selectedMonth]}/${viewYear}.`
                : activeBucket.holidays.length > 0
                ? `Chưa có lịch cá nhân trong ${MONTH_LABELS[selectedMonth]}/${viewYear}.`
                : `Chưa có dữ liệu trong ${MONTH_LABELS[selectedMonth]}/${viewYear}.`}
            </p>
            {onAddCoveredShift && (
              <button
                type="button"
                onClick={() => {
                  onHaptic?.();
                  onAddCoveredShift(getDefaultIsoForMonth(viewYear, selectedMonth));
                }}
                className="text-[12px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                + Thêm ca người khác làm hộ cho {MONTH_LABELS[selectedMonth]}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {visibleShiftsForSelectedMonth.map(({ iso, entry }) => {
              const coveredLabel = formatCoveredShiftLabel(entry);
              const isCovered = Boolean(entry.isCoveredByOther);
              return (
                <button
                  key={`${iso}_${entry.id}`}
                  type="button"
                  onClick={() => {
                    onHaptic?.();
                    onEditShift?.(entry);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-[10px] border transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                    isCovered
                      ? 'border-amber-500/35 bg-amber-500/[0.08] dark:bg-amber-400/[0.09] hover:border-amber-500/60'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary/50 dark:hover:border-dark-primary/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {entry.dateStr || entry.dayLabel}
                      </span>
                      <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {entry.shiftName}
                      </span>
                      {isCovered && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-amber-500/18 text-amber-800 dark:text-amber-200 text-[10.5px] font-semibold">
                          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                            swap_horiz
                          </span>
                          <span>{coveredLabel}</span>
                        </span>
                      )}
                    </div>
                    {(entry.timeRange || entry.note) && (
                      <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate mt-0.5">
                        {[entry.timeRange, entry.note].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <span
                    className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    aria-hidden="true"
                  >
                    {isCovered ? 'edit' : 'swap_horiz'}
                  </span>
                </button>
              );
            })}

            {colleagueFilter === 'ALL' &&
              activeBucket.studies.map(({ iso, entry }) => {
                const timeRange = formatStudyTimeRange(entry);
                return (
                  <button
                    key={`yr_st_${iso}_${entry.id}`}
                    type="button"
                    onClick={() => onEditStudy?.(entry)}
                    className="w-full text-left px-3 py-2 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary/50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" aria-hidden="true" />
                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {entry.dateStr}
                        </span>
                        <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {entry.subject}
                        </span>
                      </div>
                      {timeRange && (
                        <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant pl-3.5 tabular-nums">
                          {timeRange}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}

            {colleagueFilter === 'ALL' &&
              activeBucket.events.map(({ iso, event }) => {
                const cat = EVENT_CATEGORY_MAP[event.category] || EVENT_CATEGORY_MAP.other;
                return (
                  <button
                    key={`yr_ev_${iso}_${event.id}`}
                    type="button"
                    onClick={() => onEditEvent?.(event)}
                    className="w-full text-left px-3 py-2 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary/50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {event.dateStr}
                        </span>
                        <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {event.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant pl-3.5 truncate">
                        {formatEventTimeDisplay(event)}
                        {event.location ? ` · ${event.location}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
};
