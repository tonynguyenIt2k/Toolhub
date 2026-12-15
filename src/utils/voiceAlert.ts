import { Capacitor, registerPlugin } from '@capacitor/core';

interface VoiceAlertNativePlugin {
  speak(options: { text: string }): Promise<void>;
  stop(): Promise<void>;
  scheduleVoiceAlert(options: { id: number; text: string; triggerAtMs: number }): Promise<void>;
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
 * Syncs background Android AlarmManager spoken voice alerts so Android speaks
 * the exact Vietnamese message even when ToolHub APK is in the background or screen is locked.
 */
export async function syncAndroidScheduledVoiceAlerts(
  items: Array<{ id: number; spokenText: string; triggerAtMs: number }>
): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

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
    for (const item of items) {
      const spoken = formatSpokenVietnameseText(item.spokenText);
      if (!spoken || item.triggerAtMs <= Date.now() + 5000) continue;
      await VoiceAlert.scheduleVoiceAlert({
        id: item.id,
        text: spoken,
        triggerAtMs: item.triggerAtMs
      });
      nextIds.push(item.id);
    }

    try {
      localStorage.setItem(SCHEDULED_VOICE_IDS_KEY, JSON.stringify(nextIds));
    } catch {
      // ignore
    }
  } catch {
    // Gracefully ignore if native voice plugin is not present
  }
}
