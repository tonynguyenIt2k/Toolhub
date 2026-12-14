import {
  PersonalEvent,
  PersonalEventCategory,
  ScheduleEntry,
  StudyEntry
} from '../types';
import {
  WEEKDAY_DISPLAY,
  extractWeekdayKey,
  getWeekdayKeyFromDate,
  normalizeDateStr
} from './scheduleParser';
import {
  STUDY_SESSION_SHORT,
  formatStudyTimeRange,
  parseFlexibleStudyDate
} from './studyParser';

export interface EventCategoryMeta {
  id: PersonalEventCategory;
  label: string;
  shortLabel: string;
  icon: string;
  dot: string;
  text: string;
  defaultAllDay: boolean;
  defaultRepeatYearly: boolean;
  defaultStartTime: string;
  defaultEndTime: string;
}

export const PERSONAL_EVENT_CATEGORIES: EventCategoryMeta[] = [
  {
    id: 'wedding',
    label: 'Cưới hỏi / Tiệc mừng',
    shortLabel: 'Cưới hỏi',
    icon: 'favorite',
    dot: 'bg-rose-500 dark:bg-rose-400',
    text: 'text-rose-600 dark:text-rose-400',
    defaultAllDay: false,
    defaultRepeatYearly: false,
    defaultStartTime: '11:00',
    defaultEndTime: '14:00'
  },
  {
    id: 'birthday',
    label: 'Sinh nhật / Kỷ niệm',
    shortLabel: 'Sinh nhật',
    icon: 'cake',
    dot: 'bg-amber-500 dark:bg-amber-400',
    text: 'text-amber-600 dark:text-amber-400',
    defaultAllDay: true,
    defaultRepeatYearly: true,
    defaultStartTime: '18:00',
    defaultEndTime: '21:00'
  },
  {
    id: 'family',
    label: 'Gia đình / Họp mặt',
    shortLabel: 'Gia đình',
    icon: 'groups',
    dot: 'bg-violet-600 dark:bg-violet-400',
    text: 'text-violet-600 dark:text-violet-400',
    defaultAllDay: false,
    defaultRepeatYearly: false,
    defaultStartTime: '17:30',
    defaultEndTime: '21:00'
  },
  {
    id: 'travel',
    label: 'Du lịch / Nghỉ phép',
    shortLabel: 'Du lịch',
    icon: 'flight_takeoff',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    text: 'text-emerald-600 dark:text-emerald-400',
    defaultAllDay: true,
    defaultRepeatYearly: false,
    defaultStartTime: '08:00',
    defaultEndTime: '20:00'
  },
  {
    id: 'health',
    label: 'Khám bệnh / Việc riêng',
    shortLabel: 'Việc riêng',
    icon: 'medical_services',
    dot: 'bg-[#0B57D0] dark:bg-[#7AB3FF]',
    text: 'text-[#0B57D0] dark:text-[#8EC0FF]',
    defaultAllDay: false,
    defaultRepeatYearly: false,
    defaultStartTime: '08:30',
    defaultEndTime: '11:00'
  },
  {
    id: 'other',
    label: 'Sự kiện khác',
    shortLabel: 'Khác',
    icon: 'event',
    dot: 'bg-slate-500 dark:bg-slate-400',
    text: 'text-slate-600 dark:text-slate-400',
    defaultAllDay: false,
    defaultRepeatYearly: false,
    defaultStartTime: '09:00',
    defaultEndTime: '11:00'
  }
];

export const EVENT_CATEGORY_MAP = Object.fromEntries(
  PERSONAL_EVENT_CATEGORIES.map((c) => [c.id, c])
) as Record<PersonalEventCategory, EventCategoryMeta>;

export const EVENT_TIME_PRESETS: {
  id: string;
  label: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
}[] = [
  { id: 'allday', label: 'Cả ngày', allDay: true, startTime: '', endTime: '' },
  { id: 'morning', label: 'Sáng (08:30–11:30)', allDay: false, startTime: '08:30', endTime: '11:30' },
  { id: 'noon', label: 'Tiệc trưa (11:00–14:00)', allDay: false, startTime: '11:00', endTime: '14:00' },
  { id: 'afternoon', label: 'Chiều (14:00–17:00)', allDay: false, startTime: '14:00', endTime: '17:00' },
  { id: 'evening', label: 'Tiệc tối (18:00–21:00)', allDay: false, startTime: '18:00', endTime: '21:00' }
];

function toMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const m = timeStr.trim().match(/^(\d{1,2})(?:[:hg](\d{1,2})?)?$/i);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function parseShiftRangeMinutes(rangeStr?: string): { start: number; end: number } | null {
  if (!rangeStr) return null;
  const m = rangeStr.match(/(\d{1,2}(?:[:hg]\d{0,2})?)\s*[-–—~]\s*(\d{1,2}(?:[:hg]\d{0,2})?)/i);
  if (!m) return null;
  const start = toMinutes(m[1]);
  const end = toMinutes(m[2]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

function getWorkShiftWindow(shift: ScheduleEntry): { start: number; end: number } | null {
  if (shift.shiftType === 'off') return null;
  const parsed = parseShiftRangeMinutes(shift.timeRange);
  if (parsed) return parsed;
  if (shift.shiftType === 'morning') return { start: 8 * 60, end: 15 * 60 };
  if (shift.shiftType === 'afternoon') return { start: 14 * 60, end: 22 * 60 };
  if (shift.shiftType === 'full') return { start: 8 * 60, end: 22 * 60 };
  return { start: 8 * 60, end: 17 * 60 };
}

function getStudyWindow(entry: StudyEntry): { start: number; end: number } {
  const start = toMinutes(entry.startTime);
  const end = toMinutes(entry.endTime);
  if (start !== null && end !== null && end > start) return { start, end };
  if (start !== null) return { start, end: start + 120 };
  if (entry.session === 'morning') return { start: 8 * 60, end: 11 * 60 + 30 };
  if (entry.session === 'afternoon') return { start: 13 * 60 + 30, end: 17 * 60 };
  return { start: 18 * 60, end: 21 * 60 };
}

function getPersonalEventWindow(event: Pick<PersonalEvent, 'allDay' | 'startTime' | 'endTime'>): {
  start: number;
  end: number;
} {
  if (event.allDay) return { start: 0, end: 24 * 60 };
  const start = toMinutes(event.startTime);
  const end = toMinutes(event.endTime);
  if (start !== null && end !== null && end > start) return { start, end };
  if (start !== null) return { start, end: Math.min(24 * 60, start + 180) };
  return { start: 0, end: 24 * 60 };
}

function windowsOverlap(
  a: { start: number; end: number },
  b: { start: number; end: number }
): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Resolves the effective occurrence date of a PersonalEvent.
 * If `repeatYearly` is true, returns the upcoming occurrence (this year or next year).
 */
export function getEffectiveEventDate(
  event: Pick<PersonalEvent, 'dateStr' | 'repeatYearly'>,
  now: Date = new Date()
): {
  dateObj: Date;
  dateStr: string;
  shortDate: string;
  weekdayKey: string;
  diffDays: number;
} | null {
  const parsed = parseFlexibleStudyDate(event.dateStr);
  if (!parsed) return null;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(
    parsed.dateObj.getFullYear(),
    parsed.dateObj.getMonth(),
    parsed.dateObj.getDate()
  );

  if (event.repeatYearly) {
    const day = parsed.dateObj.getDate();
    const month = parsed.dateObj.getMonth();
    target = new Date(now.getFullYear(), month, day);
    if (target.getTime() < todayStart.getTime()) {
      target = new Date(now.getFullYear() + 1, month, day);
    }
  }

  const diffDays = Math.round((target.getTime() - todayStart.getTime()) / 86400000);
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const yyyy = target.getFullYear();

  return {
    dateObj: target,
    dateStr: `${dd}/${mm}/${yyyy}`,
    shortDate: `${dd}/${mm}`,
    weekdayKey: getWeekdayKeyFromDate(target),
    diffDays
  };
}

export function getEventCountdownBadge(
  event: Pick<PersonalEvent, 'dateStr' | 'repeatYearly'>,
  now: Date = new Date()
): { label: string; tone: 'today' | 'soon' | 'upcoming' | 'past' } | null {
  const eff = getEffectiveEventDate(event, now);
  if (!eff) return null;
  if (eff.diffDays === 0) return { label: 'Hôm nay', tone: 'today' };
  if (eff.diffDays === 1) return { label: 'Ngày mai', tone: 'soon' };
  if (eff.diffDays > 1 && eff.diffDays <= 7) {
    return { label: `Còn ${eff.diffDays} ngày`, tone: 'soon' };
  }
  if (eff.diffDays > 7 && eff.diffDays <= 30) {
    return { label: `Còn ${eff.diffDays} ngày`, tone: 'upcoming' };
  }
  if (eff.diffDays > 30) {
    return { label: eff.shortDate, tone: 'upcoming' };
  }
  return { label: 'Đã qua', tone: 'past' };
}

export function formatEventTimeDisplay(
  event: Pick<PersonalEvent, 'allDay' | 'startTime' | 'endTime'>
): string {
  if (event.allDay) return 'Cả ngày';
  if (event.startTime && event.endTime) return `${event.startTime} – ${event.endTime}`;
  if (event.startTime) return event.startTime;
  return 'Cả ngày';
}

export function sortPersonalEvents(
  events: PersonalEvent[],
  now: Date = new Date()
): PersonalEvent[] {
  return [...events].sort((a, b) => {
    const effA = getEffectiveEventDate(a, now);
    const effB = getEffectiveEventDate(b, now);
    if (!effA && !effB) return a.title.localeCompare(b.title, 'vi');
    if (!effA) return 1;
    if (!effB) return -1;

    const aPast = effA.diffDays < 0;
    const bPast = effB.diffDays < 0;
    if (aPast !== bPast) return aPast ? 1 : -1;

    if (!aPast) {
      if (effA.diffDays !== effB.diffDays) return effA.diffDays - effB.diffDays;
    } else {
      // Past events: most recent first
      if (effA.diffDays !== effB.diffDays) return effB.diffDays - effA.diffDays;
    }

    const minA = a.allDay ? -1 : toMinutes(a.startTime) ?? 9999;
    const minB = b.allDay ? -1 : toMinutes(b.startTime) ?? 9999;
    if (minA !== minB) return minA - minB;
    return a.title.localeCompare(b.title, 'vi');
  });
}

function datesMatchEventAndTarget(
  event: Pick<PersonalEvent, 'dateStr' | 'repeatYearly' | 'weekdayKey'>,
  targetDateStr?: string,
  targetWeekdayKey?: string,
  now: Date = new Date()
): boolean {
  const effEvent = getEffectiveEventDate(event, now);
  if (!effEvent) return false;

  if (targetDateStr && targetDateStr.trim()) {
    const parsedTarget = parseFlexibleStudyDate(targetDateStr);
    if (parsedTarget) {
      const targetHasExplicitYear = /\b20\d{2}\b/.test(targetDateStr);
      if (event.repeatYearly || !targetHasExplicitYear) {
        return effEvent.shortDate === parsedTarget.shortDate;
      }
      return (
        effEvent.dateObj.getDate() === parsedTarget.dateObj.getDate() &&
        effEvent.dateObj.getMonth() === parsedTarget.dateObj.getMonth() &&
        effEvent.dateObj.getFullYear() === parsedTarget.dateObj.getFullYear()
      );
    }
    const normTarget = normalizeDateStr(targetDateStr);
    if (normTarget) {
      return effEvent.shortDate === normTarget;
    }
  }

  // Fallback only if target has NO dateStr (recurring weekly shift/class) AND event is within upcoming 7 days
  if (targetWeekdayKey && effEvent.diffDays >= 0 && effEvent.diffDays <= 6) {
    return effEvent.weekdayKey.toUpperCase() === targetWeekdayKey.toUpperCase();
  }

  return false;
}

export interface EventConflictResult {
  workShifts: ScheduleEntry[];
  studyClasses: StudyEntry[];
  total: number;
}

/**
 * Checks a PersonalEvent against both Work Schedules and Study Schedules.
 */
export function findEventConflicts(
  event: Pick<PersonalEvent, 'dateStr' | 'weekdayKey' | 'allDay' | 'startTime' | 'endTime' | 'repeatYearly'>,
  workSchedules: ScheduleEntry[],
  studyEntries: StudyEntry[],
  now: Date = new Date()
): EventConflictResult {
  const eventWin = getPersonalEventWindow(event);
  const workShifts: ScheduleEntry[] = [];
  const studyClasses: StudyEntry[] = [];

  for (const shift of workSchedules) {
    if (shift.shiftType === 'off') continue;
    const shiftWk = shift.weekdayKey || extractWeekdayKey(shift.dayLabel || '');
    if (!datesMatchEventAndTarget(event, shift.dateStr, shiftWk, now)) continue;
    const shiftWin = getWorkShiftWindow(shift);
    if (shiftWin && windowsOverlap(eventWin, shiftWin)) {
      workShifts.push(shift);
    }
  }

  for (const study of studyEntries) {
    if (!datesMatchEventAndTarget(event, study.dateStr, study.weekdayKey, now)) continue;
    const studyWin = getStudyWindow(study);
    if (windowsOverlap(eventWin, studyWin)) {
      studyClasses.push(study);
    }
  }

  return {
    workShifts,
    studyClasses,
    total: workShifts.length + studyClasses.length
  };
}

/**
 * Reverse lookup: find personal events conflicting with a specific Work Shift (for DashboardView).
 */
export function findPersonalEventsForWorkShift(
  shift: ScheduleEntry,
  personalEvents: PersonalEvent[],
  now: Date = new Date()
): PersonalEvent[] {
  if (shift.shiftType === 'off' || personalEvents.length === 0) return [];
  const shiftWin = getWorkShiftWindow(shift);
  if (!shiftWin) return [];
  const shiftWk = shift.weekdayKey || extractWeekdayKey(shift.dayLabel || '');

  return personalEvents.filter((ev) => {
    if (!datesMatchEventAndTarget(ev, shift.dateStr, shiftWk, now)) return false;
    const evWin = getPersonalEventWindow(ev);
    return windowsOverlap(evWin, shiftWin);
  });
}

/**
 * Finds ALL personal events on the same day as a work shift, flagging whether each overlaps the shift hours.
 */
export function findPersonalEventsOnWorkShiftDay(
  shift: ScheduleEntry,
  personalEvents: PersonalEvent[],
  now: Date = new Date()
): { event: PersonalEvent; overlaps: boolean }[] {
  if (personalEvents.length === 0) return [];
  const shiftWin = getWorkShiftWindow(shift);
  const shiftWk = shift.weekdayKey || extractWeekdayKey(shift.dayLabel || '');
  const results: { event: PersonalEvent; overlaps: boolean }[] = [];

  for (const ev of personalEvents) {
    if (!datesMatchEventAndTarget(ev, shift.dateStr, shiftWk, now)) continue;
    const evWin = getPersonalEventWindow(ev);
    const overlaps = Boolean(shiftWin && windowsOverlap(evWin, shiftWin));
    results.push({ event: ev, overlaps });
  }
  return results;
}

/**
 * Finds ALL study/training entries on the same day as a work shift, flagging whether each overlaps the shift hours.
 */
export function findStudyEntriesOnWorkShiftDay(
  shift: ScheduleEntry,
  studyEntries: StudyEntry[]
): { study: StudyEntry; overlaps: boolean }[] {
  if (studyEntries.length === 0) return [];
  const shiftWin = getWorkShiftWindow(shift);
  const shiftShortDate = shift.dateStr ? normalizeDateStr(shift.dateStr) : '';
  const shiftWk = shift.weekdayKey || extractWeekdayKey(shift.dayLabel || '');
  const results: { study: StudyEntry; overlaps: boolean }[] = [];

  for (const st of studyEntries) {
    const parsedStudy = st.dateStr ? parseFlexibleStudyDate(st.dateStr) : null;
    const studyShortDate = parsedStudy
      ? parsedStudy.shortDate
      : st.dateStr
      ? normalizeDateStr(st.dateStr)
      : '';

    const sameDate = Boolean(shiftShortDate && studyShortDate && shiftShortDate === studyShortDate);
    const sameWeekdayFallback = Boolean(
      (!shiftShortDate || !studyShortDate) &&
        shiftWk &&
        st.weekdayKey &&
        shiftWk.toUpperCase() === st.weekdayKey.toUpperCase()
    );

    if (!sameDate && !sameWeekdayFallback) continue;
    const stWin = getStudyWindow(st);
    const overlaps = Boolean(shiftWin && windowsOverlap(stWin, shiftWin));
    results.push({ study: st, overlaps });
  }
  return results;
}

/**
 * Reverse lookup: find personal events conflicting with a specific Study Entry (for StudyScheduleView).
 */
export function findPersonalEventsForStudyEntry(
  study: StudyEntry,
  personalEvents: PersonalEvent[],
  now: Date = new Date()
): PersonalEvent[] {
  if (personalEvents.length === 0) return [];
  const studyWin = getStudyWindow(study);

  return personalEvents.filter((ev) => {
    if (!datesMatchEventAndTarget(ev, study.dateStr, study.weekdayKey, now)) return false;
    const evWin = getPersonalEventWindow(ev);
    return windowsOverlap(evWin, studyWin);
  });
}

export interface UnifiedAgendaDay {
  dateKey: string;       // YYYY-MM-DD
  dateStr: string;       // DD/MM/YYYY
  shortDate: string;     // DD/MM
  weekdayKey: string;
  diffDays: number;
  events: PersonalEvent[];
  studies: StudyEntry[];
  shifts: ScheduleEntry[];
  hasConflict: boolean;
}

/**
 * Merges dated Personal Events, Study Entries, and Work Shifts into a chronological 3-in-1 agenda
 * so users can inspect busy/conflict days across all three schedules at a glance.
 */
export function buildUnifiedAgenda(
  personalEvents: PersonalEvent[],
  studyEntries: StudyEntry[],
  workSchedules: ScheduleEntry[],
  now: Date = new Date()
): UnifiedAgendaDay[] {
  const dayMap = new Map<string, UnifiedAgendaDay>();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const ensureDay = (dateObj: Date): UnifiedAgendaDay => {
    const yyyy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;
    const existing = dayMap.get(dateKey);
    if (existing) return existing;

    const targetStart = new Date(yyyy, dateObj.getMonth(), dateObj.getDate()).getTime();
    const created: UnifiedAgendaDay = {
      dateKey,
      dateStr: `${dd}/${mm}/${yyyy}`,
      shortDate: `${dd}/${mm}`,
      weekdayKey: getWeekdayKeyFromDate(dateObj),
      diffDays: Math.round((targetStart - todayStart) / 86400000),
      events: [],
      studies: [],
      shifts: [],
      hasConflict: false
    };
    dayMap.set(dateKey, created);
    return created;
  };

  for (const ev of personalEvents) {
    const eff = getEffectiveEventDate(ev, now);
    if (eff) {
      ensureDay(eff.dateObj).events.push(ev);
    }
  }

  for (const st of studyEntries) {
    if (st.dateStr) {
      const parsed = parseFlexibleStudyDate(st.dateStr);
      if (parsed) {
        ensureDay(parsed.dateObj).studies.push(st);
      }
    }
  }

  for (const sh of workSchedules) {
    if (sh.dateStr) {
      const parsed = parseFlexibleStudyDate(sh.dateStr);
      if (parsed) {
        ensureDay(parsed.dateObj).shifts.push(sh);
      }
    }
  }

  // Flag conflicts per day
  const days = Array.from(dayMap.values());
  for (const day of days) {
    let conflicted = false;
    for (const ev of day.events) {
      const evWin = getPersonalEventWindow(ev);
      for (const sh of day.shifts) {
        const shWin = getWorkShiftWindow(sh);
        if (shWin && windowsOverlap(evWin, shWin)) conflicted = true;
      }
      for (const st of day.studies) {
        if (windowsOverlap(evWin, getStudyWindow(st))) conflicted = true;
      }
    }
    if (!conflicted) {
      for (const st of day.studies) {
        const stWin = getStudyWindow(st);
        for (const sh of day.shifts) {
          const shWin = getWorkShiftWindow(sh);
          if (shWin && windowsOverlap(stWin, shWin)) conflicted = true;
        }
      }
    }
    day.hasConflict = conflicted;
  }

  return days.sort((a, b) => {
    const aPast = a.diffDays < 0;
    const bPast = b.diffDays < 0;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return aPast ? b.diffDays - a.diffDays : a.diffDays - b.diffDays;
  });
}

export function formatPersonalEventsForCopy(
  events: PersonalEvent[],
  workSchedules: ScheduleEntry[],
  studyEntries: StudyEntry[]
): string {
  const sorted = sortPersonalEvents(events);
  if (sorted.length === 0) return 'Sự kiện cá nhân: Chưa có sự kiện nào.';

  const lines: string[] = ['Lịch sự kiện cá nhân:'];
  for (const ev of sorted) {
    const eff = getEffectiveEventDate(ev);
    const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
    const dayTitle = eff
      ? `${WEEKDAY_DISPLAY[eff.weekdayKey] || eff.weekdayKey} (${eff.dateStr})`
      : ev.dateStr;
    const timePart = formatEventTimeDisplay(ev);
    const conflicts = findEventConflicts(ev, workSchedules, studyEntries);
    const conflictNotes: string[] = [];
    if (conflicts.workShifts.length > 0) {
      conflictNotes.push(`TRÙNG CA: ${conflicts.workShifts.map((s) => s.shiftName).join(', ')}`);
    }
    if (conflicts.studyClasses.length > 0) {
      conflictNotes.push(
        `TRÙNG LỊCH HỌC: ${conflicts.studyClasses
          .map((c) => `${c.subject} (${formatStudyTimeRange(c) || STUDY_SESSION_SHORT[c.session]})`)
          .join(', ')}`
      );
    }

    const parts = [
      `[${cat.shortLabel}] ${ev.title}`,
      timePart,
      ev.location || '',
      conflictNotes.join(' · ')
    ].filter(Boolean);
    lines.push(`- ${dayTitle}: ${parts.join(' · ')}`);
  }

  return lines.join('\n').trim();
}

export interface ParsedPersonalEventItem {
  title: string;
  category: PersonalEventCategory;
  dateStr: string;
  weekdayKey: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  location: string;
  repeatYearly: boolean;
  note: string;
}

export interface ParsePersonalEventsResult {
  entries: ParsedPersonalEventItem[];
  detectedFormat: 'empty' | 'tsv' | 'lines' | 'blocks';
}

function inferEventCategory(text: string): PersonalEventCategory {
  const lower = text.toLowerCase();
  if (/(đám cưới|tiệc cưới|cưới hỏi|cưới|ăn hỏi|đính hôn|dạm ngõ|tân hôn|vu quy|lễ cưới|rước dâu)/i.test(lower)) {
    return 'wedding';
  }
  if (/(sinh nhật|\bsn\b|birthday|kỷ niệm|ngày cưới|thôi nôi|đầy tháng)/i.test(lower)) {
    return 'birthday';
  }
  if (/(gia đình|họp mặt|liên hoan|tất niên|tân niên|đám giỗ|giỗ|về quê|họp lớp|gặp mặt|nhậu|ăn uống|cúng)/i.test(lower)) {
    return 'family';
  }
  if (/(du lịch|nghỉ phép|đi chơi|chuyến bay|máy bay|phượt|dã ngoại|cắm trại|nghỉ mát|check[- ]?in)/i.test(lower)) {
    return 'travel';
  }
  if (/(khám|bác sĩ|bệnh viện|nha khoa|nhổ răng|làm răng|tiêm|tái khám|ngân hàng|làm giấy|công chứng|hành chính)/i.test(lower)) {
    return 'health';
  }
  return 'other';
}

function formatHm(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function extractDateFromEventText(
  text: string,
  now: Date = new Date()
): { dateStr: string; weekdayKey: string; matchedText: string } | null {
  // 1. YYYY/MM/DD or YYYY-MM-DD
  const ymd = text.match(/(?:ngày\s*)?\b(20\d{2})[\/.\-](\d{1,2})[\/.\-](\d{1,2})\b/i);
  if (ymd) {
    const parsed = parseFlexibleStudyDate(`${ymd[1]}/${ymd[2]}/${ymd[3]}`);
    if (parsed) return { dateStr: parsed.dateStr, weekdayKey: parsed.weekdayKey, matchedText: ymd[0] };
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = text.match(/(?:ngày\s*)?\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d{2})\b/i);
  if (dmy) {
    const parsed = parseFlexibleStudyDate(`${dmy[1]}/${dmy[2]}/${dmy[3]}`);
    if (parsed) return { dateStr: parsed.dateStr, weekdayKey: parsed.weekdayKey, matchedText: dmy[0] };
  }

  // 3. Vietnamese natural: "ngày 16 tháng 12 (năm 2026)"
  const vnDate = text.match(/(?:ngày\s+)?(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s*(?:năm\s*)?(20\d{2}))?\b/i);
  if (vnDate) {
    const d = Number(vnDate[1]);
    const mo = Number(vnDate[2]);
    const y = vnDate[3] ? Number(vnDate[3]) : now.getFullYear();
    const parsed = parseFlexibleStudyDate(`${d}/${mo}/${y}`);
    if (parsed) return { dateStr: parsed.dateStr, weekdayKey: parsed.weekdayKey, matchedText: vnDate[0] };
  }

  // 4. Short DD/MM (not preceded/followed by time or slash)
  const dm = text.match(/(?:ngày\s*)?\b(\d{1,2})\/(\d{1,2})\b(?!\/\d)/i);
  if (dm) {
    const d = Number(dm[1]);
    const mo = Number(dm[2]);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      const parsed = parseFlexibleStudyDate(`${d}/${mo}/${now.getFullYear()}`);
      if (parsed) return { dateStr: parsed.dateStr, weekdayKey: parsed.weekdayKey, matchedText: dm[0] };
    }
  }

  return null;
}

function extractTimeFromEventText(
  text: string,
  category: PersonalEventCategory
): {
  allDay: boolean;
  startTime: string;
  endTime: string;
  hasExplicitTime: boolean;
  matchedTexts: string[];
} {
  const matchedTexts: string[] = [];

  if (/\b(cả ngày|nguyên ngày|all\s*day|full\s*day)\b/i.test(text)) {
    const m = text.match(/\b(cả ngày|nguyên ngày|all\s*day|full\s*day)\b/i);
    if (m) matchedTexts.push(m[0]);
    return { allDay: true, startTime: '', endTime: '', hasExplicitTime: true, matchedTexts };
  }

  // Range: 11h-14h, 11:00 - 14:00, 18h30-21h, từ 11h đến 14h
  const rangeMatch = text.match(
    /(?:từ\s*)?(\d{1,2})\s*(?:[:hg]\s*(\d{1,2})?)\s*(?:[-–—~]|đến)\s*(\d{1,2})\s*(?:[:hg]\s*(\d{1,2})?)?/i
  );
  if (rangeMatch) {
    let sh = Number(rangeMatch[1]);
    const sm = rangeMatch[2] ? Number(rangeMatch[2]) : 0;
    let eh = Number(rangeMatch[3]);
    const em = rangeMatch[4] ? Number(rangeMatch[4]) : 0;
    if (sh >= 0 && sh <= 23 && eh >= 0 && eh <= 23 && sm <= 59 && em <= 59) {
      if (/tối|chiều/i.test(text) && sh >= 1 && sh <= 11 && eh <= 11) {
        sh += 12;
        eh += 12;
      }
      if (eh > sh || (eh === sh && em > sm)) {
        matchedTexts.push(rangeMatch[0]);
        return {
          allDay: false,
          startTime: formatHm(sh, sm),
          endTime: formatHm(eh, em),
          hasExplicitTime: true,
          matchedTexts
        };
      }
    }
  }

  // Single time with optional session word: "sáng 9h", "tối 18h30", "lúc 11h00", "17:30"
  const singleMatch = text.match(
    /(?:(sáng|trưa|chiều|tối|lúc)\s*)?(\d{1,2})\s*(?:[:hg]\s*(\d{1,2})|\s*[hg](?!\w))\s*(sáng|trưa|chiều|tối)?/i
  );
  if (singleMatch) {
    const sessionWord = (singleMatch[1] || singleMatch[4] || '').toLowerCase();
    let h = Number(singleMatch[2]);
    const m = singleMatch[3] ? Number(singleMatch[3]) : 0;
    if (h >= 0 && h <= 23 && m <= 59) {
      if ((sessionWord === 'chiều' || sessionWord === 'tối') && h >= 1 && h <= 11) {
        h += 12;
      }
      const endH = Math.min(23, h + 3);
      matchedTexts.push(singleMatch[0]);
      return {
        allDay: false,
        startTime: formatHm(h, m),
        endTime: formatHm(endH, m),
        hasExplicitTime: true,
        matchedTexts
      };
    }
  }

  // Session keyword only: "tiệc trưa", "tiệc tối", "buổi sáng", "buổi chiều"
  if (/\b(tiệc trưa|buổi trưa)\b/i.test(text)) {
    return { allDay: false, startTime: '11:00', endTime: '14:00', hasExplicitTime: true, matchedTexts };
  }
  if (/\b(tiệc tối|buổi tối)\b/i.test(text)) {
    return { allDay: false, startTime: '18:00', endTime: '21:00', hasExplicitTime: true, matchedTexts };
  }
  if (/\b(buổi sáng)\b/i.test(text)) {
    return { allDay: false, startTime: '08:30', endTime: '11:30', hasExplicitTime: true, matchedTexts };
  }
  if (/\b(buổi chiều)\b/i.test(text)) {
    return { allDay: false, startTime: '14:00', endTime: '17:00', hasExplicitTime: true, matchedTexts };
  }

  const meta = EVENT_CATEGORY_MAP[category];
  return {
    allDay: meta.defaultAllDay,
    startTime: meta.defaultAllDay ? '' : meta.defaultStartTime,
    endTime: meta.defaultAllDay ? '' : meta.defaultEndTime,
    hasExplicitTime: false,
    matchedTexts
  };
}

function cleanEventTitleSegment(raw: string): string {
  return raw
    .replace(/\b(thứ\s*[2-7]|chủ\s*nhật|cn|t[2-7])\b/gi, ' ')
    .replace(/[()[\]]/g, ' ')
    .replace(/^[\s\-–—:|,•·*]+|[\s\-–—:|,•·*]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildParsedEventFromLine(
  line: string,
  now: Date
): ParsedPersonalEventItem | null {
  const dateInfo = extractDateFromEventText(line, now);
  if (!dateInfo) return null;

  const category = inferEventCategory(line);
  const timeInfo = extractTimeFromEventText(line, category);
  const repeatYearly =
    category === 'birthday' || /(hàng năm|mỗi năm|lặp lại)/i.test(line);

  let working = line.replace(dateInfo.matchedText, ' ');
  for (const mt of timeInfo.matchedTexts) {
    working = working.replace(mt, ' ');
  }
  working = working.replace(/\b(hàng năm|mỗi năm)\b/gi, ' ');

  // Extract explicit location ("tại ...", "địa điểm: ...", "ở ...")
  let location = '';
  const locExplicit = working.match(/(?:địa điểm\s*:?\s*|tại\s+|ở\s+)([^|;\n]{2,80})$/i);
  if (locExplicit) {
    location = locExplicit[1].replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '').trim();
    working = working.slice(0, locExplicit.index).trim();
  } else {
    // Check trailing " - Location" or " | Location" when title part before it is meaningful
    const parts = working.split(/\s+(?:\||–|—|-)\s+/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const cleanedFirst = cleanEventTitleSegment(parts[0]);
      const cleanedSecond = cleanEventTitleSegment(parts.slice(1).join(' - '));
      if (cleanedFirst.length >= 3 && cleanedSecond.length >= 2) {
        working = cleanedFirst;
        location = cleanedSecond;
      }
    }
  }

  let title = cleanEventTitleSegment(working);
  if (!title) {
    title = EVENT_CATEGORY_MAP[category].label;
  }

  return {
    title: title.slice(0, 120),
    category,
    dateStr: dateInfo.dateStr.slice(0, 20),
    weekdayKey: dateInfo.weekdayKey,
    allDay: timeInfo.allDay,
    startTime: timeInfo.allDay ? '' : timeInfo.startTime.slice(0, 10),
    endTime: timeInfo.allDay ? '' : timeInfo.endTime.slice(0, 10),
    location: location.slice(0, 100),
    repeatYearly,
    note: ''
  };
}

/**
 * Smart parser for pasted personal events:
 * - Tab-separated rows (Excel / Google Sheets)
 * - Line-by-line Zalo messages / notes (e.g. "16/12/2026: Đám cưới bạn Minh 11h-14h - Nhà hàng ABC")
 * - Multi-line invitation blocks (title, date, time, location on consecutive lines)
 */
export function parsePastedPersonalEvents(
  rawText: string,
  now: Date = new Date()
): ParsePersonalEventsResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { entries: [], detectedFormat: 'empty' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. TSV / Spreadsheet rows (tabs)
  const tabbedLines = lines.filter((l) => l.includes('\t'));
  if (tabbedLines.length > 0 && tabbedLines.length >= Math.ceil(lines.length * 0.5)) {
    const entries: ParsedPersonalEventItem[] = [];
    for (const line of lines) {
      const cols = line.split('\t').map((c) => c.trim()).filter(Boolean);
      if (cols.length < 2) continue;
      // Skip likely header row
      if (
        /^(ngày|date|thời gian|sự kiện|tên sự kiện|nội dung)/i.test(cols[0]) &&
        !extractDateFromEventText(line, now)
      ) {
        continue;
      }
      let dateInfo: { dateStr: string; weekdayKey: string; matchedText: string } | null = null;
      let dateColIdx = -1;
      for (let i = 0; i < cols.length; i++) {
        const found = extractDateFromEventText(cols[i], now);
        if (found) {
          dateInfo = found;
          dateColIdx = i;
          break;
        }
      }
      if (!dateInfo) continue;

      const joined = cols.join(' ');
      const category = inferEventCategory(joined);
      const timeInfo = extractTimeFromEventText(joined, category);
      const repeatYearly =
        category === 'birthday' || /(hàng năm|mỗi năm|lặp lại)/i.test(joined);

      const nonDateCols = cols.filter((_, idx) => idx !== dateColIdx);
      const titleCol =
        nonDateCols.find(
          (c) =>
            !/^(cả ngày|\d{1,2}[:hg]\d{0,2}(\s*[-–—~]\s*\d{1,2}[:hg]\d{0,2})?)$/i.test(c)
        ) || EVENT_CATEGORY_MAP[category].label;
      const remainingCols = nonDateCols.filter(
        (c) =>
          c !== titleCol &&
          !/^(cả ngày|\d{1,2}[:hg]\d{0,2}(\s*[-–—~]\s*\d{1,2}[:hg]\d{0,2})?)$/i.test(c)
      );

      entries.push({
        title: titleCol.slice(0, 120),
        category,
        dateStr: dateInfo.dateStr.slice(0, 20),
        weekdayKey: dateInfo.weekdayKey,
        allDay: timeInfo.allDay,
        startTime: timeInfo.allDay ? '' : timeInfo.startTime.slice(0, 10),
        endTime: timeInfo.allDay ? '' : timeInfo.endTime.slice(0, 10),
        location: (remainingCols[0] || '').slice(0, 100),
        repeatYearly,
        note: remainingCols.slice(1).join(' · ').slice(0, 240)
      });
    }
    if (entries.length > 0) {
      return { entries, detectedFormat: 'tsv' };
    }
  }

  // 2. Check if multiple lines have dates (line-by-line format) vs multi-line blocks
  const dateLineIndices: number[] = [];
  lines.forEach((l, idx) => {
    if (extractDateFromEventText(l, now)) {
      dateLineIndices.push(idx);
    }
  });

  // 2A. Multi-line blocks: e.g. blank-line separated blocks OR consecutive lines where only 1 line per block has a date
  const rawBlocks = trimmed
    .split(/\r?\n\s*\r?\n+/)
    .map((b) => b.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length > 0);

  const looksLikeBlocks =
    (rawBlocks.length > 1 && rawBlocks.some((b) => b.length >= 2 && b.filter((l) => extractDateFromEventText(l, now)).length === 1)) ||
    (rawBlocks.length === 1 && lines.length >= 2 && dateLineIndices.length === 1);

  if (looksLikeBlocks) {
    const entries: ParsedPersonalEventItem[] = [];
    for (const blockLines of rawBlocks) {
      // If a block itself has multiple dated lines, parse line-by-line inside it
      const datedInside = blockLines.filter((l) => extractDateFromEventText(l, now));
      if (datedInside.length > 1) {
        for (const l of blockLines) {
          const item = buildParsedEventFromLine(l, now);
          if (item) entries.push(item);
        }
        continue;
      }

      const fullBlockText = blockLines.join(' ');
      const dateInfo = extractDateFromEventText(fullBlockText, now);
      if (!dateInfo) continue;

      const category = inferEventCategory(fullBlockText);
      const timeInfo = extractTimeFromEventText(fullBlockText, category);
      const repeatYearly =
        category === 'birthday' || /(hàng năm|mỗi năm|lặp lại)/i.test(fullBlockText);

      let title = '';
      let location = '';
      const extraNotes: string[] = [];

      for (const l of blockLines) {
        const hasDate = Boolean(extractDateFromEventText(l, now));
        const isPureTimeLine =
          /^(?:(?:giờ|thời gian|lúc|từ)\s*:?\s*)?(?:cả ngày|(?:sáng|trưa|chiều|tối)?\s*\d{1,2}\s*[:hg]\d{0,2}(?:\s*(?:[-–—~]|đến)\s*\d{1,2}\s*[:hg]?\d{0,2})?)$/i.test(
            l
          );
        const isLocLine = /^(?:địa điểm|địa chỉ|tại|ở|nhà hàng|trung tâm|quán)\b/i.test(l);

        if (isLocLine) {
          location = l.replace(/^(?:địa điểm|địa chỉ|tại|ở)\s*:?\s*/i, '').trim();
        } else if (isPureTimeLine) {
          continue;
        } else if (hasDate) {
          const leftover = cleanEventTitleSegment(
            l.replace(dateInfo.matchedText, ' ')
          );
          if (!title && leftover.length >= 3) {
            title = leftover;
          }
        } else if (!title) {
          title = cleanEventTitleSegment(l);
        } else if (!location && l.length <= 80) {
          location = l;
        } else {
          extraNotes.push(l);
        }
      }

      if (!title) {
        title = EVENT_CATEGORY_MAP[category].label;
      }

      entries.push({
        title: title.slice(0, 120),
        category,
        dateStr: dateInfo.dateStr.slice(0, 20),
        weekdayKey: dateInfo.weekdayKey,
        allDay: timeInfo.allDay,
        startTime: timeInfo.allDay ? '' : timeInfo.startTime.slice(0, 10),
        endTime: timeInfo.allDay ? '' : timeInfo.endTime.slice(0, 10),
        location: location.slice(0, 100),
        repeatYearly,
        note: extraNotes.join(' · ').slice(0, 240)
      });
    }
    if (entries.length > 0) {
      return { entries, detectedFormat: 'blocks' };
    }
  }

  // 3. Standard line-by-line parsing
  const entries: ParsedPersonalEventItem[] = [];
  for (const line of lines) {
    const item = buildParsedEventFromLine(line, now);
    if (item) {
      entries.push(item);
    }
  }

  return { entries, detectedFormat: entries.length > 0 ? 'lines' : 'empty' };
}
