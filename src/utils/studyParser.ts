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

export const STUDY_SESSION_ORDER: Record<StudySession, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2
};

export const STUDY_MODE_LABELS: Record<StudyMode, string> = {
  offline: 'Trực tiếp',
  online: 'Online',
  exam: 'Lịch thi'
};

export interface PeriodPreset {
  id: string;
  label: string;
  periods: string;
  startTime: string;
  endTime: string;
  session: StudySession;
}

export const PERIOD_PRESETS: PeriodPreset[] = [
  {
    id: 'p1_3',
    label: 'Tiết 1–3',
    periods: 'Tiết 1 - 3',
    startTime: '07:00',
    endTime: '09:30',
    session: 'morning'
  },
  {
    id: 'p4_6',
    label: 'Tiết 4–6',
    periods: 'Tiết 4 - 6',
    startTime: '09:40',
    endTime: '12:10',
    session: 'morning'
  },
  {
    id: 'p7_9',
    label: 'Tiết 7–9',
    periods: 'Tiết 7 - 9',
    startTime: '12:30',
    endTime: '15:00',
    session: 'afternoon'
  },
  {
    id: 'p10_12',
    label: 'Tiết 10–12',
    periods: 'Tiết 10 - 12',
    startTime: '15:10',
    endTime: '17:40',
    session: 'afternoon'
  },
  {
    id: 'evening',
    label: 'Ca tối',
    periods: 'Tiết 13 - 15',
    startTime: '18:00',
    endTime: '20:30',
    session: 'evening'
  }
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
  periods: string;
  room: string;
  instructor: string;
  mode: StudyMode;
  dateStr: string;
  note: string;
  color: StudyColor;
  sortOrder: number;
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
  const m = timeStr.trim().match(/^(\d{1,2})(?::|h|g)?(\d{2})?$/i);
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

export function inferSessionFromTime(startTime?: string, periods?: string): StudySession {
  const mins = toMinutes(startTime);
  if (mins !== null) {
    if (mins < 12 * 60) return 'morning';
    if (mins < 17 * 60 + 30) return 'afternoon';
    return 'evening';
  }
  if (periods) {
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
    const dayA = a.weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[a.weekdayKey] : 9;
    const dayB = b.weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[b.weekdayKey] : 9;
    if (dayA !== dayB) return dayA - dayB;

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
  const todayDateStr = `${todayDd}/${todayMm}`;
  const todayWeekday = getWeekdayKeyFromDate(now);

  if (entry.dateStr && entry.dateStr.trim()) {
    const normalized = normalizeDateStr(entry.dateStr);
    if (normalized) return normalized === todayDateStr;
  }

  return (entry.weekdayKey || '').toUpperCase() === todayWeekday;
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
    return { start, end: start + 150 };
  }
  if (entry.session === 'morning') return { start: 7 * 60, end: 11 * 60 + 30 };
  if (entry.session === 'afternoon') return { start: 13 * 60, end: 17 * 60 + 30 };
  return { start: 18 * 60, end: 21 * 60 };
}

function getShiftWindowMinutes(shift: ScheduleEntry): { start: number; end: number } | null {
  if (shift.shiftType === 'off') return null;
  const parsed = parseRangeMinutes(shift.timeRange);
  if (parsed) return parsed;
  if (shift.shiftType === 'morning') return { start: 8 * 60, end: 15 * 60 };
  if (shift.shiftType === 'afternoon') return { start: 14 * 60, end: 22 * 60 };
  if (shift.shiftType === 'full') return { start: 8 * 60, end: 22 * 60 };
  return null;
}

/**
 * Checks if a study entry overlaps with any non-OFF work schedule on the same weekday or date.
 */
export function findConflictingWorkShift(
  studyEntry: StudyEntry,
  workSchedules: ScheduleEntry[]
): ScheduleEntry | null {
  if (!workSchedules || workSchedules.length === 0) return null;

  const studyNormDate = studyEntry.dateStr ? normalizeDateStr(studyEntry.dateStr) : '';
  const studyWin = getStudyWindowMinutes(studyEntry);

  for (const shift of workSchedules) {
    if (shift.shiftType === 'off') continue;

    const shiftNormDate = shift.dateStr ? normalizeDateStr(shift.dateStr) : '';
    const sameDate = Boolean(studyNormDate && shiftNormDate && studyNormDate === shiftNormDate);
    const shiftWk = shift.weekdayKey || extractWeekdayKey(shift.dayLabel || '');
    const sameWeekday = Boolean(
      !studyNormDate && shiftWk && shiftWk.toUpperCase() === studyEntry.weekdayKey.toUpperCase()
    );

    if (!sameDate && !sameWeekday) continue;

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

function parseStudyDetails(
  rawBody: string,
  weekdayKey: string,
  explicitDateStr = ''
): ParsedStudyItem | null {
  let text = rawBody.replace(/\s+/g, ' ').trim();
  if (!text) return null;

  let dateStr = explicitDateStr;
  if (!dateStr) {
    const dm = text.match(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);
    if (dm) {
      dateStr = normalizeDateStr(dm[1]);
      text = text.replace(dm[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // Extract time range (e.g. 07:30 - 10:00 or 7h30-10h)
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
  }

  // Extract periods (e.g. Tiết 1-3, T1-3, Ca 1)
  let periods = '';
  const periodMatch = text.match(/(?:tiết|tiet)\s*(\d{1,2})\s*(?:[-–—~]|đến|den)?\s*(\d{1,2})?/i);
  if (periodMatch) {
    periods = periodMatch[2]
      ? `Tiết ${periodMatch[1]} - ${periodMatch[2]}`
      : `Tiết ${periodMatch[1]}`;
    text = text.replace(periodMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  // Extract room (e.g. Phòng A201, P.B304, P A2-301, Lab 3)
  let room = '';
  const roomMatch = text.match(
    /(?:phòng|phong|p\.?|lab|hội\s*trường|giảng\s*đường)\s*[:.]?\s*([A-Za-z0-9.\-_\/]{2,24})/i
  );
  if (roomMatch) {
    room = roomMatch[0].replace(/^p\.\s*/i, 'P.').trim().slice(0, 80);
    text = text.replace(roomMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  // Extract instructor (GV: ..., Thầy ..., Cô ...)
  let instructor = '';
  const gvMatch = text.match(/(?:gv|giảng\s*viên|giang\s*vien|thầy|thay|cô|co)\s*[:.]?\s*([^|,;\n()]+)/i);
  if (gvMatch) {
    instructor = gvMatch[1].trim().slice(0, 80);
    text = text.replace(gvMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  const plainAll = stripAccents(rawBody).toLowerCase();
  let mode: StudyMode = 'offline';
  if (/\b(thi|kiem tra|cuoi ky|giua ky|exam|test)\b/.test(plainAll)) {
    mode = 'exam';
  } else if (/\b(online|zoom|meet|teams|ms teams|e-learning|truc tuyen)\b/.test(plainAll)) {
    mode = 'online';
    if (!room) {
      if (plainAll.includes('meet')) room = 'Google Meet';
      else if (plainAll.includes('zoom')) room = 'Zoom';
      else if (plainAll.includes('teams')) room = 'MS Teams';
      else room = 'Online';
    }
  }

  // Clean remaining text as subject
  const subject = text
    .replace(/\(\s*\)/g, '')
    .replace(/^[\s\-–—:|•*,]+|[\s\-–—:|•*,]+$/g, '')
    .replace(/\s*[|]\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  if (!subject) return null;

  let session = inferSessionFromTime(startTime, periods);
  if (!startTime && !periods) {
    if (/\b(chieu)\b/.test(plainAll)) session = 'afternoon';
    else if (/\b(toi)\b/.test(plainAll)) session = 'evening';
  }

  return {
    subject,
    weekdayKey,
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
    sortOrder: computeStudySortOrder(weekdayKey, session, startTime)
  };
}

/**
 * Smart parser for Vietnamese class schedules pasted from university portals, Excel/TSV, or Zalo.
 */
export function parsePastedStudySchedule(rawText: string): ParsedStudyItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ParsedStudyItem[] = [];
  let activeWeekday = '';
  let activeDate = '';

  for (const rawLine of lines) {
    const cleanedLine = rawLine.replace(/^[\s•*\-–—►▶▸📚📅✅📌]+/, '').trim();
    if (!cleanedLine) continue;

    // 1. Tab-separated row (Excel / University portal)
    if (cleanedLine.includes('\t')) {
      const cells = cleanedLine.split('\t').map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 2) {
        // Find weekday cell
        const wkIdx = cells.findIndex((c) => Boolean(extractWeekdayKey(c)));
        if (wkIdx >= 0) {
          const wk = extractWeekdayKey(cells[wkIdx]);
          const dateInWk = normalizeDateStr(cells[wkIdx]);
          const rest = cells.filter((_, idx) => idx !== wkIdx).join(' | ');
          const parsed = parseStudyDetails(rest, wk, dateInWk);
          if (parsed) {
            items.push(parsed);
            continue;
          }
        }
      }
    }

    // 2. Pure weekday header line (e.g. "Thứ 2", "Thứ 4 (16/12)")
    const pureDayMatch = cleanedLine.match(
      /^((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)(?:\s*[\(\[,]?\s*(\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)\s*[\)\]]?)?[:\-–—]?$/i
    );
    if (pureDayMatch) {
      activeWeekday = extractWeekdayKey(pureDayMatch[1]);
      activeDate = pureDayMatch[2] ? normalizeDateStr(pureDayMatch[2]) : '';
      continue;
    }

    // 3. Inline line starting with weekday: "T2: Lập trình Web | 07:30 - 10:00 | P.A201"
    const inlineMatch = cleanedLine.match(
      /^((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)(?:\s*[\(\[,]?\s*(\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)\s*[\)\]]?)?(?:\s*[:\-–—|]\s*|\s+)(.+)$/i
    );
    if (inlineMatch) {
      const wk = extractWeekdayKey(inlineMatch[1]);
      const dStr = inlineMatch[2] ? normalizeDateStr(inlineMatch[2]) : '';
      const parsed = parseStudyDetails(inlineMatch[3], wk, dStr);
      if (parsed) {
        items.push(parsed);
        continue;
      }
    }

    // 4. Child line under an active weekday header
    if (activeWeekday) {
      const parsed = parseStudyDetails(cleanedLine, activeWeekday, activeDate);
      if (parsed) {
        items.push(parsed);
      }
    }
  }

  return items;
}

export function formatStudyScheduleForCopy(entries: StudyEntry[]): string {
  const sorted = sortStudyEntries(entries);
  if (sorted.length === 0) return 'Thời khóa biểu: Chưa có môn học nào.';

  const lines: string[] = ['Thời khóa biểu tuần:'];
  let currentDay = '';

  for (const item of sorted) {
    const dayTitle = WEEKDAY_DISPLAY[item.weekdayKey] || item.weekdayKey;
    if (dayTitle !== currentDay) {
      currentDay = dayTitle;
      lines.push(`\n${dayTitle}:`);
    }
    const timePart = formatStudyTimeRange(item);
    const parts = [
      item.mode === 'exam' ? `[THI] ${item.subject}` : item.subject,
      timePart || item.periods || STUDY_SESSION_LABELS[item.session],
      item.room ? `Phòng ${item.room.replace(/^Phòng\s*/i, '')}` : '',
      item.mode === 'online' ? '(Online)' : '',
      item.dateStr ? `Ngày ${item.dateStr}` : ''
    ].filter(Boolean);
    lines.push(`- ${parts.join(' · ')}`);
  }

  return lines.join('\n').trim();
}
