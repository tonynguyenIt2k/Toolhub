import { PersonalEvent, ScheduleEntry, StudyEntry, TaskItem } from '../types';
import { getTodayDateKey } from './reportHelpers';
import { isStudyEntryToday, STUDY_MODE_LABELS } from './studyParser';
import { EVENT_CATEGORY_MAP, getEffectiveEventDate } from './eventHelpers';
import { isScheduleEntryToday } from './scheduleParser';

export const TASK_REMINDER_LEAD_MINUTES = 2;
export const SCHEDULE_REMINDER_GRACE_MINUTES = 15;
export const TASK_IN_PROGRESS_STORAGE_KEY = 'toolhub_tasks_in_progress_v1';
const TASK_DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalizes a date string ("YYYY-MM-DD", "DD/MM/YYYY", or "DD/MM") into a local "YYYY-MM-DD" key.
 * Returns empty string if invalid/empty.
 */
export function normalizeTaskDueDate(raw?: string, now: Date = new Date()): string {
  if (!raw || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (TASK_DATE_KEY_REGEX.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const probe = new Date(y, m - 1, d);
    if (
      !Number.isNaN(probe.getTime()) &&
      probe.getFullYear() === y &&
      probe.getMonth() === m - 1 &&
      probe.getDate() === d
    ) {
      return trimmed;
    }
    return '';
  }

  const slashMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    let year = slashMatch[3] ? Number(slashMatch[3]) : now.getFullYear();
    if (year < 100) year += 2000;
    const probe = new Date(year, month - 1, day);
    if (
      !Number.isNaN(probe.getTime()) &&
      probe.getFullYear() === year &&
      probe.getMonth() === month - 1 &&
      probe.getDate() === day
    ) {
      return getTodayDateKey(probe);
    }
  }

  return '';
}

/**
 * Returns the effective calendar date key (YYYY-MM-DD) a task belongs to.
 * Legacy tasks without dueDate fall back to their createdAt local calendar date.
 */
export function getEffectiveTaskDateKey(
  task: Pick<TaskItem, 'dueDate' | 'createdAt'>,
  fallbackDateKey: string = getTodayDateKey()
): string {
  if (task.dueDate && TASK_DATE_KEY_REGEX.test(task.dueDate.trim())) {
    return task.dueDate.trim();
  }
  if (task.createdAt) {
    const parsed = new Date(task.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return getTodayDateKey(parsed);
    }
  }
  return fallbackDateKey;
}

export function isTaskScheduledForToday(
  task: Pick<TaskItem, 'dueDate' | 'createdAt'>,
  todayKey: string = getTodayDateKey()
): boolean {
  return getEffectiveTaskDateKey(task, todayKey) === todayKey;
}

export function isTaskExpired(
  task: Pick<TaskItem, 'dueDate' | 'createdAt'>,
  todayKey: string = getTodayDateKey()
): boolean {
  return getEffectiveTaskDateKey(task, todayKey) < todayKey;
}

export function isTaskFuture(
  task: Pick<TaskItem, 'dueDate' | 'createdAt'>,
  todayKey: string = getTodayDateKey()
): boolean {
  return getEffectiveTaskDateKey(task, todayKey) > todayKey;
}

export function formatTaskDateLabel(
  dateKey: string,
  todayKey: string = getTodayDateKey()
): string {
  if (!dateKey || !TASK_DATE_KEY_REGEX.test(dateKey)) return 'Hôm nay';
  if (dateKey === todayKey) return 'Hôm nay';

  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [y, m, d] = dateKey.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.round((targetUtc - todayUtc) / 86400000);

  if (diffDays === 1) return 'Ngày mai';
  if (diffDays === 2) return 'Ngày kia';

  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return y !== ty ? `${dd}/${mm}/${y}` : `${dd}/${mm}`;
}

export type UpcomingReminderKind = 'task' | 'study' | 'event' | 'work_shift';

export interface ParsedTaskTime {
  hours: number;
  minutes: number;
  totalMinutes: number;
  displayTime: string;
}

