import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PersonalEvent, ScheduleEntry, StudyEntry, TaskItem } from '../types';
import {
  HourlySlot,
  ReportReminderConfig,
  ShiftType,
  getTodayDateKey
} from './reportHelpers';
import {
  TASK_REMINDER_LEAD_MINUTES,
  buildEventAckKey,
  buildStudyAckKey,
  buildTaskAckKey,
  buildWorkShiftAckKey,
  getEffectiveTaskDateKey,
  getPersonalEventStartTime,
  getStudyStartTime,
  getWorkShiftStartTime,
  parseTaskDueTime
} from './taskReminderHelpers';
import { isStudyEntryToday } from './studyParser';
import { getEffectiveEventDate } from './eventHelpers';
import { isScheduleEntryToday } from './scheduleParser';
import { sendNativeOSNotification } from './notificationSound';
import {
  ScheduledAndroidLockScreenAlarm,
  consumePendingAndroidNotificationKind,
  showAndroidLockScreenNotificationNow,
  speakVietnameseAlert,
  syncAndroidScheduledVoiceAlerts
} from './voiceAlert';

export type NotificationKind =
  | 'hourly'
  | 'shift'
  | 'task'
  | 'study'
  | 'event'
  | 'work_shift'
  | 'update';

const ANDROID_CHANNEL_ID = 'toolhub_reminders';
let channelReady = false;
let listenerRegistered = false;
let visibilityTapListenerRegistered = false;

export function isAndroidNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getAppRuntimeLabel(): string {
  if (isAndroidNativeApp()) return 'Android APK';
  if (isNativeCapacitorApp()) return 'Ứng dụng di động';
  if (typeof window !== 'undefined') {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) return 'PWA đã cài đặt';
  }
  return 'Trình duyệt Web';
}

function stableNumericId(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  // Keep in safe positive 32-bit int range (1000..40000000)
  return (Math.abs(hash) % 40000000) + 1000;
}

function parseClockToDate(timeStr: string, base: Date): Date | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
}

function isValidNotificationKind(raw: string): raw is NotificationKind {
  return (
    raw === 'hourly' ||
    raw === 'shift' ||
    raw === 'task' ||
    raw === 'study' ||
    raw === 'event' ||
    raw === 'work_shift' ||
    raw === 'update'
  );
}

/**
 * Initializes the high-priority Android notification channel and tap handlers
 * (both Capacitor LocalNotifications and native VoiceAlarmReceiver lock-screen notifications).
 */
export async function initNativeNotifications(
  onTapAction?: (kind: NotificationKind) => void
): Promise<void> {
  if (!isNativeCapacitorApp()) return;

  try {
    if (!channelReady && isAndroidNativeApp()) {
      await LocalNotifications.createChannel({
        id: ANDROID_CHANNEL_ID,
        name: 'Nhắc báo cáo & Việc cần làm',
        description: 'Thông báo báo cáo khung giờ, báo cáo giao ca, nhắc lịch học, sự kiện, lịch làm và việc cần làm',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#2563EB'
      });
      channelReady = true;
    }

    if (!listenerRegistered && onTapAction) {
      await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
        const kind = event.notification?.extra?.kind as NotificationKind | undefined;
        if (kind) {
          onTapAction(kind);
        }
      });
      listenerRegistered = true;
    }

    if (isAndroidNativeApp() && onTapAction) {
      const checkPendingNativeTap = async () => {
        const raw = await consumePendingAndroidNotificationKind();
        if (raw && isValidNotificationKind(raw)) {
          onTapAction(raw);
        }
      };
      void checkPendingNativeTap();

      if (!visibilityTapListenerRegistered && typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void checkPendingNativeTap();
          }
        });
        visibilityTapListenerRegistered = true;
      }
    }
  } catch {
    // Gracefully ignore when plugin is unavailable in web preview
  }
}

/**
 * Requests notification permission on Android APK (Android 13+ POST_NOTIFICATIONS)
 * or on Web/PWA browsers.
 */
export async function requestUnifiedNotificationPermission(): Promise<
  'granted' | 'denied' | 'unsupported'
