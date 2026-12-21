import { Capacitor } from '@capacitor/core';
import { playAndroidNotificationTone } from './voiceAlert';

let sharedAudioCtx: AudioContext | null = null;
let unlockRegistered = false;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (!unlockRegistered) {
      unlockRegistered = true;
      const unlock = () => {
        if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
          sharedAudioCtx.resume().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Plays a clean, soft dual-tone chime inspired by messenger/Zalo push alerts
 * using Web Audio API plus native Android notification tone on Android APK.
 */
export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    void playAndroidNotificationTone();
  }

  const ctx = getSharedAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    // Crisp 2-note ascending chime (C6 -> E6)
    playTone(1046.5, now, 0.16, 0.14);
    playTone(1318.5, now + 0.11, 0.24, 0.16);
  } catch {
    // Autoplay may be blocked until first user gesture; fail silently
  }
}

/**
 * Plays a crisp 3-note ascending reminder chime for upcoming to-do tasks (2 min advance).
 */
export function playTaskReminderChime(): void {
  if (typeof window === 'undefined') return;
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    void playAndroidNotificationTone();
  }

  const ctx = getSharedAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    // Crisp 3-note alert cadence (A5 -> C#6 -> E6)
    playTone(880, now, 0.14, 0.13);
    playTone(1108.73, now + 0.12, 0.14, 0.14);
    playTone(1318.51, now + 0.24, 0.26, 0.16);
  } catch {
    // Autoplay may be blocked until first user gesture; fail silently
  }
}

/**
 * Triggers a native OS/PWA heads-up notification (via ServiceWorker when available,
 * falling back to window.Notification) just like Zalo/Facebook.
 */
export async function sendNativeOSNotification(
  title: string,
  body: string,
  tag: string,
  onClick?: () => void
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          renotify: true,
          vibrate: [120, 60, 120]
        } as NotificationOptions);
        return;
      }
    }

    const notif = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag
    });
    if (onClick) {
      notif.onclick = () => {
        window.focus();
        onClick();
        notif.close();
      };
    }
  } catch {
    // Ignore errors in restricted iframe environments
  }
}

/**
 * Updates the PWA home-screen app icon badge count (supported on Android/iOS PWA & Desktop Chrome/Edge).
 */
export function updateAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
    } else if (count === 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // ignore unsupported environments
  }
}