export interface ActiveTaskReminder {
  kind: UpcomingReminderKind;
  id: string;
  title: string;
  timeLabel: string;
  subtitle?: string;
  note?: string;
  badgeLabel?: string;
  task?: TaskItem;
  study?: StudyEntry;
  event?: PersonalEvent;
  workShift?: ScheduleEntry;
  parsedTime: ParsedTaskTime;
  /** Positive = minutes until due, 0 = due now, negative = overdue minutes */
  diffMinutes: number;
  /** Exact seconds until due (can be negative when overdue) */
  diffSeconds: number;
  /** Unique acknowledgment key scoped to date + item + start time */
  ackKey: string;
}

function makeParsedTime(hours: number, minutes: number): ParsedTaskTime {
  return {
    hours,
    minutes,
    totalMinutes: hours * 60 + minutes,
    displayTime: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  };
}

/**
 * Parses common Vietnamese time inputs from task.dueTime / study.startTime / shift.timeRange, e.g.:
 * "15h", "15h30", "14:30", "8h-15h", "09g15", "Ca 12h", "8h5"
 * Extracts the start clock time (first valid HH:MM / HHhMM match).
 */
export function parseTaskDueTime(dueTime?: string): ParsedTaskTime | null {
  if (!dueTime || !dueTime.trim()) return null;
  const raw = dueTime.trim();

  // Match HH:MM, HHhMM, HHgMM, HHh, HHg (avoid matching bare dates like 14/12)
  const regex = /(?:^|[^\d/:])(\d{1,2})\s*([:hHgG])\s*(\d{1,2})?(?=$|[^\d:])/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    const hours = Number(match[1]);
    const sep = match[2];
    const minStr = match[3];

    // If separator is ':' then minutes MUST be present (e.g., "14:30")
    if (sep === ':' && !minStr) continue;

    const minutes = minStr ? Number(minStr) : 0;
    if (Number.isNaN(hours) || Number.isNaN(minutes)) continue;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) continue;

    return makeParsedTime(hours, minutes);
  }

  return null;
}

export function getStudyStartTime(entry: StudyEntry): ParsedTaskTime {
  const parsed = parseTaskDueTime(entry.startTime);
  if (parsed) return parsed;
  if (entry.session === 'afternoon') return makeParsedTime(13, 30);
  if (entry.session === 'evening') return makeParsedTime(18, 0);
  return makeParsedTime(8, 0);
}

export function getPersonalEventStartTime(event: PersonalEvent): ParsedTaskTime {
  if (!event.allDay) {
    const parsed = parseTaskDueTime(event.startTime);
    if (parsed) return parsed;
  }
  // All-day events (birthdays, trips, weddings without clock) remind at 08:00 (2 min before = 07:58)
  return makeParsedTime(8, 0);
}

export function getWorkShiftStartTime(shift: ScheduleEntry): ParsedTaskTime | null {
  if (shift.shiftType === 'off' || shift.isCoveredByOther) return null;
  const parsed = parseTaskDueTime(shift.timeRange);
  if (parsed) return parsed;
  if (shift.shiftType === 'afternoon') return makeParsedTime(14, 0);
  return makeParsedTime(8, 0);
}

/**
 * Generates a daily acknowledgment key for a task + its current dueTime.
 * If the user edits the task's dueTime, the key changes and re-arms the 2-min alert.
 */
export function buildTaskAckKey(task: TaskItem, dateKey: string = getTodayDateKey()): string {
  const normalizedTime = (task.dueTime || '').trim().toLowerCase();
  return `${dateKey}__${task.id}__${normalizedTime}`;
}

export function buildStudyAckKey(entry: StudyEntry, dateKey: string = getTodayDateKey()): string {
  const start = getStudyStartTime(entry).displayTime;
  return `study__${dateKey}__${entry.id}__${start}`;
}

export function buildEventAckKey(event: PersonalEvent, dateKey: string = getTodayDateKey()): string {
  const start = getPersonalEventStartTime(event).displayTime;
  return `event__${dateKey}__${event.id}__${start}`;
}