> {
  if (isNativeCapacitorApp()) {
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') {
        await initNativeNotifications();
        return 'granted';
      }
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') {
        await initNativeNotifications();
        return 'granted';
      }
      return 'denied';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = await Notification.requestPermission();
    return perm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getUnifiedNotificationPermissionStatus(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (isNativeCapacitorApp()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

/**
 * Sends an immediate heads-up & lock-screen notification via native VoiceAlertPlugin on Android APK
 * (VISIBILITY_PUBLIC + IMPORTANCE_HIGH), Capacitor LocalNotifications fallback, or Web Notification API.
 */
export async function sendImmediateNotification(opts: {
  title: string;
  body: string;
  tag: string;
  kind: NotificationKind;
  spokenText?: string;
  speakAloud?: boolean;
  onClick?: () => void;
}): Promise<void> {
  if (opts.speakAloud !== false) {
    void speakVietnameseAlert(opts.spokenText || opts.title);
  }

  if (isNativeCapacitorApp()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await initNativeNotifications();

      const notifId = stableNumericId(`${opts.tag}_${Date.now()}`);
      if (isAndroidNativeApp()) {
        const shown = await showAndroidLockScreenNotificationNow({
          id: notifId,
          title: opts.title,
          body: opts.body,
          kind: opts.kind
        });
        if (shown) return;
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            title: opts.title,
            body: opts.body,
            channelId: ANDROID_CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
            extra: { kind: opts.kind, tag: opts.tag }
          }
        ]
      });
      return;
    } catch {
      // Fallback to web notification if native fails
    }
  }

  await sendNativeOSNotification(opts.title, opts.body, opts.tag, opts.onClick);
}

/**
 * Schedules upcoming Android lock-screen notifications AND spoken Vietnamese voice alarms
 * via AlarmManager.setAlarmClock (exempt from Doze & OEM lock-screen throttling):
 * 1. Hourly reports ("Bạn ơi báo cáo khung giờ {slot}h đi!")
 * 2. Shift handover reports ("Bạn ơi báo cáo giao ca đi!")
 * 3. Tasks (2 phút trước giờ hẹn + đúng giờ)
 * 4. Study schedules (2 phút trước giờ học + đúng giờ, hôm nay & ngày mai)
 * 5. Personal events (2 phút trước giờ sự kiện + đúng giờ, hôm nay & ngày mai)
 * 6. Work shifts (2 phút trước giờ vào ca + đúng giờ, hôm nay & ngày mai, bỏ qua OFF)
 */
