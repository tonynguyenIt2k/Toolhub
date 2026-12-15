import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { TaskItem } from '../types';
import {
  HourlySlot,
  ReportReminderConfig,
  ShiftType,
  getTodayDateKey
} from './reportHelpers';
import {
  TASK_REMINDER_LEAD_MINUTES,
  buildTaskAckKey,
  parseTaskDueTime
} from './taskReminderHelpers';
import { sendNativeOSNotification } from './notificationSound';
import {
  speakVietnameseAlert,
  syncAndroidScheduledVoiceAlerts
} from './voiceAlert';

export type NotificationKind = 'hourly' | 'shift' | 'task' | 'update';

const ANDROID_CHANNEL_ID = 'toolhub_reminders';
let channelReady = false;
let listenerRegistered = false;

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
  // Keep in safe positive 32-bit int range (1000..99999999)
  return (Math.abs(hash) % 90000000) + 1000;
}

function parseClockToTodayDate(timeStr: string, base: Date): Date | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
}

/**
 * Initializes the high-priority Android notification channel and tap handler.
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
        description: 'Thông báo báo cáo khung giờ, báo cáo giao ca, nhắc việc và cập nhật ToolHub',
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
 * Sends an immediate heads-up notification via Capacitor LocalNotifications on Android APK
 * or ServiceWorker / Notification API on Web & PWA.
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
      await LocalNotifications.schedule({
        notifications: [
          {
            id: stableNumericId(`${opts.tag}_${Date.now()}`),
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
 * Schedules today's upcoming Android background notifications AND spoken Vietnamese voice alarms
 * so reminders pop up and speak out loud even when ToolHub APK is closed or the phone screen is locked:
 * - "Bạn ơi báo cáo khung giờ {slot} giờ đi!"
 * - "Bạn ơi báo cáo giao ca đi!"
 * - "Có việc cần hoàn thành kìa! ..." (2 phút trước giờ hẹn)
 */
