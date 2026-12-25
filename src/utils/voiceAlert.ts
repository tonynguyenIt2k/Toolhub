import { Capacitor, registerPlugin } from '@capacitor/core';
import { getAuthBridgeBaseUrl } from '../firebase';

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
  playAudioBase64(options: {
    base64: string;
    mimeType?: string;
  }): Promise<{ played?: boolean; durationMs?: number }>;
  playNotificationTone(): Promise<void>;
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

interface CachedTtsClip {
  base64: string;
  mimeType: string;
  blobUrl: string;
}

const VoiceAlert = registerPlugin<VoiceAlertNativePlugin>('VoiceAlert');

const SCHEDULED_VOICE_IDS_KEY = 'toolhub_scheduled_voice_ids_v1';
const CLOUD_TTS_COOLDOWN_KEY = 'toolhub_cloud_tts_cooldown_until_v1';
const PERSISTENT_TTS_CACHE_NAME = 'toolhub-tts-audio-v1';
const MAX_TTS_CACHE_ITEMS = 32;
const CLOUD_TTS_TIMEOUT_MS = 5500;
const CLOUD_TTS_COOLDOWN_MS = 60000;
const MAX_CLIENT_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours cap so user gets fresh check later

function readPersistedTtsCooldown(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(CLOUD_TTS_COOLDOWN_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > Date.now() ? parsed : 0;
  } catch {
    return 0;
  }
}

function writePersistedTtsCooldown(untilMs: number): void {
  cloudTtsCooldownUntil = untilMs;
  if (typeof window === 'undefined') return;
  try {
    if (untilMs > Date.now()) {
      window.localStorage.setItem(CLOUD_TTS_COOLDOWN_KEY, String(untilMs));
    } else {
      window.localStorage.removeItem(CLOUD_TTS_COOLDOWN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

let activeCloudAudio: HTMLAudioElement | null = null;
let activeCloudOnEnd: (() => void) | null = null;
let activeTtsAbortController: AbortController | null = null;
let cloudTtsCooldownUntil = readPersistedTtsCooldown();
let playbackToken = 0;
const ttsClipCache = new Map<string, CachedTtsClip>();

function getTtsApiUrl(): string {
  const explicitEnv =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
      : '';
  if (explicitEnv && /^https?:\/\//i.test(explicitEnv)) {
    return `${explicitEnv}/api/assistant/tts`;
  }
  if (
    Capacitor.isNativePlatform() ||
    (typeof window !== 'undefined' &&
      (window.location.protocol === 'capacitor:' ||
        window.location.protocol === 'file:' ||
        (window.location.protocol === 'https:' && window.location.hostname === 'localhost')))
  ) {
    return `${getAuthBridgeBaseUrl()}/api/assistant/tts`;
  }
  return '/api/assistant/tts';
}

function abortInFlightCloudTts(): void {
  if (activeTtsAbortController) {
    try {
      activeTtsAbortController.abort();
    } catch {
      // ignore
    }
    activeTtsAbortController = null;
  }
}

function stopActiveCloudAudio(): void {
  abortInFlightCloudTts();
  if (activeCloudAudio) {
    try {
      activeCloudAudio.pause();
      activeCloudAudio.currentTime = 0;
      activeCloudAudio.onended = null;
      activeCloudAudio.onerror = null;
    } catch {
      // ignore
    }
    activeCloudAudio = null;
  }
  if (activeCloudOnEnd) {
    const cb = activeCloudOnEnd;
    activeCloudOnEnd = null;
    try {
      cb();
    } catch {
      // ignore
    }
  }
}

function normalizeVoiceLang(lang: string | undefined): string {
  return String(lang || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
}

function isVietnameseVoice(voice: SpeechSynthesisVoice): boolean {
  const normLang = normalizeVoiceLang(voice.lang);
  if (normLang === 'vi' || normLang === 'vi-vn' || normLang.startsWith('vi-')) {
    return true;
  }
  const name = String(voice.name || '');
  return /vietnam|tiếng việt|tieng viet|\blinh\b|\bhoaimy\b|\bnamminh\b|\bmyan\b/i.test(name);
}

function scoreVietnameseVoice(voice: SpeechSynthesisVoice): number {
  const normLang = normalizeVoiceLang(voice.lang);
  const name = String(voice.name || '').toLowerCase();
  let score = 0;
  if (normLang === 'vi-vn') score += 40;
  else if (normLang === 'vi' || normLang.startsWith('vi-')) score += 30;
  if (/enhanced|premium|natural|neural|online/i.test(name)) score += 25;
  if (/\blinh\b|\bhoaimy\b|\bnamminh\b|google/i.test(name)) score += 20;
  if (voice.localService) score += 5;
  return score;
}

function pickBestVietnameseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const candidates = voices.filter(isVietnameseVoice);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => scoreVietnameseVoice(b) - scoreVietnameseVoice(a));
  return candidates[0];
}

function loadBrowserVoicesAsync(synth: SpeechSynthesis, timeoutMs = 360): Promise<SpeechSynthesisVoice[]> {
  const initial = synth.getVoices();
  if (initial.length > 0) {
    return Promise.resolve(initial);
  }

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    let pollTimer: number | null = null;
    let timeoutTimer: number | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
      try {
        synth.removeEventListener?.('voiceschanged', onVoicesChanged);
      } catch {
        // ignore
      }
      resolve(synth.getVoices());
    };

    const onVoicesChanged = () => {
      if (synth.getVoices().length > 0) {
        finish();
      }
    };

    try {
      synth.addEventListener?.('voiceschanged', onVoicesChanged);
    } catch {
      // Old Safari versions may not support addEventListener on speechSynthesis
    }

    pollTimer = window.setInterval(() => {
      if (synth.getVoices().length > 0) {
        finish();
      }
    }, 60);

    timeoutTimer = window.setTimeout(finish, timeoutMs);
  });
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function hashTtsCacheKey(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${input.length}`;
}

function getPersistentCacheRequestUrl(key: string): string {
  return `https://toolhub-tts.local/v1/${hashTtsCacheKey(key.toLowerCase())}`;
}

async function readPersistentTtsClip(key: string): Promise<CachedTtsClip | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(PERSISTENT_TTS_CACHE_NAME);
    const res = await cache.match(getPersistentCacheRequestUrl(key));
    if (!res) return null;
    const data = (await res.json().catch(() => null)) as {
      base64?: string;
      mimeType?: string;
    } | null;
    if (!data?.base64) return null;
    const mimeType = data.mimeType || 'audio/wav';
    const blobUrl = base64ToBlobUrl(data.base64, mimeType);
    const clip: CachedTtsClip = { base64: data.base64, mimeType, blobUrl };
    cacheTtsClip(key, clip);
    return clip;
  } catch {
    return null;
  }
}

