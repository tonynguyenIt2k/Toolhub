import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BackgroundAlarmStatus {
  exactAlarmAllowed: boolean;
  ignoringBatteryOptimizations: boolean;
}

export interface AndroidPermissionsStatus {
  microphone: boolean;
  location: boolean;
  notifications: boolean;
  exactAlarm: boolean;
  ignoringBatteryOptimizations: boolean;
  installPackages: boolean;
}

export type AndroidSettingsTarget =
  | 'auto'
  | 'battery'
  | 'exact_alarm'
  | 'notifications'
  | 'install_packages'
  | 'app_settings';

export interface ScheduledAndroidLockScreenAlarm {
  id: number;
  title: string;
  body: string;
  spokenText?: string;
  kind?: string;
  triggerAtMs: number;
}

interface VoiceAlertNativePlugin {
  speak(options: { text: string }): Promise<void>;
  stop(): Promise<void>;
  showLockScreenNotification(options: {
    id: number;
    title: string;
    body: string;
    kind?: string;
  }): Promise<void>;
  consumePendingNotificationKind(): Promise<{ kind: string }>;
  getAllPermissionsStatus(): Promise<AndroidPermissionsStatus>;
  requestCorePermissions(): Promise<{ requestedCount: number }>;
  getBackgroundAlarmStatus(): Promise<BackgroundAlarmStatus>;
  openBackgroundAlarmSettings(options?: {
    target?: AndroidSettingsTarget;
  }): Promise<void>;
  scheduleVoiceAlert(options: {
    id: number;
    title?: string;
    body?: string;
    text?: string;
    kind?: string;
    triggerAtMs: number;
  }): Promise<void>;
  cancelVoiceAlerts(options: { ids: number[] }): Promise<void>;
}

const VoiceAlert = registerPlugin<VoiceAlertNativePlugin>('VoiceAlert');

const SCHEDULED_VOICE_IDS_KEY = 'toolhub_scheduled_voice_ids_v1';

/**
 * Formats Vietnamese notification text so TTS reads hours, abbreviations, and punctuation naturally.
 * Example: "Bạn ơi báo cáo khung giờ 14h đi!" -> "Bạn ơi, báo cáo khung giờ 14 giờ đi!"
 */
export function formatSpokenVietnameseText(rawText: string): string {
  return String(rawText || '')
    .replace(/(\d{1,2})\s*h\b/gi, '$1 giờ')
    .replace(/\bHTKT\b/g, 'hỗ trợ kỹ thuật')
    .replace(/[•|]+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Speaks the given Vietnamese notification text out loud:
 * - On Android APK: invokes native Android TextToSpeech (vi-VN) via VoiceAlertPlugin.
 * - On Web / PWA: uses browser Web Speech API (speechSynthesis) with Vietnamese voice.
 */
export async function speakVietnameseAlert(rawText: string): Promise<void> {
  const text = formatSpokenVietnameseText(rawText);
  if (!text) return;

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await VoiceAlert.speak({ text });
      return;
    } catch {
      // Fall through to Web Speech API fallback if plugin unavailable
    }
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';
    utterance.rate = 1.0;
    utterance.pitch = 1.02;
    utterance.volume = 1.0;

    const voices = synth.getVoices();
    const viVoice =
      voices.find((v) => v.lang.toLowerCase() === 'vi-vn') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
    if (viVoice) {
      utterance.voice = viVoice;
    }

    synth.speak(utterance);
  } catch {
    // Ignore if browser autoplay blocks speech before user interaction
  }
}