export function buildWorkShiftAckKey(shift: ScheduleEntry, dateKey: string = getTodayDateKey()): string {
  const start = getWorkShiftStartTime(shift)?.displayTime || '08:00';
  return `work_shift__${dateKey}__${shift.id}__${start}`;
}

export function loadTodayInProgressTaskKeys(dateKey: string = getTodayDateKey()): string[] {
  try {
    const saved = localStorage.getItem(TASK_IN_PROGRESS_STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (parsed?.dateKey === dateKey && Array.isArray(parsed?.keys)) {
      return parsed.keys.filter((k: unknown): k is string => typeof k === 'string');
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveTodayInProgressTaskKeys(keys: string[], dateKey: string = getTodayDateKey()): void {
  try {
    localStorage.setItem(
      TASK_IN_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        dateKey,
        keys
      })
    );
  } catch {
    // ignore storage errors
  }
}

function calcDiffMinutes(diffSeconds: number): number {
  return diffSeconds > 0
    ? Math.ceil(diffSeconds / 60)
    : -Math.floor(Math.abs(diffSeconds) / 60);
}

/**
 * Returns all pending tasks that are within TASK_REMINDER_LEAD_MINUTES (2 min) of their dueTime
 * or already past dueTime today, and have NOT yet been confirmed as "Đang làm" (in progress).
 */
export function findDueTaskReminders(
  tasks: TaskItem[],
  inProgressKeys: string[],
  now: Date = new Date()
): ActiveTaskReminder[] {
  return findAllDueUpcomingReminders({
    tasks,
    studyEntries: [],
    personalEvents: [],
    schedules: [],
    acknowledgedKeys: inProgressKeys,
    now
  });
}

/**
 * Unified 2-minute advance reminder finder covering ALL 4 categories:
 * 1. Tasks (Việc cần làm) — triggers 2 min before dueTime, persists until confirmed
 * 2. Study Schedules (Lịch học) — triggers 2 min before startTime, active until +15 min or confirmed
 * 3. Personal Events (Sự kiện) — triggers 2 min before startTime (08:00 for all-day), active until +15 min or confirmed
 * 4. Work Shifts (Lịch làm việc) — triggers 2 min before shift start (skips OFF), active until +15 min or confirmed
 */
export function findAllDueUpcomingReminders(params: {
  tasks: TaskItem[];
  studyEntries: StudyEntry[];
  personalEvents: PersonalEvent[];
  schedules: ScheduleEntry[];
  acknowledgedKeys: string[];
  now?: Date;
}): ActiveTaskReminder[] {
  const now = params.now || new Date();
  const dateKey = getTodayDateKey(now);
  const ackSet = new Set(params.acknowledgedKeys);
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const leadSeconds = TASK_REMINDER_LEAD_MINUTES * 60;
  const graceSeconds = SCHEDULE_REMINDER_GRACE_MINUTES * 60;

  const dueList: ActiveTaskReminder[] = [];

  // 1. Tasks (only tasks scheduled for today)
  for (const task of params.tasks) {
    if (task.completed) continue;
    if (!isTaskScheduledForToday(task, dateKey)) continue;
    const parsedTime = parseTaskDueTime(task.dueTime);
    if (!parsedTime) continue;

    const ackKey = buildTaskAckKey(task, dateKey);
    if (ackSet.has(ackKey)) continue;

    const diffSeconds = parsedTime.totalMinutes * 60 - nowSeconds;
    if (diffSeconds <= leadSeconds) {
      dueList.push({
        kind: 'task',
        id: task.id,
        title: task.title,
        timeLabel: task.dueTime || parsedTime.displayTime,
        note: task.note,
        badgeLabel: task.priority === 'high' ? 'Ưu tiên gấp' : undefined,
        task,
        parsedTime,
        diffMinutes: calcDiffMinutes(diffSeconds),
        diffSeconds,
        ackKey
      });
    }
  }

  // 2. Study schedules (Lịch học hôm nay)
  for (const entry of params.studyEntries) {
    if (!isStudyEntryToday(entry, now)) continue;
    const parsedTime = getStudyStartTime(entry);
    const ackKey = buildStudyAckKey(entry, dateKey);
    if (ackSet.has(ackKey)) continue;

    const diffSeconds = parsedTime.totalMinutes * 60 - nowSeconds;
    if (diffSeconds <= leadSeconds && diffSeconds >= -graceSeconds) {
      const timeRange =
        entry.startTime && entry.endTime
          ? `${entry.startTime} – ${entry.endTime}`
          : entry.startTime || parsedTime.displayTime;
      dueList.push({
        kind: 'study',
        id: entry.id,
        title: entry.subject,
        timeLabel: timeRange,
        subtitle: entry.room || (entry.mode === 'online' ? 'Online' : undefined),
        note: entry.note || entry.instructor || undefined,
        badgeLabel: STUDY_MODE_LABELS[entry.mode],
        study: entry,
        parsedTime,
        diffMinutes: calcDiffMinutes(diffSeconds),
        diffSeconds,
        ackKey
      });
    }
  }

  // 3. Personal events (Sự kiện hôm nay)
  for (const ev of params.personalEvents) {
    const eff = getEffectiveEventDate(ev, now);
    if (!eff || eff.diffDays !== 0) continue;
    const parsedTime = getPersonalEventStartTime(ev);
    const ackKey = buildEventAckKey(ev, dateKey);
    if (ackSet.has(ackKey)) continue;

    const diffSeconds = parsedTime.totalMinutes * 60 - nowSeconds;
    if (diffSeconds <= leadSeconds && diffSeconds >= -graceSeconds) {
      const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
      const timeLabel = ev.allDay
        ? 'Cả ngày (08:00)'
        : ev.startTime && ev.endTime
        ? `${ev.startTime} – ${ev.endTime}`
        : ev.startTime || parsedTime.displayTime;
      dueList.push({
        kind: 'event',
        id: ev.id,
        title: ev.title,
        timeLabel,
        subtitle: ev.location || undefined,
        note: ev.note || undefined,
        badgeLabel: cat.shortLabel,
        event: ev,
        parsedTime,
        diffMinutes: calcDiffMinutes(diffSeconds),
        diffSeconds,
        ackKey
      });
    }
  }

  // 4. Work shifts (Lịch làm việc hôm nay, bỏ qua ngày OFF và ca người khác làm hộ)
  for (const shift of params.schedules) {
    if (shift.shiftType === 'off' || shift.isCoveredByOther) continue;
    if (!isScheduleEntryToday(shift, now)) continue;
    const parsedTime = getWorkShiftStartTime(shift);
    if (!parsedTime) continue;

    const ackKey = buildWorkShiftAckKey(shift, dateKey);
    if (ackSet.has(ackKey)) continue;

    const diffSeconds = parsedTime.totalMinutes * 60 - nowSeconds;
    if (diffSeconds <= leadSeconds && diffSeconds >= -graceSeconds) {
      dueList.push({
        kind: 'work_shift',
        id: shift.id,
        title: shift.shiftName,
        timeLabel: shift.timeRange || parsedTime.displayTime,
        subtitle: shift.dayLabel || undefined,
        note: shift.note || undefined,
        badgeLabel: 'Ca làm việc',
        workShift: shift,
        parsedTime,
        diffMinutes: calcDiffMinutes(diffSeconds),
        diffSeconds,
        ackKey
      });
    }
  }

  return dueList.sort((a, b) => a.parsedTime.totalMinutes - b.parsedTime.totalMinutes);
}

export function getUpcomingReminderCopy(reminder: ActiveTaskReminder): {
  heading: string;
  spokenText: string;
  body: string;
  icon: string;
} {
  const countdown = formatTaskCountdownLabel(reminder);
  const timeSuffix = reminder.timeLabel || reminder.parsedTime.displayTime;

  if (reminder.kind === 'study') {
    const placePart = reminder.subtitle ? ` · ${reminder.subtitle}` : '';
    const heading =
      reminder.diffSeconds > 0 ? 'Sắp đến giờ học kìa!' : 'Đến giờ vào học rồi!';
    return {
      heading,
      spokenText:
        reminder.diffSeconds > 0
          ? `Sắp đến giờ học kìa! Còn ${Math.max(1, Math.ceil(reminder.diffSeconds / 60))} phút nữa tới buổi ${reminder.title}`
          : `Đến giờ vào học rồi! ${reminder.title}`,
      body: `${reminder.title} (${countdown.label} • ${timeSuffix}${placePart}). Mở ToolHub để xem chi tiết lịch học.`,
      icon: 'school'
    };
  }

  if (reminder.kind === 'event') {
    const locPart = reminder.subtitle ? ` · ${reminder.subtitle}` : '';
    const heading =
      reminder.diffSeconds > 0 ? 'Sắp đến sự kiện kìa!' : 'Đến giờ sự kiện rồi!';
    return {
      heading,
      spokenText:
        reminder.diffSeconds > 0
          ? `Sắp đến sự kiện kìa! Còn ${Math.max(1, Math.ceil(reminder.diffSeconds / 60))} phút nữa tới ${reminder.title}`
          : `Đến giờ sự kiện rồi! ${reminder.title}`,
      body: `${reminder.title} (${countdown.label} • ${timeSuffix}${locPart}). Mở ToolHub để xem sự kiện.`,
      icon: 'celebration'
    };
  }

  if (reminder.kind === 'work_shift') {
    const heading =
      reminder.diffSeconds > 0 ? 'Sắp đến giờ làm việc kìa!' : 'Đến giờ vào ca làm việc rồi!';
    return {
      heading,
      spokenText:
        reminder.diffSeconds > 0
          ? `Sắp đến giờ vào ca làm việc kìa! Còn ${Math.max(1, Math.ceil(reminder.diffSeconds / 60))} phút nữa tới ${reminder.title}`
          : `Đến giờ vào ca làm việc rồi! ${reminder.title}`,
      body: `${reminder.title} (${countdown.label} • ${timeSuffix}). Chuẩn bị vào ca làm việc nhé!`,
      icon: 'work_history'
    };
  }

  return {
    heading: 'Có việc cần hoàn thành kìa!',
    spokenText: `Có việc cần hoàn thành kìa! ${reminder.title}`,
    body: `${reminder.title} (${countdown.label} • ${timeSuffix}). Mở ToolHub xác nhận "Đang làm" nhé!`,
    icon: 'alarm_on'
  };
}

/**
 * Formats a concise Vietnamese status label for an active reminder.
 */
export function formatTaskCountdownLabel(reminder: ActiveTaskReminder): {
  label: string;
  tone: 'soon' | 'now' | 'overdue';
} {
  if (reminder.diffSeconds > 60) {
    return {
      label: `Còn ${Math.ceil(reminder.diffSeconds / 60)} phút`,
      tone: 'soon'
    };
  }
  if (reminder.diffSeconds > 0) {
    return {
      label: `Còn ${reminder.diffSeconds} giây`,
      tone: 'soon'
    };
  }
  if (reminder.diffSeconds >= -59) {
    return {
      label:
        reminder.kind === 'study'
          ? 'Đến giờ vào học'
          : reminder.kind === 'event'
          ? 'Đến giờ sự kiện'
          : reminder.kind === 'work_shift'
          ? 'Đến giờ vào ca'
          : 'Đến giờ thực hiện',
      tone: 'now'
    };
  }
  const lateMins = Math.floor(Math.abs(reminder.diffSeconds) / 60);
  if (lateMins < 60) {
    return {
      label: `Quá giờ ${lateMins} phút`,
      tone: 'overdue'
    };
  }
  const lateHours = Math.floor(lateMins / 60);
  const remMins = lateMins % 60;
  return {
    label: remMins > 0 ? `Quá giờ ${lateHours}g${remMins}p` : `Quá giờ ${lateHours} giờ`,
    tone: 'overdue'
  };
}