async function writePersistentTtsClip(key: string, clip: CachedTtsClip): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(PERSISTENT_TTS_CACHE_NAME);
    const keys = await cache.keys();
    if (keys.length >= MAX_TTS_CACHE_ITEMS) {
      await cache.delete(keys[0]);
    }
    const payload = JSON.stringify({ base64: clip.base64, mimeType: clip.mimeType });
    await cache.put(
      getPersistentCacheRequestUrl(key),
      new Response(payload, { headers: { 'Content-Type': 'application/json' } })
    );
  } catch {
    // ignore Cache Storage quota/privacy errors
  }
}

function cacheTtsClip(key: string, clip: CachedTtsClip): void {
  if (ttsClipCache.size >= MAX_TTS_CACHE_ITEMS) {
    const oldestKey = ttsClipCache.keys().next().value;
    if (oldestKey) {
      const oldClip = ttsClipCache.get(oldestKey);
      ttsClipCache.delete(oldestKey);
      if (oldClip?.blobUrl) {
        try {
          URL.revokeObjectURL(oldClip.blobUrl);
        } catch {
          // ignore
        }
      }
    }
  }
  ttsClipCache.set(key, clip);
}

/**
 * Primary neural Vietnamese voice via `/api/assistant/tts` (consistent natural voice across
 * Android APK, Android Web, iOS, macOS, and Desktop) with in-memory caching, fast timeout,
 * circuit-breaker cooldown, and native Android MediaPlayer playback (immune to autoplay blocks).
 */