export async function syncAndroidScheduledReminders(params: {
  reminderConfig: ReportReminderConfig;
  allowedSlots: readonly HourlySlot[];
  allowedShifts: readonly ShiftType[];
  handledReminderIds: string[];
  tasks: TaskItem[];
  inProgressTaskKeys: string[];
  studyEntries?: StudyEntry[];
  personalEvents?: PersonalEvent[];
  schedules?: ScheduleEntry[];
}): Promise<number> {
  if (!isNativeCapacitorApp()) return 0;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;
    await initNativeNotifications();

    // Always cancel legacy Capacitor scheduled notifications so Android never fires duplicate pings
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id }))
      });
    }

    const now = new Date();
    const nowMs = now.getTime();
    const todayKey = getTodayDateKey(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const daysToSchedule: Date[] = [now, tomorrow];

    const handledSet = new Set(params.handledReminderIds);
    const ackSet = new Set(params.inProgressTaskKeys);
    const soundEnabled = params.reminderConfig.soundEnabled;

    const alarmsToSchedule: ScheduledAndroidLockScreenAlarm[] = [];

    const pushAlarm = (alarm: {
      seed: string;
      title: string;
      body: string;
      spokenText: string;
      kind: NotificationKind;
      triggerAtMs: number;
    }) => {
      if (alarm.triggerAtMs <= nowMs + 5000) return;
      alarmsToSchedule.push({
        id: stableNumericId(alarm.seed),
        title: alarm.title,
        body: alarm.body,
        spokenText: soundEnabled ? alarm.spokenText : '',
        kind: alarm.kind,
        triggerAtMs: alarm.triggerAtMs
      });
    };

    // 1. Hourly report notifications (today)
    if (params.reminderConfig.hourlyEnabled) {
      for (const slot of params.allowedSlots) {
        const reminderId = `${todayKey}_hourly_${slot}`;
        if (handledSet.has(reminderId)) continue;
        const targetAt = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          slot,
          0,
          0,
          0
        );
        pushAlarm({
          seed: `sched_${reminderId}`,
          title: `Bạn ơi báo cáo khung giờ ${slot}h đi!`,
          body: `Đến giờ gửi số liệu HTKT & thu cũ khung ${slot}h rồi. Nhấn để mở ToolHub và sao chép ngay.`,
          spokenText: `Bạn ơi, báo cáo khung giờ ${slot} giờ đi!`,
          kind: 'hourly',
          triggerAtMs: targetAt.getTime()
        });
      }
    }

    // 2. Shift handover notifications (today)
    if (params.reminderConfig.shiftEnabled) {
      const shiftConfigs: Array<{ shift: ShiftType; timeStr: string; label: string }> = [
        { shift: 'morning', timeStr: params.reminderConfig.morningShiftTime, label: 'ca sáng' },
        { shift: 'afternoon', timeStr: params.reminderConfig.afternoonShiftTime, label: 'ca chiều' }
      ];
      for (const item of shiftConfigs) {
        if (!params.allowedShifts.includes(item.shift)) continue;
        const reminderId = `${todayKey}_shift_${item.shift}`;
        if (handledSet.has(reminderId)) continue;
        const targetAt = parseClockToDate(item.timeStr, now);
        if (targetAt) {
          pushAlarm({
            seed: `sched_${reminderId}`,
            title: `Bạn ơi báo cáo giao ca ${item.label} đi!`,
            body: `Đã tới giờ chốt báo cáo giao ca (${item.timeStr}). Mở ToolHub để kiểm tra và sao chép gửi ngay.`,
            spokenText: `Bạn ơi, báo cáo giao ca ${item.label} đi!`,
            kind: 'shift',
            triggerAtMs: targetAt.getTime()
          });
        }
      }
    }

    // 3. Task reminders (today & tomorrow: 2 minutes before dueTime + exact dueTime, strictly on scheduled date)
    for (const targetDay of daysToSchedule) {
      const dKey = getTodayDateKey(targetDay);
      for (const task of params.tasks) {
        if (task.completed) continue;
        if (getEffectiveTaskDateKey(task, todayKey) !== dKey) continue;
        const parsed = parseTaskDueTime(task.dueTime);
        if (!parsed) continue;
        const ackKey = buildTaskAckKey(task, dKey);
        if (dKey === todayKey && ackSet.has(ackKey)) continue;

        const dueAt = new Date(
          targetDay.getFullYear(),
          targetDay.getMonth(),
          targetDay.getDate(),
          parsed.hours,
          parsed.minutes,
          0,
          0
        );
        const leadAtMs = dueAt.getTime() - TASK_REMINDER_LEAD_MINUTES * 60 * 1000;

        pushAlarm({
          seed: `sched_task_lead_${ackKey}`,
          title: 'Có việc cần hoàn thành kìa!',
          body: `Còn 2 phút (${parsed.displayTime}): ${task.title}. Mở ToolHub xác nhận "Đang làm" để tắt nhắc.`,
          spokenText: `Có việc cần hoàn thành kìa! Còn 2 phút nữa tới hạn: ${task.title}`,
          kind: 'task',
          triggerAtMs: leadAtMs
        });

        pushAlarm({
          seed: `sched_task_due_${ackKey}`,
          title: 'Có việc cần hoàn thành kìa!',
          body: `Đến giờ (${parsed.displayTime}): ${task.title}. Mở ToolHub xác nhận "Đang làm" nhé!`,
          spokenText: `Có việc cần hoàn thành kìa! Đã đến giờ: ${task.title}`,
          kind: 'task',
          triggerAtMs: dueAt.getTime()
        });
      }
    }

    // 4. Study schedule reminders (today & tomorrow: 2 minutes before start + exact start)
    const studyEntries = params.studyEntries || [];
    for (const targetDay of daysToSchedule) {
      const dKey = getTodayDateKey(targetDay);
      for (const entry of studyEntries) {
        if (!isStudyEntryToday(entry, targetDay)) continue;
        const parsed = getStudyStartTime(entry);
        const ackKey = buildStudyAckKey(entry, dKey);
        if (dKey === todayKey && ackSet.has(ackKey)) continue;

        const startAt = new Date(
          targetDay.getFullYear(),
          targetDay.getMonth(),
          targetDay.getDate(),
          parsed.hours,
          parsed.minutes,
          0,
          0
        );
        const leadAtMs = startAt.getTime() - TASK_REMINDER_LEAD_MINUTES * 60 * 1000;
        const roomSuffix = entry.room
          ? ` · ${entry.room}`
          : entry.mode === 'online'
          ? ' · Online'
          : '';

        pushAlarm({
          seed: `sched_study_lead_${ackKey}`,
          title: 'Sắp đến giờ học kìa!',
          body: `Còn 2 phút (${parsed.displayTime}): ${entry.subject}${roomSuffix}`,
          spokenText: `Sắp đến giờ học kìa! Còn 2 phút nữa tới buổi ${entry.subject}`,
          kind: 'study',
          triggerAtMs: leadAtMs
        });

        pushAlarm({
          seed: `sched_study_start_${ackKey}`,
          title: 'Đến giờ vào học rồi!',
          body: `Bắt đầu lúc ${parsed.displayTime}: ${entry.subject}${roomSuffix}`,
          spokenText: `Đến giờ vào học rồi! ${entry.subject}`,
          kind: 'study',
          triggerAtMs: startAt.getTime()
        });
      }
    }

    // 5. Personal event reminders (today & tomorrow: 2 minutes before start + exact start)
    const personalEvents = params.personalEvents || [];
    for (const targetDay of daysToSchedule) {
      const dKey = getTodayDateKey(targetDay);
      for (const ev of personalEvents) {
        const eff = getEffectiveEventDate(ev, targetDay);
        if (!eff || eff.diffDays !== 0) continue;
        const parsed = getPersonalEventStartTime(ev);
        const ackKey = buildEventAckKey(ev, dKey);
        if (dKey === todayKey && ackSet.has(ackKey)) continue;

        const startAt = new Date(
          targetDay.getFullYear(),
          targetDay.getMonth(),
          targetDay.getDate(),
          parsed.hours,
          parsed.minutes,
          0,
          0
        );
        const leadAtMs = startAt.getTime() - TASK_REMINDER_LEAD_MINUTES * 60 * 1000;
        const locSuffix = ev.location ? ` · ${ev.location}` : '';

        pushAlarm({
          seed: `sched_event_lead_${ackKey}`,
          title: 'Sắp đến sự kiện kìa!',
          body: `Còn 2 phút (${ev.allDay ? '08:00 · Cả ngày' : parsed.displayTime}): ${ev.title}${locSuffix}`,
          spokenText: `Sắp đến sự kiện kìa! Còn 2 phút nữa tới ${ev.title}`,
          kind: 'event',
          triggerAtMs: leadAtMs
        });

        pushAlarm({
          seed: `sched_event_start_${ackKey}`,
          title: 'Đến giờ sự kiện rồi!',
          body: `Bắt đầu lúc ${ev.allDay ? '08:00 · Cả ngày' : parsed.displayTime}: ${ev.title}${locSuffix}`,
          spokenText: `Đến giờ sự kiện rồi! ${ev.title}`,
          kind: 'event',
          triggerAtMs: startAt.getTime()
        });
      }
    }

    // 6. Work shift reminders (today & tomorrow: 2 minutes before shift start + exact start, skips OFF)
    const workSchedules = params.schedules || [];
    for (const targetDay of daysToSchedule) {
      const dKey = getTodayDateKey(targetDay);
      for (const shift of workSchedules) {
        if (shift.shiftType === 'off' || shift.isCoveredByOther) continue;
        if (!isScheduleEntryToday(shift, targetDay)) continue;
        const parsed = getWorkShiftStartTime(shift);
        if (!parsed) continue;
        const ackKey = buildWorkShiftAckKey(shift, dKey);
        if (dKey === todayKey && ackSet.has(ackKey)) continue;

        const startAt = new Date(
          targetDay.getFullYear(),
          targetDay.getMonth(),
          targetDay.getDate(),
          parsed.hours,
          parsed.minutes,
          0,
          0
        );
        const leadAtMs = startAt.getTime() - TASK_REMINDER_LEAD_MINUTES * 60 * 1000;
        const rangeSuffix = shift.timeRange ? ` (${shift.timeRange})` : '';

        pushAlarm({
          seed: `sched_work_lead_${ackKey}`,
          title: 'Sắp đến giờ làm việc kìa!',
          body: `Còn 2 phút (${parsed.displayTime}): ${shift.shiftName}${rangeSuffix}`,
          spokenText: `Sắp đến giờ vào ca làm việc kìa! Còn 2 phút nữa tới ${shift.shiftName}`,
          kind: 'work_shift',
          triggerAtMs: leadAtMs
        });

        pushAlarm({
          seed: `sched_work_start_${ackKey}`,
          title: 'Đến giờ vào ca làm việc rồi!',
          body: `Đến giờ (${parsed.displayTime}): ${shift.shiftName}${rangeSuffix}`,
          spokenText: `Đến giờ vào ca làm việc rồi! ${shift.shiftName}`,
          kind: 'work_shift',
          triggerAtMs: startAt.getTime()
        });
      }
    }

    // On Android APK, VoiceAlertPlugin.scheduleVoiceAlert uses AlarmManager.setAlarmClock
    // which wakes deep Doze, lights up the lock screen, posts a VISIBILITY_PUBLIC notification,
    // and speaks Vietnamese TTS — zero duplicate Capacitor alarms!
    if (isAndroidNativeApp()) {
      return await syncAndroidScheduledVoiceAlerts(alarmsToSchedule);
    }

    // Non-Android native fallback (e.g. iOS Capacitor)
    if (alarmsToSchedule.length > 0) {
      await LocalNotifications.schedule({
        notifications: alarmsToSchedule.map((a) => ({
          id: a.id,
          title: a.title,
          body: a.body,
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: new Date(a.triggerAtMs), allowWhileIdle: true },
          extra: { kind: a.kind || 'task' }
        }))
      });
    }
    return alarmsToSchedule.length;
  } catch {
    return 0;
  }
}
