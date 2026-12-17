import {
  ScheduleEntry,
  StudyColor,
  StudyEntry,
  StudyMode,
  StudySession
} from '../types';
import {
  WEEKDAY_DISPLAY,
  WEEKDAY_ORDER,
  extractWeekdayKey,
  getWeekdayKeyFromDate,
  normalizeDateStr
} from './scheduleParser';

export const STUDY_WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export const STUDY_SESSION_LABELS: Record<StudySession, string> = {
  morning: 'Buổi sáng',
  afternoon: 'Buổi chiều',
  evening: 'Buổi tối'
};

export const STUDY_SESSION_SHORT: Record<StudySession, string> = {
  morning: 'Sáng',
  afternoon: 'Chiều',
  evening: 'Tối'
};

export const STUDY_SESSION_ORDER: Record<StudySession, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2
};

export const STUDY_MODE_LABELS: Record<StudyMode, string> = {
  offline: 'Trực tiếp',
  online: 'Online',
  exam: 'Kiểm tra / Thi'
};

export interface TimePreset {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  session: StudySession;
}

export const TIME_PRESETS: TimePreset[] = [
  { id: 'm830', label: 'Sáng 8h30', startTime: '08:30', endTime: '', session: 'morning' },
  { id: 'm900', label: 'Sáng 9h', startTime: '09:00', endTime: '', session: 'morning' },
  { id: 'm930', label: 'Sáng 9h30', startTime: '09:30', endTime: '', session: 'morning' },
  { id: 'a1400', label: 'Chiều 14h', startTime: '14:00', endTime: '', session: 'afternoon' },
  { id: 'a1500', label: 'Chiều 15h', startTime: '15:00', endTime: '', session: 'afternoon' },
  { id: 'e1900', label: 'Tối 19h', startTime: '19:00', endTime: '', session: 'evening' }
];

export const STUDY_COLORS: {
  id: StudyColor;
  label: string;
  dot: string;
  bar: string;
  subtle: string;
}[] = [
  {
    id: 'cobalt',
    label: 'Xanh dương',
    dot: 'bg-[#0B57D0] dark:bg-[#7AB3FF]',
    bar: 'bg-[#0B57D0] dark:bg-[#7AB3FF]',
    subtle: 'bg-[#E8F1FF]/60 dark:bg-[#1B2E4E]/50'
  },
  {
    id: 'emerald',
    label: 'Xanh lá',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    subtle: 'bg-emerald-50/70 dark:bg-emerald-950/35'
  },
  {
    id: 'amber',
    label: 'Vàng cam',
    dot: 'bg-amber-500 dark:bg-amber-400',
    bar: 'bg-amber-500 dark:bg-amber-400',
    subtle: 'bg-amber-50/70 dark:bg-amber-950/35'
  },
  {
    id: 'violet',
    label: 'Tím',
    dot: 'bg-violet-600 dark:bg-violet-400',
    bar: 'bg-violet-600 dark:bg-violet-400',
    subtle: 'bg-violet-50/70 dark:bg-violet-950/35'
  },
  {
    id: 'rose',
    label: 'Hồng đỏ',
    dot: 'bg-rose-600 dark:bg-rose-400',
    bar: 'bg-rose-600 dark:bg-rose-400',
    subtle: 'bg-rose-50/70 dark:bg-rose-950/35'
  },
  {
    id: 'slate',
    label: 'Trung tính',
    dot: 'bg-slate-500 dark:bg-slate-400',
    bar: 'bg-slate-500 dark:bg-slate-400',
    subtle: 'bg-slate-100/80 dark:bg-slate-800/40'
  }
];

export interface ParsedStudyItem {
  subject: string;
  weekdayKey: string;
  session: StudySession;
  startTime: string;
  endTime: string;
  periods: string;      // Yêu cầu / Trạng thái (VD: 100% tham gia) hoặc Tiết học
  room: string;         // Online / Địa điểm / Mã CH
  instructor: string;   // Nhân viên / Mã CH / Giảng viên
  mode: StudyMode;
  dateStr: string;      // DD/MM/YYYY hoặc DD/MM
  note: string;
  color: StudyColor;
  sortOrder: number;
  employeeName?: string; // Dùng để lọc theo nhân viên khi dán bảng nhiều người
}