async function playCloudVietnameseTts(
  text: string,
  myToken: number,
  options?: { onStart?: () => void; onEnd?: () => void; timeoutMs?: number }
): Promise<'spoken' | 'blocked' | 'unsupported'> {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }

  const cacheKey = text.slice(0, 700);
  let clip = ttsClipCache.get(cacheKey);

  if (!clip) {
    clip = (await readPersistentTtsClip(cacheKey)) || undefined;
    if (myToken !== playbackToken) {
      return 'unsupported';
    }
  }

  if (!clip) {
    if (
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      Date.now() < cloudTtsCooldownUntil
    ) {
      return 'unsupported';
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timeoutId: number | null = null;
    const timeoutMs = options?.timeoutMs ?? CLOUD_TTS_TIMEOUT_MS;
    if (controller) {
      activeTtsAbortController = controller;
      timeoutId = window.setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // ignore
        }
      }, timeoutMs);
    }

    try {
      const response = await fetch(getTtsApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cacheKey }),
        signal: controller?.signal
      });
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (activeTtsAbortController === controller) {
        activeTtsAbortController = null;
      }
      if (myToken !== playbackToken) {
        return 'unsupported';
      }
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        if (response.status === 429) {
          const errData = (await response.json().catch(() => ({}))) as {
            retryAfterSeconds?: number;
          };
          const retryMs =
            typeof errData?.retryAfterSeconds === 'number' && errData.retryAfterSeconds > 0
              ? Math.min(MAX_CLIENT_COOLDOWN_MS, Math.max(CLOUD_TTS_COOLDOWN_MS, errData.retryAfterSeconds * 1000))
              : 15 * 60 * 1000;
          writePersistedTtsCooldown(Date.now() + retryMs);
        } else if (response.status >= 500 || response.status === 408) {
          writePersistedTtsCooldown(Date.now() + CLOUD_TTS_COOLDOWN_MS);
        }
        return 'unsupported';
      }
      const data = (await response.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!data?.audioBase64) {
        return 'unsupported';
      }
      const mimeType = data.mimeType || 'audio/wav';
      const blobUrl = base64ToBlobUrl(data.audioBase64, mimeType);
      clip = { base64: data.audioBase64, mimeType, blobUrl };
      cacheTtsClip(cacheKey, clip);
      void writePersistentTtsClip(cacheKey, clip);
      writePersistedTtsCooldown(0);
    } catch {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (activeTtsAbortController === controller) {
        activeTtsAbortController = null;
      }
      if (myToken === playbackToken) {
        writePersistedTtsCooldown(Date.now() + CLOUD_TTS_COOLDOWN_MS);
      }
      return 'unsupported';
    }
  }

  if (myToken !== playbackToken || !clip) {
    return 'unsupported';
  }

  stopActiveCloudAudio();

  // On Android APK: play cloud WAV directly through native Android MediaPlayer
  // (zero WebView autoplay blocks, works reliably on app launch & alerts).
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const res = await VoiceAlert.playAudioBase64({
        base64: clip.base64,
        mimeType: clip.mimeType
      });
      if (myToken !== playbackToken) {
        return 'unsupported';
      }
      if (res?.played) {
        options?.onStart?.();
        if (options?.onEnd) {
          const durationMs =
            typeof res.durationMs === 'number' && res.durationMs > 200
              ? res.durationMs + 250
              : Math.min(26000, Math.max(3500, text.length * 75));
          window.setTimeout(() => {
            if (myToken === playbackToken) {
              options.onEnd?.();
            }
          }, durationMs);
        }
        return 'spoken';
      }
    } catch {
      // Older APK build without playAudioBase64 -> fall through to WebView Audio
    }
  }

  if (typeof Audio === 'undefined') {
    return 'unsupported';
  }

  return new Promise<'spoken' | 'blocked' | 'unsupported'>((resolve) => {
    try {
      const audio = new Audio(clip.blobUrl);
      audio.preload = 'auto';
      activeCloudAudio = audio;
      activeCloudOnEnd = options?.onEnd || null;

      let settled = false;
      const finish = (status: 'spoken' | 'blocked' | 'unsupported') => {
        if (settled) return;
        settled = true;
        resolve(status);
      };

      const cleanupDone = (invokeOnEnd: boolean) => {
        if (activeCloudAudio === audio) {
          activeCloudAudio = null;
        }
        const endCb = activeCloudOnEnd;
        activeCloudOnEnd = null;
        if (invokeOnEnd && endCb) {
          try {
            endCb();
          } catch {
            // ignore
          }
        }
      };

      audio.onended = () => {
        cleanupDone(true);
        finish('spoken');
      };

      audio.onerror = () => {
        cleanupDone(settled);
        finish('unsupported');
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (myToken !== playbackToken) {
              stopActiveCloudAudio();
              finish('unsupported');
              return;
            }
            options?.onStart?.();
            finish('spoken');
          })
          .catch((err: any) => {
            cleanupDone(false);
            const errName = String(err?.name || '');
            if (errName === 'NotAllowedError' || errName === 'AbortError') {
              finish('blocked');
            } else {
              finish('unsupported');
            }
          });
      } else {
        options?.onStart?.();
        finish('spoken');
      }
    } catch {
      resolve('unsupported');
    }
  });
}

