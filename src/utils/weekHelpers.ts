import { PersonalEvent, ScheduleEntry, StudyEntry } from '../types';
import { getWeekdayKeyFromDate } from './scheduleParser';
import { findConflictingWorkShift, parseFlexibleStudyDate } from './studyParser';
import { findEventConflicts, getEffectiveEventDate } from './eventHelpers';

export interface WeekDayBucket {
  isoKey: string;
  dateObj: Date;
  shortDate: string;
  fullDate: string;
  weekdayKey: string;
  isToday: boolean;
  shifts: ScheduleEntry[];
  studies: StudyEntry[];
  events: PersonalEvent[];
  hasConflict: boolean;
}

export interface WeekRangeInfo {
  weekStart: Date;
  weekEnd: Date;
  label: string;
  days: WeekDayBucket[];
  totalItems: number;
}

export function toIsoDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatShortDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function formatFullDate(d: Date): string {
  return `${formatShortDate(d)}/${d.getFullYear()}`;
}

/**
 * Resolves an entry's date string (e.g. "16/01", "16/12/2026", or "Thứ 2 (14/12)")
 * into an exact YYYY-MM-DD key using the same year-rollover rules as MonthlyCalendarGrid.
 * Returns null if the entry has no explicit calendar date (recurring template).
 */
export function resolveEntryIsoDate(
  rawDate: string | undefined,
  fallbackText: string | undefined,
  now: Date
): string | null {
  const candidate = (rawDate || '').trim() || (fallbackText || '').trim();
  if (!candidate) return null;

  const hasExplicitYear = /\b20\d{2}\b/.test(candidate);
  const parsed = parseFlexibleStudyDate(candidate);
  if (!parsed) return null;

  if (hasExplicitYear) {
    return parsed.isoDate;
  }

  const day = parsed.dateObj.getDate();
  const month = parsed.dateObj.getMonth();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let inferred = new Date(now.getFullYear(), month, day);

  // If a yearless DD/MM is more than 60 days in the past (e.g. today is Dec and date is Jan), roll into next year
  if (inferred.getTime() < todayStart.getTime() - 60 * 86400000) {
    inferred = new Date(now.getFullYear() + 1, month, day);
  }
  return toIsoDateKey(inferred);
}

/**
 * Returns the Monday (00:00 local) of the week containing `date`.
 */
export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const mondayOffset = (d.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  d.setDate(d.getDate() - mondayOffset);
  return d;
}

/**
 * Computes the weekOffset (relative to `now`'s week) for any target date.
 */
export function getWeekOffsetForDate(targetDate: Date, now: Date = new Date()): number {
  const baseMon = getMondayOfWeek(now);
  const targetMon = getMondayOfWeek(targetDate);
  return Math.round((targetMon.getTime() - baseMon.getTime()) / (7 * 86400000));
}

/**
 * Builds an exact Monday–Sunday week of 7 real calendar dates and places
 * shifts, study sessions, and personal events strictly on matching dates
 * (falling back to weekdayKey ONLY for undated recurring templates).
 */