export async function syncAndroidScheduledReminders(params: {
  reminderConfig: ReportReminderConfig;
  allowedSlots: readonly HourlySlot[];
  allowedShifts: readonly ShiftType[];
  handledReminderIds: string[];
  tasks: TaskItem[];
  inProgressTaskKeys: string[];
}): Promise<number> {
  if (!isNativeCapacitorApp()) return 0;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;
    await initNativeNotifications();

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id }))
      });
    }

    const now = new Date();
    const todayKey = getTodayDateKey(now);
    const handledSet = new Set(params.handledReminderIds);
    const inProgressSet = new Set(params.inProgressTaskKeys);
    const toSchedule: Array<{
      id: number;
      title: string;
      body: string;
      channelId: string;
      schedule: { at: Date; allowWhileIdle: boolean };
      extra: { kind: NotificationKind; tag: string };
    }> = [];
    const voiceAlertsToSchedule: Array<{
      id: number;
      spokenText: string;
      triggerAtMs: number;
    }> = [];

    // 1. Hourly report notifications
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
        if (targetAt.getTime() > now.getTime() + 5000) {
          const notifId = stableNumericId(`sched_${reminderId}`);
          const spoken = `Bạn ơi, báo cáo khung giờ ${slot} giờ đi!`;
          toSchedule.push({
            id: notifId,
            title: `Bạn ơi báo cáo khung giờ ${slot}h đi!`,
            body: `Đến giờ gửi số liệu HTKT & thu cũ khung ${slot}h rồi. Nhấn để mở ToolHub và sao chép ngay.`,
            channelId: ANDROID_CHANNEL_ID,
            schedule: { at: targetAt, allowWhileIdle: true },
            extra: { kind: 'hourly', tag: reminderId }
          });
          if (params.reminderConfig.soundEnabled) {
            voiceAlertsToSchedule.push({
              id: notifId,
              spokenText: spoken,
              triggerAtMs: targetAt.getTime()
            });
          }
        }
      }
    }

    // 2. Shift handover notifications
    if (params.reminderConfig.shiftEnabled) {
      const shiftConfigs: Array<{ shift: ShiftType; timeStr: string; label: string }> = [
        { shift: 'morning', timeStr: params.reminderConfig.morningShiftTime, label: 'ca sáng' },
        { shift: 'afternoon', timeStr: params.reminderConfig.afternoonShiftTime, label: 'ca chiều' }
      ];
      for (const item of shiftConfigs) {
        if (!params.allowedShifts.includes(item.shift)) continue;
        const reminderId = `${todayKey}_shift_${item.shift}`;
        if (handledSet.has(reminderId)) continue;
        const targetAt = parseClockToTodayDate(item.timeStr, now);
        if (targetAt && targetAt.getTime() > now.getTime() + 5000) {
          const notifId = stableNumericId(`sched_${reminderId}`);
          const spoken = `Bạn ơi, báo cáo giao ca ${item.label} đi!`;
          toSchedule.push({
            id: notifId,
            title: `Bạn ơi báo cáo giao ca ${item.label} đi!`,
            body: `Đã tới giờ chốt báo cáo giao ca (${item.timeStr}). Mở ToolHub để kiểm tra và sao chép gửi ngay.`,
            channelId: ANDROID_CHANNEL_ID,
            schedule: { at: targetAt, allowWhileIdle: true },
            extra: { kind: 'shift', tag: reminderId }
          });
          if (params.reminderConfig.soundEnabled) {
            voiceAlertsToSchedule.push({
              id: notifId,
              spokenText: spoken,
              triggerAtMs: targetAt.getTime()
            });
          }
        }
      }
    }

    // 3. Task reminders (2 minutes before dueTime + follow-up at exact dueTime)
    for (const task of params.tasks) {
      if (task.completed) continue;
      const parsed = parseTaskDueTime(task.dueTime);
      if (!parsed) continue;
      const ackKey = buildTaskAckKey(task, todayKey);
      if (inProgressSet.has(ackKey)) continue;

      const dueAt = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        parsed.hours,
        parsed.minutes,
        0,
        0
      );
      const leadAt = new Date(dueAt.getTime() - TASK_REMINDER_LEAD_MINUTES * 60 * 1000);

      if (leadAt.getTime() > now.getTime() + 5000) {
        const notifId = stableNumericId(`sched_task_lead_${ackKey}`);
        toSchedule.push({
          id: notifId,
          title: 'Có việc cần hoàn thành kìa!',
          body: `Còn 2 phút (${parsed.displayTime}): ${task.title}. Mở ToolHub xác nhận "Đang làm" để tắt nhắc.`,
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: leadAt, allowWhileIdle: true },
          extra: { kind: 'task', tag: ackKey }
        });
        if (params.reminderConfig.soundEnabled) {
          voiceAlertsToSchedule.push({
            id: notifId,
            spokenText: `Có việc cần hoàn thành kìa! Còn 2 phút nữa tới hạn: ${task.title}`,
            triggerAtMs: leadAt.getTime()
          });
        }
      }

      if (dueAt.getTime() > now.getTime() + 5000) {
        const notifId = stableNumericId(`sched_task_due_${ackKey}`);
        toSchedule.push({
          id: notifId,
          title: 'Có việc cần hoàn thành kìa!',
          body: `Đến giờ (${parsed.displayTime}): ${task.title}. Mở ToolHub xác nhận "Đang làm" nhé!`,
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: dueAt, allowWhileIdle: true },
          extra: { kind: 'task', tag: `${ackKey}_due` }
        });
        if (params.reminderConfig.soundEnabled) {
          voiceAlertsToSchedule.push({
            id: notifId,
            spokenText: `Có việc cần hoàn thành kìa! Đã đến giờ: ${task.title}`,
            triggerAtMs: dueAt.getTime()
          });
        }
      }
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }
    await syncAndroidScheduledVoiceAlerts(voiceAlertsToSchedule);
    return toSchedule.length;
  } catch {
    return 0;
  }
}
