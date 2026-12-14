import { TaskItem } from '../types';
import { getTodayDateKey } from './reportHelpers';

export const TASK_REMINDER_LEAD_MINUTES = 2;
export const TASK_IN_PROGRESS_STORAGE_KEY = 'toolhub_tasks_in_progress_v1';

export interface ParsedTaskTime {
  hours: number;
  minutes: number;
  totalMinutes: number;
  displayTime: string;
}

export interface ActiveTaskReminder {
  task: TaskItem;
  parsedTime: ParsedTaskTime;
  /** Positive = minutes until due, 0 = due now, negative = overdue minutes */
  diffMinutes: number;
  /** Exact seconds until due (can be negative when overdue) */
  diffSeconds: number;
  /** Unique acknowledgment key scoped to today + task + dueTime */
  ackKey: string;
}

/**
 * Parses common Vietnamese time inputs from task.dueTime, e.g.:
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

    return {
      hours,
      minutes,
      totalMinutes: hours * 60 + minutes,
      displayTime: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    };
  }

  return null;
}

/**
 * Generates a daily acknowledgment key for a task + its current dueTime.
 * If the user edits the task's dueTime, the key changes and re-arms the 2-min alert.
 */
export function buildTaskAckKey(task: TaskItem, dateKey: string = getTodayDateKey()): string {
  const normalizedTime = (task.dueTime || '').trim().toLowerCase();
  return `${dateKey}__${task.id}__${normalizedTime}`;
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

/**
 * Returns all pending tasks that are within TASK_REMINDER_LEAD_MINUTES (2 min) of their dueTime
 * or already past dueTime today, and have NOT yet been confirmed as "Đang làm" (in progress).
 * Sorted from earliest/most overdue first.
 */
export function findDueTaskReminders(
  tasks: TaskItem[],
  inProgressKeys: string[],
  now: Date = new Date()
): ActiveTaskReminder[] {
  const dateKey = getTodayDateKey(now);
  const inProgressSet = new Set(inProgressKeys);
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const leadSeconds = TASK_REMINDER_LEAD_MINUTES * 60;

  const dueList: ActiveTaskReminder[] = [];

  for (const task of tasks) {
    if (task.completed) continue;
    const parsedTime = parseTaskDueTime(task.dueTime);
    if (!parsedTime) continue;

    const ackKey = buildTaskAckKey(task, dateKey);
    if (inProgressSet.has(ackKey)) continue;

    const targetSeconds = parsedTime.totalMinutes * 60;
    const diffSeconds = targetSeconds - nowSeconds;

    // Trigger starting exactly 2 minutes (120s) before dueTime and persist until confirmed
    if (diffSeconds <= leadSeconds) {
      const diffMinutes =
        diffSeconds > 0
          ? Math.ceil(diffSeconds / 60)
          : -Math.floor(Math.abs(diffSeconds) / 60);

      dueList.push({
        task,
        parsedTime,
        diffMinutes,
        diffSeconds,
        ackKey
      });
    }
  }

  return dueList.sort((a, b) => a.parsedTime.totalMinutes - b.parsedTime.totalMinutes);
}

/**
 * Formats a concise Vietnamese status label for a due task reminder.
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
      label: 'Đến giờ thực hiện',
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