export async function playAndroidNotificationTone(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return false;
  }
  try {
    await VoiceAlert.playNotificationTone();
    return true;
  } catch {
    return false;
  }
}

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
 * - On Web / PWA: uses browser speechSynthesis ONLY when a genuine Vietnamese voice is installed;
 *   otherwise seamlessly falls back to cloud Vietnamese WAV TTS (never speaks Vietnamese in English).
 */
export async function speakVietnameseAlert(rawText: string): Promise<void> {
  await speakVietnameseWelcome(rawText);
}

export async function stopVietnameseAlert(): Promise<void> {
  playbackToken += 1;
  stopActiveCloudAudio();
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
 * Speaks Vietnamese text out loud using the unified natural cloud Vietnamese voice on ALL platforms
 * (Android APK, Android Chrome, iOS, macOS, Desktop) so Android sounds just as natural as Mac/iOS:
 * 1. Tries cached/live neural Vietnamese WAV TTS (`/api/assistant/tts`) first.
 * 2. If offline or cloud TTS is temporarily unavailable, seamlessly falls back to:
 *    - Native Android TextToSpeech (`vi-VN`) on Android APK, or
 *    - Local browser `speechSynthesis` ONLY when a genuine Vietnamese voice is installed
 *      (never falls back to an English voice).
 */
export async function speakVietnameseWelcome(
  rawText: string,
  options?: { onStart?: () => void; onEnd?: () => void }
): Promise<'spoken' | 'blocked' | 'unsupported'> {
  const text = formatSpokenVietnameseText(rawText);
  if (!text) return 'unsupported';

  const myToken = ++playbackToken;
  stopActiveCloudAudio();

  if (typeof window === 'undefined') {
    return 'unsupported';
  }

  // Stop any ongoing local speech before playing the new clip
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await VoiceAlert.stop();
    } catch {
      // ignore
    }
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  if (myToken !== playbackToken) {
    return 'unsupported';
  }

  const isAndroidApk =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  // 1. Primary: natural neural Vietnamese voice (same voice across Android, iOS, macOS, Desktop)
  const cloudStatus = await playCloudVietnameseTts(text, myToken, options);
  if (myToken !== playbackToken) {
    return 'unsupported';
  }
  if (cloudStatus === 'spoken') {
    return 'spoken';
  }
  if (cloudStatus === 'blocked' && !isAndroidApk) {
    return 'blocked';
  }

  // 2. Guaranteed fallback on Android APK when offline, timed out, or WebView autoplay-blocked:
  //    always speak immediately via native Android TTS (vi-VN) so app alerts & welcome never stay silent.
  if (isAndroidApk) {
    try {
      options?.onStart?.();
      await VoiceAlert.speak({ text });
      if (options?.onEnd) {
        const approxMs = Math.min(24000, Math.max(4500, text.length * 72));
        window.setTimeout(() => {
          if (myToken === playbackToken) {
            options.onEnd?.();
          }
        }, approxMs);
      }
      return 'spoken';
    } catch {
      // Fall through to web Vietnamese speechSynthesis if available
    }
  }

  // 3. Offline web fallback: ONLY use browser speechSynthesis if a genuine Vietnamese voice exists
  let viVoice: SpeechSynthesisVoice | null = null;
  const hasSpeechSynth = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  if (hasSpeechSynth) {
    try {
      const synth = window.speechSynthesis;
      const voices = await loadBrowserVoicesAsync(synth);
      if (myToken !== playbackToken) return 'unsupported';
      viVoice = pickBestVietnameseVoice(voices);
    } catch {
      viVoice = null;
    }
  }

  if (!viVoice) {
    options?.onEnd?.();
    return 'unsupported';
  }

  return new Promise<'spoken' | 'blocked' | 'unsupported'>((resolve) => {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = viVoice;
      utterance.lang = viVoice.lang || 'vi-VN';
      utterance.rate = 0.98;
      utterance.pitch = 1.02;
      utterance.volume = 1.0;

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