export interface StudyParseResult {
  entries: ParsedStudyItem[];
  employeeNames: string[];
}

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function toMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const m = timeStr.trim().match(/^(\d{1,2})(?:[:hg](\d{1,2})?)?$/i);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function normalizeClockToken(token: string): string {
  const m = token.trim().match(/^(\d{1,2})(?:[:hg](\d{1,2})?)?$/i);
  if (!m) return '';
  const hh = Number(m[1]);
  const mm = m[2] ? Number(m[2]) : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Parses flexible date formats:
 * - YYYY/MM/DD or YYYY-MM-DD (e.g. 2026/12/16)
 * - DD/MM/YYYY or DD-MM-YYYY (e.g. 16/12/2026)
 * - DD/MM (assumes current year)
 */
export function parseFlexibleStudyDate(raw: string): {
  dateObj: Date;
  dateStr: string;
  shortDate: string;
  isoDate: string;
  weekdayKey: string;
} | null {
  const text = raw.trim();
  if (!text) return null;

  // Format 1: YYYY/MM/DD or YYYY-MM-DD
  const ymd = text.match(/\b(20\d{2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{1,2})\b/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dateObj = new Date(year, month - 1, day);
      if (dateObj.getMonth() === month - 1 && dateObj.getDate() === day) {
        const dd = String(day).padStart(2, '0');
        const mm = String(month).padStart(2, '0');
        return {
          dateObj,
          dateStr: `${dd}/${mm}/${year}`,
          shortDate: `${dd}/${mm}`,
          isoDate: `${year}-${mm}-${dd}`,
          weekdayKey: getWeekdayKeyFromDate(dateObj)
        };
      }
    }
  }

  // Format 2: DD/MM/YYYY or DD-MM-YYYY
  const dmyFull = text.match(/\b(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(20\d{2})\b/);
  if (dmyFull) {
    const day = Number(dmyFull[1]);
    const month = Number(dmyFull[2]);
    const year = Number(dmyFull[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dateObj = new Date(year, month - 1, day);
      if (dateObj.getMonth() === month - 1 && dateObj.getDate() === day) {
        const dd = String(day).padStart(2, '0');
        const mm = String(month).padStart(2, '0');
        return {
          dateObj,
          dateStr: `${dd}/${mm}/${year}`,
          shortDate: `${dd}/${mm}`,
          isoDate: `${year}-${mm}-${dd}`,
          weekdayKey: getWeekdayKeyFromDate(dateObj)
        };
      }
    }
  }

  // Format 3: DD/MM
  const dmyShort = text.match(/\b(\d{1,2})\s*[/-]\s*(\d{1,2})\b/);
  if (dmyShort) {
    const day = Number(dmyShort[1]);
    const month = Number(dmyShort[2]);
    const year = new Date().getFullYear();
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dateObj = new Date(year, month - 1, day);
      if (dateObj.getMonth() === month - 1 && dateObj.getDate() === day) {
        const dd = String(day).padStart(2, '0');
        const mm = String(month).padStart(2, '0');
        return {
          dateObj,
          dateStr: `${dd}/${mm}`,
          shortDate: `${dd}/${mm}`,
          isoDate: `${year}-${mm}-${dd}`,
          weekdayKey: getWeekdayKeyFromDate(dateObj)
        };
      }
    }
  }

  return null;
}

export function dateStrToIsoInput(dateStr?: string): string {
  if (!dateStr) return '';
  const parsed = parseFlexibleStudyDate(dateStr);
  return parsed ? parsed.isoDate : '';
}

export function isoInputToDateInfo(isoVal: string): {
  dateStr: string;
  weekdayKey: string;
} | null {
  if (!isoVal) return null;
  const parsed = parseFlexibleStudyDate(isoVal);
  if (!parsed) return null;
  return {
    dateStr: parsed.dateStr,
    weekdayKey: parsed.weekdayKey
  };
}

export function getRelativeDateLabel(dateStr?: string, now: Date = new Date()): {
  label: string;
  tone: 'today' | 'upcoming' | 'past';
} | null {
  if (!dateStr) return null;
  const parsed = parseFlexibleStudyDate(dateStr);
  if (!parsed) return null;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(
    parsed.dateObj.getFullYear(),
    parsed.dateObj.getMonth(),
    parsed.dateObj.getDate()
  ).getTime();

  const diffDays = Math.round((targetStart - todayStart) / 86400000);
  if (diffDays === 0) return { label: 'Hôm nay', tone: 'today' };
  if (diffDays === 1) return { label: 'Ngày mai', tone: 'upcoming' };
  if (diffDays > 1 && diffDays <= 14) return { label: `Còn ${diffDays} ngày`, tone: 'upcoming' };
  if (diffDays > 14) return { label: parsed.shortDate, tone: 'upcoming' };
  return { label: 'Đã qua', tone: 'past' };
}

export function inferSessionFromTime(startTime?: string, periods?: string): StudySession {
  const mins = toMinutes(startTime);
  if (mins !== null) {
    if (mins < 12 * 60) return 'morning';
    if (mins < 17 * 60 + 30) return 'afternoon';
    return 'evening';
  }
  if (periods) {
    const plain = stripAccents(periods).toLowerCase();
    if (plain.includes('chieu')) return 'afternoon';
    if (plain.includes('toi')) return 'evening';
    if (plain.includes('sang')) return 'morning';
    const m = periods.match(/(\d{1,2})/);
    if (m) {
      const p = Number(m[1]);
      if (p <= 6) return 'morning';
      if (p <= 12) return 'afternoon';
      return 'evening';
    }
  }
  return 'morning';
}

export function computeStudySortOrder(
  weekdayKey: string,
  session: StudySession,
  startTime?: string
): number {
  const dayIdx = weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[weekdayKey] : 7;
  const mins = toMinutes(startTime);
  const timePart = mins !== null ? Math.floor(mins / 10) : STUDY_SESSION_ORDER[session] * 50 + 40;
  return Math.min(2000, dayIdx * 200 + Math.min(199, timePart));
}

export function sortStudyEntries(entries: StudyEntry[]): StudyEntry[] {
  return [...entries].sort((a, b) => {
    const dateA = a.dateStr ? parseFlexibleStudyDate(a.dateStr) : null;
    const dateB = b.dateStr ? parseFlexibleStudyDate(b.dateStr) : null;

    if (dateA && dateB) {
      const tDiff = dateA.dateObj.getTime() - dateB.dateObj.getTime();
      if (tDiff !== 0) return tDiff;
    } else if (dateA && !dateB) {
      return -1;
    } else if (!dateA && dateB) {
      return 1;
    } else {
      const dayA = a.weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[a.weekdayKey] : 9;
      const dayB = b.weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[b.weekdayKey] : 9;
      if (dayA !== dayB) return dayA - dayB;
    }

    const minA = toMinutes(a.startTime);
    const minB = toMinutes(b.startTime);
    if (minA !== null && minB !== null && minA !== minB) return minA - minB;

    const sesDiff = STUDY_SESSION_ORDER[a.session] - STUDY_SESSION_ORDER[b.session];
    if (sesDiff !== 0) return sesDiff;

    return (a.subject || '').localeCompare(b.subject || '', 'vi');
  });
}

export function isStudyEntryToday(entry: StudyEntry, now: Date = new Date()): boolean {
  const todayDd = String(now.getDate()).padStart(2, '0');
  const todayMm = String(now.getMonth() + 1).padStart(2, '0');
  const todayShort = `${todayDd}/${todayMm}`;
  const todayWeekday = getWeekdayKeyFromDate(now);

  if (entry.dateStr && entry.dateStr.trim()) {
    const parsed = parseFlexibleStudyDate(entry.dateStr);
    if (parsed) {
      return (
        parsed.dateObj.getDate() === now.getDate() &&
        parsed.dateObj.getMonth() === now.getMonth() &&
        parsed.dateObj.getFullYear() === now.getFullYear()
      );
    }
    const normalized = normalizeDateStr(entry.dateStr);
    if (normalized) return normalized === todayShort;
  }

  return (entry.weekdayKey || '').toUpperCase() === todayWeekday;
}

/**
 * Returns true if a dated study entry is already in the past (previous date, or today after its end time).
 * Undated weekly recurring entries return false.
 */
export function isStudyEntryPast(entry: StudyEntry, now: Date = new Date()): boolean {
  if (!entry.dateStr || !entry.dateStr.trim()) return false;
  const parsed = parseFlexibleStudyDate(entry.dateStr);
  if (!parsed) return false;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(
    parsed.dateObj.getFullYear(),
    parsed.dateObj.getMonth(),
    parsed.dateObj.getDate()
  ).getTime();

  const diffDays = Math.round((targetStart - todayStart) / 86400000);
  if (diffDays < 0) return true;
  if (diffDays > 0) return false;

  // Same calendar day: check if the session has already finished
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const endMins = toMinutes(entry.endTime);
  if (endMins !== null) {
    return nowMins >= endMins;
  }
  const startMins = toMinutes(entry.startTime);
  if (startMins !== null) {
    return nowMins >= startMins + 120;
  }
  if (entry.session === 'morning') return nowMins >= 12 * 60;
  if (entry.session === 'afternoon') return nowMins >= 17 * 60 + 30;
  return nowMins >= 22 * 60;
}

export interface UpcomingStudyResult {
  entry: StudyEntry;
  isToday: boolean;
  label: string;
}

/**
 * Finds the soonest upcoming (or currently active today) study session.
 * Never falls back to past dated sessions.
 */
export function findNextUpcomingStudyEntry(
  entries: StudyEntry[],
  now: Date = new Date()
): UpcomingStudyResult | null {
  if (!entries || entries.length === 0) return null;
  const sorted = sortStudyEntries(entries);

  // 1. Active / not-yet-ended session today
  const activeToday = sorted.find(
    (entry) => isStudyEntryToday(entry, now) && !isStudyEntryPast(entry, now)
  );
  if (activeToday) {
    return { entry: activeToday, isToday: true, label: 'Hôm nay' };
  }

  // 2. Soonest future dated session (diffDays > 0)
  for (const entry of sorted) {
    if (!entry.dateStr || !entry.dateStr.trim()) continue;
    if (isStudyEntryPast(entry, now)) continue;
    const rel = getRelativeDateLabel(entry.dateStr, now);
    if (rel && rel.tone === 'upcoming') {
      return { entry, isToday: false, label: rel.label };
    }
  }

  // 3. Fallback only to recurring (undated) weekly classes, sorted by soonest weekday from today
  const recurring = sorted.filter((entry) => !entry.dateStr || !entry.dateStr.trim());
  if (recurring.length > 0) {
    const todayWk = getWeekdayKeyFromDate(now);
    const todayIdx = todayWk in WEEKDAY_ORDER ? WEEKDAY_ORDER[todayWk] : 0;
    const nowMins = now.getHours() * 60 + now.getMinutes();

    let best: StudyEntry | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const entry of recurring) {
      const idx = entry.weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[entry.weekdayKey] : 7;
      let dayDelta = (idx - todayIdx + 7) % 7;
      const startMins = toMinutes(entry.startTime) ?? (entry.session === 'morning' ? 480 : entry.session === 'afternoon' ? 810 : 1080);
      const endMins = toMinutes(entry.endTime) ?? startMins + 120;
      if (dayDelta === 0 && nowMins >= endMins) {
        dayDelta = 7;
      }
      const score = dayDelta * 1440 + startMins;
      if (score < bestScore) {
        bestScore = score;
        best = entry;
      }
    }

    if (best) {
      return {
        entry: best,
        isToday: false,
        label: WEEKDAY_DISPLAY[best.weekdayKey] || best.weekdayKey
      };
    }
  }

  return null;
}

export function formatStudyTimeRange(entry: Pick<StudyEntry, 'startTime' | 'endTime'>): string {
  if (entry.startTime && entry.endTime) return `${entry.startTime} – ${entry.endTime}`;
  if (entry.startTime) return entry.startTime;
  return '';
}

function parseRangeMinutes(rangeStr?: string): { start: number; end: number } | null {
  if (!rangeStr) return null;
  const m = rangeStr.match(
    /(\d{1,2}(?:[:hg]\d{0,2})?)\s*[-–—~]\s*(\d{1,2}(?:[:hg]\d{0,2})?)/i
  );
  if (!m) return null;
  const start = toMinutes(normalizeClockToken(m[1]));
  const end = toMinutes(normalizeClockToken(m[2]));
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

function getStudyWindowMinutes(entry: StudyEntry): { start: number; end: number } {
  const start = toMinutes(entry.startTime);
  const end = toMinutes(entry.endTime);
  if (start !== null && end !== null && end > start) {
    return { start, end };
  }
  if (start !== null) {
    return { start, end: start + 120 };
  }
  if (entry.session === 'morning') return { start: 8 * 60, end: 11 * 60 + 30 };
  if (entry.session === 'afternoon') return { start: 13 * 60 + 30, end: 17 * 60 };
  return { start: 18 * 60, end: 21 * 60 };
}

function getShiftWindowMinutes(shift: ScheduleEntry): { start: number; end: number } | null {
  if (shift.shiftType === 'off' || shift.isCoveredByOther) return null;
  const parsed = parseRangeMinutes(shift.timeRange);
  if (parsed) return parsed;
  if (shift.shiftType === 'morning') return { start: 8 * 60, end: 15 * 60 };
  if (shift.shiftType === 'afternoon') return { start: 14 * 60, end: 22 * 60 };
  if (shift.shiftType === 'full') return { start: 8 * 60, end: 22 * 60 };
  return null;
}

/**
 * Checks if a study/training entry overlaps with any non-OFF work schedule on the same date or weekday.
 */
export function findConflictingWorkShift(
  studyEntry: StudyEntry,
  workSchedules: ScheduleEntry[]
): ScheduleEntry | null {
  if (!workSchedules || workSchedules.length === 0) return null;

  const studyParsedDate = studyEntry.dateStr ? parseFlexibleStudyDate(studyEntry.dateStr) : null;
  const studyShortDate = studyParsedDate
    ? studyParsedDate.shortDate
    : studyEntry.dateStr
    ? normalizeDateStr(studyEntry.dateStr)
    : '';
  const studyWin = getStudyWindowMinutes(studyEntry);

  for (const shift of workSchedules) {
    if (shift.shiftType === 'off' || shift.isCoveredByOther) continue;

    const shiftShortDate = shift.dateStr ? normalizeDateStr(shift.dateStr) : '';
    const shiftWk = shift.weekdayKey || extractWeekdayKey(shift.dayLabel || '');

    const sameDate = Boolean(studyShortDate && shiftShortDate && studyShortDate === shiftShortDate);
    const sameWeekdayFallback = Boolean(
      (!studyShortDate || !shiftShortDate) &&
        shiftWk &&
        shiftWk.toUpperCase() === studyEntry.weekdayKey.toUpperCase()
    );

    if (!sameDate && !sameWeekdayFallback) continue;

    const shiftWin = getShiftWindowMinutes(shift);
    if (!shiftWin) continue;

    if (studyWin.start < shiftWin.end && shiftWin.start < studyWin.end) {
      return shift;
    }
  }

  return null;
}

const COLOR_CYCLE: StudyColor[] = ['cobalt', 'emerald', 'violet', 'amber', 'rose', 'slate'];

function pickColorForSubject(subject: string): StudyColor {
  const key = stripAccents(subject).toLowerCase().trim();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return COLOR_CYCLE[Math.abs(hash) % COLOR_CYCLE.length];
}

// --- CORPORATE TRAINING / SHEET RECORD DETECTORS ---

function isEmployeeIdToken(line: string): boolean {
  return /^(?:S\d{5,7}|(?:NV|CPS|KT|BH)\d{3,7})$/i.test(line.trim());
}

function isStoreCodeToken(line: string): boolean {
  const t = line.trim();
  return /^(?:S\d{2,4}|\d{3,4}[A-Z]{2,4}|CH\d{2,4})$/i.test(t) && !isEmployeeIdToken(t);
}

function isAttendanceLine(line: string): boolean {
  const plain = stripAccents(line).toLowerCase().trim();
  return (
    /\d{1,3}\s*%\s*tham\s*gia/.test(plain) ||
    /^(bat\s*buoc|khong\s*bat\s*buoc|tu\s*chon|da\s*tham\s*gia|chua\s*tham\s*gia|vang|tham\s*gia\s*100%|yeu\s*cau\s*tham\s*gia)$/i.test(
      plain
    )
  );
}

function isTimeScheduleLine(line: string): boolean {
  const plain = stripAccents(line).toLowerCase().trim();
  const hasSessionWord = /\b(sang|chieu|toi|trua)\b/.test(plain);
  const hasClock = /\b\d{1,2}\s*(?:h|g|:)\s*\d{0,2}\b/i.test(plain);
  const hasModeWord = /\b(online|offline|truc\s*tiep|truc\s*tuyen|meet|zoom|teams)\b/.test(plain);
  return (hasSessionWord && (hasClock || hasModeWord)) || (hasClock && hasModeWord);
}

function isPurePersonName(line: string): boolean {
  const t = line.trim();
  if (t.length < 4 || t.length > 48) return false;
  if (/\d/.test(t)) return false;
  if (/[()|/:]/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length < 2 || words.length > 5) return false;
  const plain = stripAccents(t).toLowerCase();
  if (/\b(dao\s*tao|nghiep\s*vu|khoa\s*hoc|online|offline|sang|chieu|toi|tham\s*gia|lich|buoi)\b/.test(plain)) {
    return false;
  }
  // Typically ALL CAPS or Title Case Vietnamese personal name
  const isAllUpper = t === t.toUpperCase() && /[A-ZÀ-Ỹ]/.test(t);
  return isAllUpper;
}

function extractTimeAndModeFromLine(raw: string): {
  session: StudySession;
  startTime: string;
  endTime: string;
  mode: StudyMode;
  location: string;
} {
  const plain = stripAccents(raw).toLowerCase();
  let startTime = '';
  let endTime = '';

  // Range first: "9h - 11h", "08:30 - 11:30"
  const rangeMatch = raw.match(
    /(\d{1,2}(?:[:hg]\d{0,2})?)\s*(?:-|–|—|~|đến|den)\s*(\d{1,2}(?:[:hg]\d{0,2})?)/i
  );
  let rest = raw;
  if (rangeMatch) {
    const s = normalizeClockToken(rangeMatch[1]);
    const e = normalizeClockToken(rangeMatch[2]);
    if (s && e) {
      startTime = s;
      endTime = e;
      rest = rest.replace(rangeMatch[0], ' ');
    }
  } else {
    // Single clock: "Sáng 9h", "14h30", "09:00"
    const singleMatch = raw.match(/\b(\d{1,2}\s*(?:[hg:]\s*\d{0,2}))\b/i);
    if (singleMatch) {
      const normalized = normalizeClockToken(singleMatch[1].replace(/\s+/g, ''));
      if (normalized) {
        startTime = normalized;
        rest = rest.replace(singleMatch[0], ' ');
      }
    }
  }

  // Adjust 12h clock if user wrote "Chiều 2h" or "Tối 7h"
  if (startTime) {
    const [hhStr, mmStr] = startTime.split(':');
    let hh = Number(hhStr);
    if (/\b(chieu|toi)\b/.test(plain) && hh >= 1 && hh <= 11) {
      hh += 12;
      startTime = `${String(hh).padStart(2, '0')}:${mmStr}`;
    }
  }

  let session: StudySession = inferSessionFromTime(startTime);
  if (!startTime) {
    if (/\bchieu\b/.test(plain)) session = 'afternoon';
    else if (/\btoi\b/.test(plain)) session = 'evening';
    else session = 'morning';
  }

  let mode: StudyMode = 'offline';
  if (/\b(thi|kiem\s*tra|test|danh\s*gia|sat\s*hach)\b/.test(plain)) {
    mode = 'exam';
  } else if (/\b(online|truc\s*tuyen|meet|zoom|teams|e-learning)\b/.test(plain)) {
    mode = 'online';
  }

  const location = rest
    .replace(/\b(buổi\s*)?(sáng|sang|chiều|chieu|tối|toi|trưa|trua)\b/gi, '')
    .replace(/^[\s\-–—:|,]+|[\s\-–—:|,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

  return { session, startTime, endTime, mode, location };
}

function parseCorporateCells(cells: string[]): ParsedStudyItem | null {
  let empId = '';
  let empName = '';
  let storeCode = '';
  let dateInfo: ReturnType<typeof parseFlexibleStudyDate> = null;
  let attendance = '';
  let timeLine = '';
  const subjectCandidates: string[] = [];

  for (const rawCell of cells) {
    const cell = rawCell.trim();
    if (!cell) continue;

    if (!empId && isEmployeeIdToken(cell)) {
      empId = cell.toUpperCase();
      continue;
    }
    if (!storeCode && (isStoreCodeToken(cell) || (Boolean(empId) && /^(?:S|CH)\d{2,5}$/i.test(cell)))) {
      storeCode = cell.toUpperCase();
      continue;
    }
    if (!dateInfo) {
      const parsedDate = parseFlexibleStudyDate(cell);
      if (parsedDate && cell.replace(/[\d/\-\s]/g, '').length <= 8) {
        dateInfo = parsedDate;
        continue;
      }
    }
    if (!attendance && isAttendanceLine(cell)) {
      attendance = cell.slice(0, 30);
      continue;
    }
    if (!timeLine && isTimeScheduleLine(cell)) {
      timeLine = cell;
      continue;
    }
    if (!empName && isPurePersonName(cell)) {
      empName = cell;
      continue;
    }
    subjectCandidates.push(cell);
  }

  // Must have at least a subject candidate AND (date or time line)
  if (subjectCandidates.length === 0 || (!dateInfo && !timeLine)) {
    return null;
  }

  const rawSubject = subjectCandidates[0];
  const extraSubjectNotes = subjectCandidates.slice(1);
  const parsedTime = timeLine
    ? extractTimeAndModeFromLine(timeLine)
    : { session: 'morning' as StudySession, startTime: '', endTime: '', mode: 'offline' as StudyMode, location: '' };

  const plainCombined = stripAccents(`${rawSubject} ${timeLine} ${extraSubjectNotes.join(' ')}`).toLowerCase();
  let mode: StudyMode = parsedTime.mode;
  if (/\b(thi|kiem\s*tra|test|sat\s*hach)\b/.test(plainCombined)) {
    mode = 'exam';
  } else if (/\b(online|truc\s*tuyen|meet|zoom|teams)\b/.test(plainCombined)) {
    mode = 'online';
  }

  // Clean "(Online)" suffix out of subject only if mode is already clearly Online? Keeping original title is helpful and faithful, just trim cleanly!
  const subject = rawSubject.trim().slice(0, 120);
  const weekdayKey = dateInfo ? dateInfo.weekdayKey : 'T2';
  const dateStr = dateInfo ? dateInfo.dateStr : '';

  const roomParts: string[] = [];
  if (parsedTime.location) roomParts.push(parsedTime.location);
  else if (mode === 'online') roomParts.push('Online');
  const room = roomParts.join(' · ').slice(0, 80);

  const metaParts: string[] = [];
  if (storeCode) metaParts.push(storeCode);
  if (empName) metaParts.push(empName);
  if (empId) metaParts.push(empId);
  const instructor = metaParts.join(' · ').slice(0, 80);

  const note = extraSubjectNotes.join(' · ').slice(0, 240);

  return {
    subject,
    weekdayKey,
    session: parsedTime.session,
    startTime: parsedTime.startTime,
    endTime: parsedTime.endTime,
    periods: attendance,
    room,
    instructor,
    mode,
    dateStr,
    note,
    color: pickColorForSubject(subject),
    sortOrder: computeStudySortOrder(weekdayKey, parsedTime.session, parsedTime.startTime),
    employeeName: empName || undefined
  };
}

/**
 * Splits a multi-line vertical paste into corporate training records.
 * Handles 1 record (like user's exact 7-line example) OR multiple records stacked vertically.
 */
function parseCorporateVerticalBlocks(lines: string[]): ParsedStudyItem[] {
  // Strategy 1: Split whenever we encounter a new Employee ID line (e.g. S16991) or after a complete record
  const blocks: string[][] = [];
  let current: string[] = [];
  let hasDateInCurrent = false;
  let hasTimeInCurrent = false;

  for (const line of lines) {
    const startsNewByEmpId = isEmployeeIdToken(line) && current.length >= 2;
    const startsNewAfterComplete = hasDateInCurrent && hasTimeInCurrent;

    if (startsNewByEmpId || startsNewAfterComplete) {
      if (current.length > 0) blocks.push(current);
      current = [line];
      hasDateInCurrent = Boolean(parseFlexibleStudyDate(line) && line.replace(/[\d/\-\s]/g, '').length <= 8);
      hasTimeInCurrent = isTimeScheduleLine(line);
      continue;
    }

    current.push(line);
    if (parseFlexibleStudyDate(line) && line.replace(/[\d/\-\s]/g, '').length <= 8) {
      hasDateInCurrent = true;
    }
    if (isTimeScheduleLine(line)) {
      hasTimeInCurrent = true;
    }
  }
  if (current.length > 0) blocks.push(current);

  const parsed: ParsedStudyItem[] = [];
  for (const block of blocks) {
    const item = parseCorporateCells(block);
    if (item) parsed.push(item);
  }
  return parsed;
}

function parseStudyDetails(
  rawBody: string,
  weekdayKey: string,
  explicitDateStr = ''
): ParsedStudyItem | null {
  let text = rawBody.replace(/\s+/g, ' ').trim();
  if (!text) return null;

  let dateStr = explicitDateStr;
  let resolvedWeekday = weekdayKey;
  if (!dateStr) {
    const parsedDate = parseFlexibleStudyDate(text);
    if (parsedDate) {
      dateStr = parsedDate.dateStr;
      if (!resolvedWeekday) resolvedWeekday = parsedDate.weekdayKey;
      text = text
        .replace(/\b20\d{2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{1,2}\b/, ' ')
        .replace(/\b\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*20\d{2})?\b/, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
  }

  let attendance = '';
  const attMatch = text.match(/(\d{1,3}\s*%\s*tham\s*gia|bắt\s*buộc|bat\s*buoc)/i);
  if (attMatch) {
    attendance = attMatch[0].trim().slice(0, 30);
    text = text.replace(attMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  let startTime = '';
  let endTime = '';
  const timeMatch = text.match(
    /(\d{1,2}(?:[:hg]\d{0,2})?)\s*(?:-|–|—|~|đến|den)\s*(\d{1,2}(?:[:hg]\d{0,2})?)/i
  );
  if (timeMatch) {
    const s = normalizeClockToken(timeMatch[1]);
    const e = normalizeClockToken(timeMatch[2]);
    if (s && e) {
      startTime = s;
      endTime = e;
      text = text.replace(timeMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  } else {
    const singleTime = text.match(/\b(\d{1,2}\s*[hg:]\s*\d{0,2})\b/i);
    if (singleTime) {
      const s = normalizeClockToken(singleTime[1].replace(/\s+/g, ''));
      if (s) {
        startTime = s;
        text = text.replace(singleTime[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }

  let periods = attendance;
  if (!periods) {
    const periodMatch = text.match(/(?:tiết|tiet)\s*(\d{1,2})\s*(?:[-–—~]|đến|den)?\s*(\d{1,2})?/i);
    if (periodMatch) {
      periods = periodMatch[2]
        ? `Tiết ${periodMatch[1]} - ${periodMatch[2]}`
        : `Tiết ${periodMatch[1]}`;
      text = text.replace(periodMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  let room = '';
  const roomMatch = text.match(
    /(?:phòng|phong|p\.?|lab|hội\s*trường|giảng\s*đường)\s*[:.]?\s*([A-Za-z0-9.\-_\/]{2,24})/i
  );
  if (roomMatch) {
    room = roomMatch[0].replace(/^p\.\s*/i, 'P.').trim().slice(0, 80);
    text = text.replace(roomMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  let instructor = '';
  const gvMatch = text.match(/(?:gv|giảng\s*viên|giang\s*vien|thầy|thay|cô|co)\s*[:.]?\s*([^|,;\n()]+)/i);
  if (gvMatch) {
    instructor = gvMatch[1].trim().slice(0, 80);
    text = text.replace(gvMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  const plainAll = stripAccents(rawBody).toLowerCase();
  let mode: StudyMode = 'offline';
  if (/\b(thi|kiem\s*tra|cuoi\s*ky|giua\s*ky|exam|test|sat\s*hach)\b/.test(plainAll)) {
    mode = 'exam';
  } else if (/\b(online|zoom|meet|teams|ms teams|e-learning|truc\s*tuyen)\b/.test(plainAll)) {
    mode = 'online';
    if (!room) {
      if (plainAll.includes('meet')) room = 'Google Meet';
      else if (plainAll.includes('zoom')) room = 'Zoom';
      else if (plainAll.includes('teams')) room = 'MS Teams';
      else room = 'Online';
    }
  }

  const subject = text
    .replace(/\b(buổi\s*)?(sáng|sang|chiều|chieu|tối|toi)\b/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/^[\s\-–—:|•*,]+|[\s\-–—:|•*,]+$/g, '')
    .replace(/\s*[|]\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  if (!subject) return null;

  let session = inferSessionFromTime(startTime, periods);
  if (!startTime) {
    if (/\bchieu\b/.test(plainAll)) session = 'afternoon';
    else if (/\btoi\b/.test(plainAll)) session = 'evening';
  } else if (/\b(chieu|toi)\b/.test(plainAll)) {
    const [hhStr, mmStr] = startTime.split(':');
    const hh = Number(hhStr);
    if (hh >= 1 && hh <= 11) {
      startTime = `${String(hh + 12).padStart(2, '0')}:${mmStr}`;
      session = inferSessionFromTime(startTime);
    }
  }

  const finalWk = resolvedWeekday || 'T2';

  return {
    subject,
    weekdayKey: finalWk,
    session,
    startTime,
    endTime,
    periods,
    room,
    instructor,
    mode,
    dateStr,
    note: '',
    color: pickColorForSubject(subject),
    sortOrder: computeStudySortOrder(finalWk, session, startTime)
  };
}

/**
 * Smart parser for Vietnamese training & study schedules:
 * 1. Corporate TSV table rows (Excel / Google Sheets: S16991 \t NGUYỄN VĂN ĐẠI \t S749 \t Đào tạo... \t 2026/12/16 \t 100% tham gia \t Sáng 9h - Online)
 * 2. Corporate vertical block paste (copied from table / Zalo)
 * 3. Line-by-line or weekday-grouped schedules
 */
export function parsePastedStudyScheduleDetailed(rawText: string): StudyParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) return { entries: [], employeeNames: [] };

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Try horizontal TSV rows (copied directly from Google Sheets / Excel)
  if (lines.some((l) => l.includes('\t'))) {
    const tsvItems: ParsedStudyItem[] = [];
    for (const rawLine of lines) {
      if (!rawLine.includes('\t')) continue;
      const cells = rawLine.split('\t').map((c) => c.trim()).filter(Boolean);
      if (cells.length < 2) continue;

      // Try corporate training row first
      const corp = parseCorporateCells(cells);
      if (corp) {
        tsvItems.push(corp);
        continue;
      }

      // Fallback: weekday-based TSV row
      const wkIdx = cells.findIndex((c) => Boolean(extractWeekdayKey(c)));
      if (wkIdx >= 0) {
        const wk = extractWeekdayKey(cells[wkIdx]);
        const dParsed = parseFlexibleStudyDate(cells[wkIdx]);
        const rest = cells.filter((_, idx) => idx !== wkIdx).join(' | ');
        const parsed = parseStudyDetails(rest, wk, dParsed?.dateStr || '');
        if (parsed) tsvItems.push(parsed);
      }
    }

    if (tsvItems.length > 0) {
      const names = Array.from(
        new Set(tsvItems.map((i) => i.employeeName).filter((n): n is string => Boolean(n)))
      );
      return { entries: tsvItems, employeeNames: names };
    }
  }

  // 2. Try corporate vertical blocks (exact format user pasted: S16991 / NGUYỄN VĂN ĐẠI / S749 / Đào tạo... / 2026/12/16 / 100% tham gia / Sáng 9h - Online)
  const corpVertical = parseCorporateVerticalBlocks(lines);
  if (corpVertical.length > 0) {
    const names = Array.from(
      new Set(corpVertical.map((i) => i.employeeName).filter((n): n is string => Boolean(n)))
    );
    return { entries: corpVertical, employeeNames: names };
  }

  // 3. Fallback: line-by-line or weekday-grouped format
  const items: ParsedStudyItem[] = [];
  let activeWeekday = '';
  let activeDate = '';

  for (const rawLine of lines) {
    const cleanedLine = rawLine.replace(/^[\s•*\-–—►▶▸📚📅✅📌]+/, '').trim();
    if (!cleanedLine) continue;

    // Pure weekday or date header line
    const pureDayMatch = cleanedLine.match(
      /^((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)(?:\s*[\(\[,]?\s*(\d{1,4}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)\s*[\)\]]?)?[:\-–—]?$/i
    );
    if (pureDayMatch) {
      activeWeekday = extractWeekdayKey(pureDayMatch[1]);
      const dParsed = pureDayMatch[2] ? parseFlexibleStudyDate(pureDayMatch[2]) : null;
      activeDate = dParsed ? dParsed.dateStr : '';
      continue;
    }

    // Inline starting with weekday
    const inlineMatch = cleanedLine.match(
      /^((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)(?:\s*[\(\[,]?\s*(\d{1,4}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)\s*[\)\]]?)?(?:\s*[:\-–—|]\s*|\s+)(.+)$/i
    );
    if (inlineMatch) {
      const wk = extractWeekdayKey(inlineMatch[1]);
      const dParsed = inlineMatch[2] ? parseFlexibleStudyDate(inlineMatch[2]) : null;
      const parsed = parseStudyDetails(inlineMatch[3], wk, dParsed?.dateStr || '');
      if (parsed) {
        items.push(parsed);
        continue;
      }
    }

    // Inline starting with a date (e.g. "2026/12/16: Đào tạo AIO - Sáng 9h - Online")
    const dateStartParsed = parseFlexibleStudyDate(cleanedLine);
    if (dateStartParsed) {
      const rest = cleanedLine
        .replace(/\b20\d{2}\s*[/-]\s*\d{1,2}\s*[/-]\s*\d{1,2}\b/, '')
        .replace(/\b\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*20\d{2})?\b/, '')
        .replace(/^[\s:\-–—|]+/, '')
        .trim();
      if (rest) {
        const parsed = parseStudyDetails(rest, dateStartParsed.weekdayKey, dateStartParsed.dateStr);
        if (parsed) {
          items.push(parsed);
          continue;
        }
      }
    }

    if (activeWeekday) {
      const parsed = parseStudyDetails(cleanedLine, activeWeekday, activeDate);
      if (parsed) items.push(parsed);
    }
  }

  return { entries: items, employeeNames: [] };
}

export function parsePastedStudySchedule(rawText: string): ParsedStudyItem[] {
  return parsePastedStudyScheduleDetailed(rawText).entries;
}

export function formatStudyScheduleForCopy(entries: StudyEntry[]): string {
  const sorted = sortStudyEntries(entries);
  if (sorted.length === 0) return 'Lịch học: Chưa có buổi nào.';

  const lines: string[] = ['Lịch học / Đào tạo:'];
  for (const item of sorted) {
    const dayTitle = WEEKDAY_DISPLAY[item.weekdayKey] || item.weekdayKey;
    const datePart = item.dateStr ? `${dayTitle} (${item.dateStr})` : dayTitle;
    const timePart = formatStudyTimeRange(item)
      ? `${STUDY_SESSION_SHORT[item.session]} ${formatStudyTimeRange(item)}`
      : STUDY_SESSION_LABELS[item.session];
    const parts = [
      item.mode === 'exam' ? `[KIỂM TRA] ${item.subject}` : item.subject,
      timePart,
      item.room || (item.mode === 'online' ? 'Online' : ''),
      item.periods || ''
    ].filter(Boolean);
    lines.push(`- ${datePart}: ${parts.join(' · ')}`);
  }

  return lines.join('\n').trim();
}