export function buildWeekData(
  weekOffset: number,
  workSchedules: ScheduleEntry[],
  studyEntries: StudyEntry[],
  events: PersonalEvent[],
  now: Date = new Date()
): WeekRangeInfo {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayIso = toIsoDateKey(todayStart);

  const baseMonday = getMondayOfWeek(todayStart);
  const weekStart = new Date(baseMonday);
  weekStart.setDate(baseMonday.getDate() + weekOffset * 7);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);

  // Index work shifts: dated vs undated templates
  const datedShiftsByIso = new Map<string, ScheduleEntry[]>();
  const undatedShiftsByWk = new Map<string, ScheduleEntry[]>();
  for (const sh of workSchedules) {
    const iso = resolveEntryIsoDate(sh.dateStr, sh.dayLabel, now);
    if (iso) {
      const list = datedShiftsByIso.get(iso) || [];
      list.push(sh);
      datedShiftsByIso.set(iso, list);
    } else if (sh.weekdayKey) {
      const list = undatedShiftsByWk.get(sh.weekdayKey) || [];
      list.push(sh);
      undatedShiftsByWk.set(sh.weekdayKey, list);
    }
  }

  // Index study sessions: dated vs undated recurring templates
  const datedStudiesByIso = new Map<string, StudyEntry[]>();
  const undatedStudiesByWk = new Map<string, StudyEntry[]>();
  for (const st of studyEntries) {
    const iso = resolveEntryIsoDate(st.dateStr, undefined, now);
    if (iso) {
      const list = datedStudiesByIso.get(iso) || [];
      list.push(st);
      datedStudiesByIso.set(iso, list);
    } else if (st.weekdayKey) {
      const list = undatedStudiesByWk.get(st.weekdayKey) || [];
      list.push(st);
      undatedStudiesByWk.set(st.weekdayKey, list);
    }
  }

  // Index personal events: exact ISO dates vs yearly recurring MM-DD
  const datedEventsByIso = new Map<string, PersonalEvent[]>();
  const yearlyEventsByMd = new Map<string, PersonalEvent[]>();
  for (const ev of events) {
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
      const iso = resolveEntryIsoDate(ev.dateStr, undefined, now);
      if (iso) {
        const list = datedEventsByIso.get(iso) || [];
        list.push(ev);
        datedEventsByIso.set(iso, list);
      } else {
        const eff = getEffectiveEventDate(ev, now);
        if (eff) {
          const fallbackIso = toIsoDateKey(eff.dateObj);
          const list = datedEventsByIso.get(fallbackIso) || [];
          list.push(ev);
          datedEventsByIso.set(fallbackIso, list);
        }
      }
    }
  }

  const days: WeekDayBucket[] = [];
  let totalItems = 0;

  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const isoKey = toIsoDateKey(d);
    const weekdayKey = getWeekdayKeyFromDate(d);
    const mdKey = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
      2,
      '0'
    )}`;

    const exactShifts = datedShiftsByIso.get(isoKey) || [];
    const shifts =
      exactShifts.length > 0
        ? exactShifts
        : undatedShiftsByWk.get(weekdayKey) || [];

    const studies = [
      ...(datedStudiesByIso.get(isoKey) || []),
      ...(undatedStudiesByWk.get(weekdayKey) || [])
    ];

    const dayEvents = [
      ...(datedEventsByIso.get(isoKey) || []),
      ...(yearlyEventsByMd.get(mdKey) || [])
    ];

    // Check conflicts ONLY among items actually occurring on this exact day
    let hasConflict = false;
    for (const st of studies) {
      if (findConflictingWorkShift(st, shifts)) {
        hasConflict = true;
        break;
      }
    }
    if (!hasConflict) {
      for (const ev of dayEvents) {
        const conf = findEventConflicts(ev, shifts, studies);
        if (conf.total > 0) {
          hasConflict = true;
          break;
        }
      }
    }

    totalItems += shifts.length + studies.length + dayEvents.length;

    days.push({
      isoKey,
      dateObj: d,
      shortDate: formatShortDate(d),
      fullDate: formatFullDate(d),
      weekdayKey,
      isToday: isoKey === todayIso,
      shifts,
      studies,
      events: dayEvents,
      hasConflict
    });
  }

  const sameYear = weekStart.getFullYear() === weekEnd.getFullYear();
  const label = sameYear
    ? `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}/${weekEnd.getFullYear()}`
    : `${formatFullDate(weekStart)} – ${formatFullDate(weekEnd)}`;

  return {
    weekStart,
    weekEnd,
    label,
    days,
    totalItems
  };
}

/**
 * Finds the nearest upcoming dated item (event or study) in a DIFFERENT week
 * so the user can jump directly to that week in 1 click.
 */
export function findNextUpcomingWeekHint(
  mode: 'study' | 'events' | 'unified',
  currentWeekOffset: number,
  studyEntries: StudyEntry[],
  events: PersonalEvent[],
  now: Date = new Date()
): { dateObj: Date; shortDate: string; title: string; weekOffset: number } | null {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const candidates: { dateObj: Date; title: string }[] = [];

  if (mode === 'events' || mode === 'unified') {
    for (const ev of events) {
      const eff = getEffectiveEventDate(ev, now);
      if (eff && eff.dateObj.getTime() >= todayStart.getTime()) {
        candidates.push({ dateObj: eff.dateObj, title: ev.title });
      }
    }
  }

  if (mode === 'study' || mode === 'unified') {
    for (const st of studyEntries) {
      const iso = resolveEntryIsoDate(st.dateStr, undefined, now);
      if (!iso) continue;
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      if (dt.getTime() >= todayStart.getTime()) {
        candidates.push({ dateObj: dt, title: st.subject });
      }
    }
  }

  candidates.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

  for (const c of candidates) {
    const off = getWeekOffsetForDate(c.dateObj, now);
    if (off !== currentWeekOffset) {
      return {
        dateObj: c.dateObj,
        shortDate: formatShortDate(c.dateObj),
        title: c.title,
        weekOffset: off
      };
    }
  }
  return null;
}