export async function stopVietnameseAlert(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await VoiceAlert.stop();
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Speaks the app launch welcome greeting in Vietnamese.
 * - On Android APK: invokes native Android TextToSpeech immediately (no autoplay block).
 * - On Web / PWA: attempts Web Speech API; if browser autoplay policy blocks unprompted
 *   speech on cold load, returns `'blocked'` so the caller can replay on the first user tap.
 */
export async function speakVietnameseWelcome(
  rawText: string,
  options?: { onStart?: () => void; onEnd?: () => void }
): Promise<'spoken' | 'blocked' | 'unsupported'> {
  const text = formatSpokenVietnameseText(rawText);
  if (!text) return 'unsupported';

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      options?.onStart?.();
      await VoiceAlert.speak({ text });
      // Native plugin resolves right after queuing TTS; estimate end gently for UI icon reset
      if (options?.onEnd) {
        const approxMs = Math.min(24000, Math.max(4500, text.length * 72));
        window.setTimeout(() => options.onEnd?.(), approxMs);
      }
      return 'spoken';
    } catch {
      // Fall through to Web Speech API
    }
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return 'unsupported';
  }

  return new Promise<'spoken' | 'blocked' | 'unsupported'>((resolve) => {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const startSpeaking = () => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'vi-VN';
        utterance.rate = 0.98;
        utterance.pitch = 1.02;
        utterance.volume = 1.0;

        const voices = synth.getVoices();
        const viVoice =
          voices.find((v) => v.lang.toLowerCase() === 'vi-vn') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
        if (viVoice) {
          utterance.voice = viVoice;
        }

        let settled = false;
        let started = false;

        const finishResolve = (status: 'spoken' | 'blocked') => {
          if (settled) return;
          settled = true;
          resolve(status);
        };

        utterance.onstart = () => {
          started = true;
          options?.onStart?.();
          finishResolve('spoken');
        };
        utterance.onend = () => {
          options?.onEnd?.();
          finishResolve('spoken');
        };
        utterance.onerror = () => {
          options?.onEnd?.();
          finishResolve(started ? 'spoken' : 'blocked');
        };

        synth.speak(utterance);

        // If browser silently blocks autoplay before user interaction, onstart won't fire
        window.setTimeout(() => {
          if (!started && !synth.speaking) {
            try {
              synth.cancel();
            } catch {
              // ignore
            }
            finishResolve('blocked');
          } else if (synth.speaking && !started) {
            started = true;
            options?.onStart?.();
            finishResolve('spoken');
          }
        }, 420);
      };

      const existingVoices = synth.getVoices();
      if (existingVoices.length > 0) {
        startSpeaking();
      } else {
        let ran = false;
        const runOnce = () => {
          if (ran) return;
          ran = true;
          synth.removeEventListener?.('voiceschanged', runOnce);
          startSpeaking();
        };
        synth.addEventListener?.('voiceschanged', runOnce);
        window.setTimeout(runOnce, 300);
      }
    } catch {
      options?.onEnd?.();
      resolve('blocked');
    }
  });
}

/**
 * Posts an immediate native Android VISIBILITY_PUBLIC lock-screen notification via VoiceAlertPlugin.
 * Returns true if handled natively on Android.
 */
export async function showAndroidLockScreenNotificationNow(opts: {
  id: number;
  title: string;
  body: string;
  kind?: string;
}): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return false;
  }
  try {
    await VoiceAlert.showLockScreenNotification(opts);
    return true;
  } catch {
    return false;
  }
}

export async function consumePendingAndroidNotificationKind(): Promise<string> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return '';
  }
  try {
    const res = await VoiceAlert.consumePendingNotificationKind();
    return res?.kind || '';
  } catch {
    return '';
  }
}

export async function getAndroidPermissionsStatus(): Promise<AndroidPermissionsStatus | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    return await VoiceAlert.getAllPermissionsStatus();
  } catch {
    return null;
  }
}

export async function requestAndroidCorePermissions(): Promise<number> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return 0;
  }
  try {
    const res = await VoiceAlert.requestCorePermissions();
    return typeof res?.requestedCount === 'number' ? res.requestedCount : 0;
  } catch {
    return 0;
  }
}

export async function getAndroidBackgroundAlarmStatus(): Promise<BackgroundAlarmStatus | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    return await VoiceAlert.getBackgroundAlarmStatus();
  } catch {
    return null;
  }
}

export async function openAndroidBackgroundAlarmSettings(
  target: AndroidSettingsTarget = 'auto'
): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return;
  }
  try {
    await VoiceAlert.openBackgroundAlarmSettings({ target });
  } catch {
    // ignore
  }
}

/**
 * Syncs background Android AlarmManager.setAlarmClock lock-screen alarms (visual notification +
 * screen wake + optional Vietnamese TTS voice) so reminders fire reliably even when ToolHub APK
 * is closed or the phone screen is locked in deep Doze mode.
 */
export async function syncAndroidScheduledVoiceAlerts(
  items: ScheduledAndroidLockScreenAlarm[]
): Promise<number> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return 0;

  let prevIds: number[] = [];
  try {
    const raw = localStorage.getItem(SCHEDULED_VOICE_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        prevIds = parsed.filter((n): n is number => typeof n === 'number');
      }
    }
  } catch {
    // ignore
  }

  try {
    if (prevIds.length > 0) {
      await VoiceAlert.cancelVoiceAlerts({ ids: prevIds });
    }

    const nextIds: number[] = [];
    const nowMs = Date.now();
    for (const item of items) {
      const spoken = item.spokenText ? formatSpokenVietnameseText(item.spokenText) : '';
      const hasTitle = Boolean(item.title && item.title.trim());
      if ((!hasTitle && !spoken) || item.triggerAtMs <= nowMs + 5000) continue;

      await VoiceAlert.scheduleVoiceAlert({
        id: item.id,
        title: item.title,
        body: item.body,
        text: spoken,
        kind: item.kind || '',
        triggerAtMs: item.triggerAtMs
      });
      nextIds.push(item.id);
    }

    try {
      localStorage.setItem(SCHEDULED_VOICE_IDS_KEY, JSON.stringify(nextIds));
    } catch {
      // ignore
    }
    return nextIds.length;
  } catch {
    // Gracefully ignore if native voice plugin is not present
    return 0;
  }
}
