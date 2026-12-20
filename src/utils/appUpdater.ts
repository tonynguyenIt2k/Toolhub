import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface AppUpdateNativePlugin {
  downloadAndInstallApk(options: {
    url: string;
  }): Promise<{ startedInstall?: boolean; needsPermission?: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: { progress: number }) => void
  ): Promise<PluginListenerHandle>;
}

const NativeAppUpdate = registerPlugin<AppUpdateNativePlugin>('AppUpdate');

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.5.29';

export async function installNativeApkUpdate(
  downloadUrl: string,
  onProgress?: (percent: number) => void
): Promise<'installing' | 'needs_permission' | 'fallback_browser'> {
  if (
    !Capacitor.isNativePlatform() ||
    Capacitor.getPlatform() !== 'android' ||
    !downloadUrl.toLowerCase().endsWith('.apk')
  ) {
    return 'fallback_browser';
  }

  let listenerHandle: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      listenerHandle = await NativeAppUpdate.addListener('downloadProgress', (evt) => {
        if (typeof evt?.progress === 'number') {
          onProgress(evt.progress);
        }
      });
    }

    const res = await NativeAppUpdate.downloadAndInstallApk({ url: downloadUrl });
    if (res?.needsPermission) {
      return 'needs_permission';
    }
    if (res?.startedInstall) {
      return 'installing';
    }
    return 'fallback_browser';
  } catch {
    return 'fallback_browser';
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
    }
  }
}

const GITHUB_REPO_STORAGE_KEY = 'toolhub_github_repo_v1';
const DISMISSED_UPDATE_KEY = 'toolhub_dismissed_update_version_v1';

export function getDismissedUpdateVersion(): string {
  try {
    return sessionStorage.getItem(DISMISSED_UPDATE_KEY) || '';
  } catch {
    return '';
  }
}

export function setDismissedUpdateVersion(version: string): void {
  try {
    if (version) {
      sessionStorage.setItem(DISMISSED_UPDATE_KEY, version);
    } else {
      sessionStorage.removeItem(DISMISSED_UPDATE_KEY);
    }
  } catch {
    // ignore
  }
}

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes: string;
  downloadUrl?: string;
  releaseUrl?: string;
  source: 'github' | 'pwa' | 'version-json' | 'none';
  checkedAt: string;
}

export function normalizeRepoSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return '';
}

export function getConfiguredGithubRepo(): string {
  try {
    const saved = localStorage.getItem(GITHUB_REPO_STORAGE_KEY);
    if (saved && saved.trim()) {
      return normalizeRepoSlug(saved);
    }
  } catch {
    // ignore storage error
  }
  const envRepo =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_GITHUB_REPO === 'string'
      ? import.meta.env.VITE_GITHUB_REPO
      : '';
  return normalizeRepoSlug(envRepo);
}

export function saveConfiguredGithubRepo(rawRepo: string): string {
  const slug = normalizeRepoSlug(rawRepo);
  try {
    if (slug) {
      localStorage.setItem(GITHUB_REPO_STORAGE_KEY, slug);
    } else {
      localStorage.removeItem(GITHUB_REPO_STORAGE_KEY);
    }
  } catch {
    // ignore storage error
  }
  return slug;
}

/**
 * Compares two semantic version strings (e.g. "1.5.2" vs "1.5.0").
 * Returns > 0 if remote > current, 0 if equal, < 0 if remote < current.
 */
export function compareSemver(remoteRaw: string, currentRaw: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const r = parse(remoteRaw);
  const c = parse(currentRaw);
  const len = Math.max(r.length, c.length, 3);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv !== cv) return rv - cv;
  }
  return 0;
}

/**
 * Checks for a newer ToolHub version via:
 * 1) GitHub Releases API (preferred for Android APK auto-updates with direct .apk asset URL)
 * 2) Hosted `/version.json` manifest (for production Web / PWA deployments only)
 */
export async function checkForAppUpdate(explicitRepo?: string): Promise<AppUpdateInfo> {
  const checkedAt = new Date().toISOString();
  const repo = normalizeRepoSlug(explicitRepo ?? getConfiguredGithubRepo());

  // 1. Check GitHub Releases if repo is configured
  if (repo) {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json'
        },
        cache: 'no-store'
      });

      if (res.ok) {
        const data = (await res.json()) as {
          tag_name?: string;
          name?: string;
          body?: string;
          html_url?: string;
          assets?: Array<{ name?: string; browser_download_url?: string }>;
        };

        const latestVersion = (data.tag_name || data.name || APP_VERSION).replace(/^v/i, '');
        const apkAsset = (data.assets || []).find((a) =>
          (a.name || '').toLowerCase().endsWith('.apk')
        );
        const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;

        return {
          hasUpdate,
          currentVersion: APP_VERSION,
          latestVersion,
          releaseNotes:
            (data.body || '').trim() ||
            `Đã có phiên bản ToolHub v${latestVersion} mới trên GitHub.`,
          downloadUrl: apkAsset?.browser_download_url || data.html_url,
          releaseUrl: data.html_url,
          source: 'github',
          checkedAt
        };
      }
    } catch {
      // Fall through to /version.json check
    }
  }

  // 2. Fallback: Check /version.json on production non-native Web / PWA only
  const isDev = Boolean(typeof import.meta !== 'undefined' && import.meta.env?.DEV);
  const isNative = Capacitor.isNativePlatform();
  if (!isDev && !isNative) {
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { version?: string; notes?: string };
        if (data?.version) {
          const latestVersion = data.version.replace(/^v/i, '');
          const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;
          return {
            hasUpdate,
            currentVersion: APP_VERSION,
            latestVersion,
            releaseNotes:
              data.notes || `Đã có phiên bản ToolHub v${latestVersion} mới sẵn sàng cập nhật.`,
            source: 'version-json',
            checkedAt
          };
        }
      }
    } catch {
      // Offline or unavailable
    }
  }

  return {
    hasUpdate: false,
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    releaseNotes: '',
    source: 'none',
    checkedAt
  };
}
