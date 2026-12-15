import React from 'react';
import { Capacitor } from '@capacitor/core';
import { AppUpdateInfo } from '../utils/appUpdater';

interface AppUpdateBannerProps {
  updateInfo: AppUpdateInfo | null;
  pwaNeedRefresh: boolean;
  isDownloadingApk?: boolean;
  downloadProgress?: number;
  onInstallApkUpdate?: (url: string) => void;
  onApplyPwaUpdate: () => void;
  onDismiss: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  updateInfo,
  pwaNeedRefresh,
  isDownloadingApk = false,
  downloadProgress = 0,
  onInstallApkUpdate,
  onApplyPwaUpdate,
  onDismiss
}) => {
  const isDev = Boolean(typeof import.meta !== 'undefined' && import.meta.env?.DEV);
  const isNative = Capacitor.isNativePlatform();

  const showGithubUpdate = Boolean(updateInfo?.hasUpdate && updateInfo.source === 'github');
  const showVersionUpdate = Boolean(
    !isDev && !isNative && updateInfo?.hasUpdate && updateInfo.source === 'version-json'
  );
  const showPwaUpdate = Boolean(!isDev && !isNative && pwaNeedRefresh);

  if (!showGithubUpdate && !showVersionUpdate && !showPwaUpdate) {
    return null;
  }

  const hasNewerVersionNumber = Boolean(updateInfo?.hasUpdate && updateInfo.latestVersion);
  const targetVersion = hasNewerVersionNumber ? `v${updateInfo!.latestVersion}` : '';

  const summaryText = showGithubUpdate
    ? isNative
      ? `Đã có ToolHub ${targetVersion}! Nhấn cập nhật để tự tải và cài đè ngay trong app.`
      : `Đã có ToolHub ${targetVersion} trên GitHub! Tải file .APK để cập nhật ngay.`
    : 'ToolHub vừa có bản cập nhật mới! Nhấn cập nhật để áp dụng ngay.';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[84px] md:bottom-5 inset-x-3 sm:left-auto sm:right-5 sm:w-[390px] z-[55] animate-notif-slide-down"
    >
      <div className="soft-glass-modal rounded-[20px] overflow-hidden border border-[#C6DCFF]/80 dark:border-[#60A5FA]/35">
        <div className="p-3.5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-[12px] bg-[#E8F1FF] dark:bg-[#1E3357] border border-[#C6DCFF] dark:border-[#60A5FA]/30 text-[#2563EB] dark:text-[#93C5FD] flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
              system_update
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                Có phiên bản mới {targetVersion ? `(${targetVersion})` : ''}
              </p>
              <button
                type="button"
                aria-label="Đóng thông báo cập nhật"
                onClick={onDismiss}
                className="w-6 h-6 -mr-1 -mt-1 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>

            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 leading-relaxed line-clamp-2">
              {summaryText}
            </p>

            {isDownloadingApk && (
              <div className="mt-2 h-1.5 w-full rounded-full bg-light-surface-variant dark:bg-dark-surface-variant overflow-hidden">
                <div
                  className="h-full bg-light-primary dark:bg-dark-primary transition-all duration-200"
                  style={{ width: `${Math.max(8, downloadProgress)}%` }}
                />
              </div>
            )}

            <div className="mt-2.5 flex items-center gap-2">
              {showGithubUpdate && updateInfo?.downloadUrl ? (
                isNative && onInstallApkUpdate ? (
                  <button
                    type="button"
                    disabled={isDownloadingApk}
                    onClick={() => onInstallApkUpdate(updateInfo.downloadUrl!)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 disabled:opacity-70 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {isDownloadingApk ? 'downloading' : 'system_update'}
                    </span>
                    <span>
                      {isDownloadingApk
                        ? `Đang tải... ${downloadProgress}%`
                        : 'Cập nhật ngay'}
                    </span>
                  </button>
                ) : (
                  <a
                    href={updateInfo.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      download
                    </span>
                    <span>Tải APK mới</span>
                  </a>
                )
              ) : (
                <button
                  type="button"
                  onClick={onApplyPwaUpdate}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>Cập nhật ngay</span>
                </button>
              )}

              <button
                type="button"
                disabled={isDownloadingApk}
                onClick={onDismiss}
                className="h-8 px-2.5 rounded-[10px] text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Để sau
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
