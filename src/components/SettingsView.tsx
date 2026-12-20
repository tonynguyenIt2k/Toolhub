import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BACKGROUND_PRESETS,
  BackgroundConfig,
  DEFAULT_BACKGROUND_CONFIG,
  compressWallpaperImage
} from '../utils/backgroundPresets';
import { APP_VERSION, AppUpdateInfo } from '../utils/appUpdater';
import { getAppRuntimeLabel, isAndroidNativeApp } from '../utils/nativeNotifications';
import {
  AndroidPermissionsStatus,
  BackgroundAlarmStatus,
  getAndroidBackgroundAlarmStatus,
  getAndroidPermissionsStatus,
  openAndroidBackgroundAlarmSettings,
  requestAndroidCorePermissions
} from '../utils/voiceAlert';
import { ThemeSkySwitch, FullscreenSwitch, MinimalDownloadIcon } from './AnimatedControls';
import { resolveEffectiveSalutation } from '../utils/inspirationalQuotes';

interface SettingsViewProps {
  currentUser: User | null;
  preferredName?: string;
  onSavePreferredName?: (name: string) => void;
  onLogin: () => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  glassStyle?: 'soft' | 'liquid';
  onChangeGlassStyle?: (style: 'soft' | 'liquid') => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  backgroundConfig: BackgroundConfig;
  onChangeBackground: (next: BackgroundConfig) => void;
  onShowToast?: (msg: string) => void;
  openInNewTab: boolean;
  onToggleOpenInNewTab: () => void;
  hapticEnabled: boolean;
  onToggleHaptic: () => void;
  welcomeVoiceEnabled?: boolean;
  onToggleWelcomeVoice?: () => void;
  categoryNamesPreview: string;
  onOpenCategoryManager: () => void;
  onOpenBackup: () => void;
  onOpenFavorites: () => void;
  onOpenStudy: () => void;
  pinnedCount: number;
  studyCount: number;
  eventsCount: number;
  toolsCount: number;
  onRequestClearAll: () => void;
  githubRepo?: string;
  onSaveGithubRepo?: (repo: string) => void;
  appUpdateInfo?: AppUpdateInfo | null;
  isCheckingUpdate?: boolean;
  isDownloadingApk?: boolean;
  downloadProgress?: number;
  pwaNeedRefresh?: boolean;
  onCheckUpdate?: (overrideRepo?: string) => void;
  onInstallApkUpdate?: (url: string) => void;
  onApplyPwaUpdate?: () => void;
  browserNotifyEnabled?: boolean;
  onRequestNotificationPermission?: () => void;
  onTestNotification?: (kind: 'hourly' | 'shift' | 'task' | 'study' | 'event' | 'work_shift') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  preferredName = '',
  onSavePreferredName,
  onLogin,
  onLogout,
  isDark,
  onToggleTheme,
  glassStyle = 'soft',
  onChangeGlassStyle,
  isFullscreen = false,
  onToggleFullscreen,
  backgroundConfig,
  onChangeBackground,
  onShowToast,
  openInNewTab,
  onToggleOpenInNewTab,
  hapticEnabled,
  onToggleHaptic,
  welcomeVoiceEnabled = true,
  onToggleWelcomeVoice,
  categoryNamesPreview,
  onOpenCategoryManager,
  onOpenBackup,
  onOpenFavorites,
  onOpenStudy,
  pinnedCount,
  studyCount,
  eventsCount,
  toolsCount,
  onRequestClearAll,
  githubRepo = '',
  onSaveGithubRepo,
  appUpdateInfo = null,
  isCheckingUpdate = false,
  isDownloadingApk = false,
  downloadProgress = 0,
  pwaNeedRefresh = false,
  onCheckUpdate,
  onInstallApkUpdate,
  onApplyPwaUpdate,
  browserNotifyEnabled = false,
  onRequestNotificationPermission,
  onTestNotification
}) => {
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [repoInput, setRepoInput] = useState(githubRepo);
  const [isEditingPreferredName, setIsEditingPreferredName] = useState(false);
  const [preferredNameDraft, setPreferredNameDraft] = useState(preferredName);
  const [showApkGuide, setShowApkGuide] = useState(false);
  const [bgAlarmStatus, setBgAlarmStatus] = useState<BackgroundAlarmStatus | null>(null);
  const [androidPerms, setAndroidPerms] = useState<AndroidPermissionsStatus | null>(null);
  const [isRequestingPerms, setIsRequestingPerms] = useState(false);
  const runtimeLabel = getAppRuntimeLabel();
  const isAndroidApk = isAndroidNativeApp();

  const refreshAndroidPermissions = async () => {
    if (!isAndroidApk) return;
    const [alarmStatus, permsStatus] = await Promise.all([
      getAndroidBackgroundAlarmStatus(),
      getAndroidPermissionsStatus()
    ]);
    if (alarmStatus) setBgAlarmStatus(alarmStatus);
    if (permsStatus) setAndroidPerms(permsStatus);
  };

  useEffect(() => {
    if (!isAndroidApk) return;
    void refreshAndroidPermissions();
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void refreshAndroidPermissions();
      }
    };
    const onFocus = () => {
      void refreshAndroidPermissions();
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onFocus);
    };
  }, [isAndroidApk]);

  const handleRequestAllAndroidPermissions = async () => {
    if (!isAndroidApk || isRequestingPerms) return;
    setIsRequestingPerms(true);
    try {
      const requestedCount = await requestAndroidCorePermissions();
      if (requestedCount === 0) {
        // Runtime permissions already handled or denied permanently -> open next needed system setting
        const latest = (await getAndroidPermissionsStatus()) || androidPerms;
        if (latest) {
          if (!latest.ignoringBatteryOptimizations) {
            await openAndroidBackgroundAlarmSettings('battery');
          } else if (!latest.exactAlarm) {
            await openAndroidBackgroundAlarmSettings('exact_alarm');
          } else if (!latest.installPackages) {
            await openAndroidBackgroundAlarmSettings('install_packages');
          } else if (!latest.notifications) {
            await openAndroidBackgroundAlarmSettings('notifications');
          } else if (!latest.microphone || !latest.location) {
            await openAndroidBackgroundAlarmSettings('app_settings');
          } else {
            await openAndroidBackgroundAlarmSettings('app_settings');
          }
        } else {
          await openAndroidBackgroundAlarmSettings('auto');
        }
      }
      window.setTimeout(() => {
        void refreshAndroidPermissions();
      }, 900);
    } finally {
      setIsRequestingPerms(false);
    }
  };

  const handleSelectCustomWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP...).');
      return;
    }

    setUploadError('');
    setIsProcessingImage(true);
    try {
      const compressedDataUrl = await compressWallpaperImage(file, 1920);
      onChangeBackground({
        ...backgroundConfig,
        mode: 'custom',
        customImage: compressedDataUrl
      });
      onShowToast?.('Đã cập nhật hình nền cá nhân');
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh. Vui lòng thử ảnh khác.'
      );
    } finally {
      setIsProcessingImage(false);
    }
  };

  const hasActiveWallpaper =
    backgroundConfig.mode === 'preset' ||
    (backgroundConfig.mode === 'custom' && !!backgroundConfig.customImage);

  return (
    <div className="w-full max-w-3xl flex flex-col gap-5">
      {/* Hidden Personal Wallpaper File Input */}
      <input
        ref={wallpaperInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleSelectCustomWallpaper}
      />

      {/* Identity Block + Preferred Salutation */}
      <section
        aria-label="Tài khoản nhân viên"
        className="soft-glass-card rounded-[18px] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center gap-3">
          {currentUser?.photoURL ? (
            <img
              src={currentUser.photoURL}
              alt={currentUser.displayName || 'Tài khoản'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
            />
          ) : (
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                person
              </span>
            </span>
          )}

          <div className="min-w-0 flex-1">
            <h1 className="text-[15px] font-semibold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
              {currentUser ? currentUser.displayName || 'Tài khoản Google' : 'Chưa đăng nhập'}
            </h1>
            <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {currentUser ? currentUser.email : 'Đăng nhập để đồng bộ Firebase'}
            </p>
          </div>

          {currentUser ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[11px] font-medium shrink-0">
              Google
            </span>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className="px-3.5 py-1.5 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-medium hover:opacity-95 shrink-0 cursor-pointer"
            >
              Đăng nhập
            </button>
          )}
        </div>

        {onSavePreferredName && (
          <div className="pt-3 border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface">
                    Tên xưng hô:
                  </span>
                  <span className="text-[13px] font-semibold text-light-primary dark:text-dark-primary truncate">
                    {resolveEffectiveSalutation(preferredName, currentUser?.displayName) || 'Bạn'}
                  </span>
                  {!preferredName && currentUser?.displayName && (
                    <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      (mặc định)
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Dùng cho lời chào mỗi ngày, giọng đọc và Trợ lý mini
                </p>
              </div>

              {!isEditingPreferredName && (
                <button
                  type="button"
                  onClick={() => {
                    setPreferredNameDraft(preferredName);
                    setIsEditingPreferredName(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] bg-light-surface-variant/85 dark:bg-dark-surface-variant/85 text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    edit
                  </span>
                  Sửa
                </button>
              )}
            </div>

            {isEditingPreferredName && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSavePreferredName(preferredNameDraft.trim().slice(0, 40));
                  setIsEditingPreferredName(false);
                }}
                className="flex items-center gap-2 flex-wrap pt-0.5"
              >
                <input
                  type="text"
                  value={preferredNameDraft}
                  onChange={(e) => setPreferredNameDraft(e.target.value)}
                  maxLength={40}
                  autoFocus
                  placeholder="VD: Anh Hùng, Sếp Hùng, Hùng..."
                  aria-label="Nhập tên xưng hô mong muốn"
                  className="h-9 min-w-[170px] flex-1 px-3 rounded-[10px] bg-light-surface/90 dark:bg-dark-surface/90 border border-light-outline-variant dark:border-dark-outline-variant text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12.5px] font-medium hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer shrink-0"
                >
                  Lưu
                </button>
                {preferredName && (
                  <button
                    type="button"
                    onClick={() => {
                      onSavePreferredName('');
                      setPreferredNameDraft('');
                      setIsEditingPreferredName(false);
                    }}
                    className="h-9 px-2.5 rounded-[10px] bg-light-surface-variant/85 dark:bg-dark-surface-variant/85 text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer shrink-0"
                  >
                    Mặc định
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreferredNameDraft(preferredName);
                    setIsEditingPreferredName(false);
                  }}
                  className="h-9 px-2.5 rounded-[10px] text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant/70 dark:hover:bg-dark-surface-variant/70 transition-colors cursor-pointer shrink-0"
                >
                  Hủy
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Group 0: Hình nền giao diện (Curated Presets & Personal Photo) */}
      <section aria-labelledby="wallpaper-heading" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="wallpaper-heading"
            className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
          >
            Hình nền giao diện
          </h2>
          {hasActiveWallpaper && (
            <button
              type="button"
              onClick={() => {
                onChangeBackground({
                  ...backgroundConfig,
                  mode: 'default',
                  blur: DEFAULT_BACKGROUND_CONFIG.blur,
                  overlayOpacity: DEFAULT_BACKGROUND_CONFIG.overlayOpacity
                });
                onShowToast?.('Đã đặt lại hình nền mặc định');
              }}
              className="text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              Về mặc định
            </button>
          )}
        </div>

        <div className="soft-glass-card rounded-[18px] p-3.5 flex flex-col gap-3.5">
          {/* Preset & Personal Photo Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* Tile 1: Mặc định */}
            <button
              type="button"
              onClick={() =>
                onChangeBackground({
                  ...backgroundConfig,
                  mode: 'default'
                })
              }
              className={`group relative aspect-[16/10] rounded-[11px] overflow-hidden border text-left transition-all duration-150 cursor-pointer ${
                backgroundConfig.mode === 'default'
                  ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary/30 dark:ring-dark-primary/35'
                  : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60'
              }`}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-[#F8F9FB] via-[#EEF2F7] to-[#E5E9F0] dark:from-[#0F1117] dark:via-[#161A24] dark:to-[#1F2433]" />
              <div className="relative h-full w-full p-2 flex flex-col justify-between">
                <div className="flex justify-end">
                  {backgroundConfig.mode === 'default' && (
                    <span className="w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shadow-xs">
                      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M3.2 8.4L6.4 11.6L12.8 4.8"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  )}
                </div>
                <span className="text-[11.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                  Mặc định
                </span>
              </div>
            </button>

            {/* Built-in Presets (Photos + Soft Gradients) */}
            {BACKGROUND_PRESETS.map((preset) => {
              const isSelected =
                backgroundConfig.mode === 'preset' && backgroundConfig.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangeBackground({
                      ...backgroundConfig,
                      mode: 'preset',
                      presetId: preset.id
                    })
                  }
                  className={`group relative aspect-[16/10] rounded-[11px] overflow-hidden border text-left transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary/30 dark:ring-dark-primary/35'
                      : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60'
                  }`}
                  style={{
                    backgroundImage:
                      preset.kind === 'gradient'
                        ? isDark
                          ? preset.darkGradient || preset.fallbackGradient
                          : preset.lightGradient || preset.fallbackGradient
                        : preset.fallbackGradient
                  }}
                >
                  {preset.kind === 'image' && preset.imageUrl && (
                    <img
                      src={preset.imageUrl}
                      alt={preset.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-9 ${
                      preset.kind === 'image'
                        ? 'bg-gradient-to-t from-black/65 via-black/25 to-transparent'
                        : isDark
                        ? 'bg-gradient-to-t from-black/50 to-transparent'
                        : 'bg-gradient-to-t from-white/75 to-transparent'
                    }`}
                  />
                  <div className="relative h-full w-full p-2 flex flex-col justify-between">
                    <div className="flex justify-end">
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shadow-sm">
                          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M3.2 8.4L6.4 11.6L12.8 4.8"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11.5px] font-semibold truncate ${
                        preset.kind === 'image'
                          ? 'text-white drop-shadow-xs'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {preset.name}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Custom Personal Photo Tile (if already uploaded, lets user toggle directly) */}
            {backgroundConfig.customImage && (
              <button
                type="button"
                onClick={() =>
                  onChangeBackground({
                    ...backgroundConfig,
                    mode: 'custom'
                  })
                }
                className={`group relative aspect-[16/10] rounded-[11px] overflow-hidden border text-left transition-all duration-150 cursor-pointer ${
                  backgroundConfig.mode === 'custom'
                    ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary/30 dark:ring-dark-primary/35'
                    : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60'
                }`}
              >
                <img
                  src={backgroundConfig.customImage}
                  alt="Ảnh cá nhân"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
                />
                <div className="relative h-full w-full p-2 flex flex-col justify-between">
                  <div className="flex justify-end">
                    {backgroundConfig.mode === 'custom' && (
                      <span className="w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shadow-sm">
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path
                            d="M3.2 8.4L6.4 11.6L12.8 4.8"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    )}
                  </div>
                  <span className="text-[11.5px] font-semibold text-white truncate drop-shadow-xs">
                    Ảnh cá nhân
                  </span>
                </div>
              </button>
            )}
          </div>

          {/* Upload / Replace / Remove Personal Photo Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              disabled={isProcessingImage}
              onClick={() => wallpaperInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] bg-[#EEF4FF] hover:bg-[#E0ECFF] text-[#2563EB] border border-[#D4E4FF] dark:bg-[#1C2D4A] dark:hover:bg-[#243A5E] dark:text-[#93C5FD] dark:border-[#60A5FA]/25 text-[12.5px] font-semibold active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {isProcessingImage ? 'hourglass_top' : 'add_photo_alternate'}
              </span>
              <span>
                {isProcessingImage
                  ? 'Đang xử lý ảnh...'
                  : backgroundConfig.customImage
                  ? 'Đổi ảnh cá nhân'
                  : 'Chọn ảnh cá nhân từ máy'}
              </span>
            </button>

            {backgroundConfig.customImage && (
              <button
                type="button"
                onClick={() => {
                  onChangeBackground({
                    ...backgroundConfig,
                    mode: backgroundConfig.mode === 'custom' ? 'default' : backgroundConfig.mode,
                    customImage: ''
                  });
                  onShowToast?.('Đã xóa ảnh nền cá nhân');
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[9px] text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-delete-red/8 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  delete_outline
                </span>
                <span>Xóa ảnh đã tải</span>
              </button>
            )}
          </div>

          {uploadError && (
            <p className="text-[12px] text-delete-red font-medium">{uploadError}</p>
          )}

          {/* Fine-tuning Sliders when a Wallpaper or Custom Photo is Active */}
          {hasActiveWallpaper && (
            <div className="pt-3 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    Làm mờ nền
                  </span>
                  <span className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {backgroundConfig.blur}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={16}
                  step={1}
                  value={backgroundConfig.blur}
                  onChange={(e) =>
                    onChangeBackground({
                      ...backgroundConfig,
                      blur: Number(e.target.value)
                    })
                  }
                  className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    Lớp phủ dễ đọc
                  </span>
                  <span className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {backgroundConfig.overlayOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={70}
                  step={2}
                  value={backgroundConfig.overlayOpacity}
                  onChange={(e) =>
                    onChangeBackground({
                      ...backgroundConfig,
                      overlayOpacity: Number(e.target.value)
                    })
                  }
                  className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Group 1: Giao diện & Thao tác */}
      <section aria-labelledby="pref-heading" className="flex flex-col gap-2">
        <h2
          id="pref-heading"
          className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
        >
          Giao diện &amp; Thao tác
        </h2>

        <div className="soft-glass-card rounded-[18px] overflow-hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {/* Dark Mode Toggle (Vibrant Day-Sky ↔ Starry-Night Lever Switch) */}
          <div className="p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {isDark ? 'dark_mode' : 'light_mode'}
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chế độ tối (Dark Mode)
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {isDark ? 'Đang bật giao diện đêm dịu mắt' : 'Đang bật giao diện sáng ban ngày'}
                </p>
              </div>
            </div>
            <ThemeSkySwitch isDark={isDark} onToggle={onToggleTheme} />
          </div>

          {/* Glass Style Selector: Standard Soft Glass vs. Apple Liquid Glass */}
          {onChangeGlassStyle && (
            <div className="p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary shrink-0">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      water_drop
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Phong cách kính
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {glassStyle === 'liquid'
                        ? 'Đang bật Kính lỏng Apple — trong suốt khúc xạ & viền pha lê'
                        : 'Đang bật Kính mờ chuẩn — mờ dịu, cân bằng dễ đọc'}
                    </p>
                  </div>
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label="Chọn phong cách kính giao diện"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {/* Option 1: Standard Soft Glass */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={glassStyle === 'soft'}
                  onClick={() => onChangeGlassStyle('soft')}
                  className={`group text-left rounded-[14px] p-2.5 border transition-all duration-150 cursor-pointer flex flex-col gap-2.5 ${
                    glassStyle === 'soft'
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/55 dark:bg-dark-primary-container/45 ring-1 ring-light-primary/35 dark:ring-dark-primary/35'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/40 dark:bg-dark-surface/40 hover:border-light-outline dark:hover:border-dark-outline'
                  }`}
                >
                  {/* Visual Preview Thumbnail: Soft Glass */}
                  <div
                    aria-hidden="true"
                    className={`relative h-[68px] w-full rounded-[10px] overflow-hidden flex items-center justify-center px-3 ${
                      isDark
                        ? 'bg-[#0B101B] bg-[radial-gradient(circle_at_20%_25%,rgba(59,130,246,0.34),transparent_55%),radial-gradient(circle_at_80%_75%,rgba(129,140,248,0.28),transparent_55%)]'
                        : 'bg-[#E8EFFA] bg-[radial-gradient(circle_at_20%_25%,rgba(147,197,253,0.62),transparent_58%),radial-gradient(circle_at_80%_75%,rgba(196,181,253,0.52),transparent_58%)]'
                    }`}
                  >
                    <div
                      className={`w-full h-10 rounded-[10px] px-2.5 flex items-center justify-between border backdrop-blur-md ${
                        isDark
                          ? 'bg-[#1A2133]/75 border-white/12 shadow-[0_6px_16px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'bg-white/80 border-white/85 shadow-[0_6px_16px_-6px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.95)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-5 h-5 rounded-md ${
                            isDark ? 'bg-sky-400/25 border border-sky-300/30' : 'bg-blue-500/15 border border-blue-500/25'
                          }`}
                        />
                        <div className="flex flex-col gap-1">
                          <span
                            className={`h-1.5 w-14 rounded-full ${
                              isDark ? 'bg-white/75' : 'bg-slate-800/70'
                            }`}
                          />
                          <span
                            className={`h-1 w-9 rounded-full ${
                              isDark ? 'bg-white/35' : 'bg-slate-500/45'
                            }`}
                          />
                        </div>
                      </div>
                      <span
                        className={`h-4 w-8 rounded-full ${
                          isDark ? 'bg-white/12' : 'bg-slate-900/8'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2.5 px-0.5">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Kính mờ chuẩn
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug mt-0.5">
                        Mờ dịu cân bằng, tập trung nội dung
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full border shrink-0 transition-colors ${
                        glassStyle === 'soft'
                          ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'border-light-outline dark:border-dark-outline bg-transparent'
                      }`}
                    >
                      {glassStyle === 'soft' && (
                        <svg
                          viewBox="0 0 12 12"
                          className="w-3 h-3 block"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M2.5 6.2 4.9 8.6 9.5 3.6" />
                        </svg>
                      )}
                    </span>
                  </div>
                </button>

                {/* Option 2: Apple Liquid Glass */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={glassStyle === 'liquid'}
                  onClick={() => onChangeGlassStyle('liquid')}
                  className={`group text-left rounded-[14px] p-2.5 border transition-all duration-150 cursor-pointer flex flex-col gap-2.5 ${
                    glassStyle === 'liquid'
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/55 dark:bg-dark-primary-container/45 ring-1 ring-light-primary/35 dark:ring-dark-primary/35'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/40 dark:bg-dark-surface/40 hover:border-light-outline dark:hover:border-dark-outline'
                  }`}
                >
                  {/* Visual Preview Thumbnail: Apple Liquid Glass */}
                  <div
                    aria-hidden="true"
                    className={`relative h-[68px] w-full rounded-[10px] overflow-hidden flex items-center justify-center px-3 ${
                      isDark
                        ? 'bg-[#050B18] bg-[radial-gradient(circle_at_15%_20%,rgba(56,189,248,0.75),transparent_48%),radial-gradient(circle_at_85%_20%,rgba(168,85,247,0.68),transparent_48%),radial-gradient(circle_at_60%_90%,rgba(20,184,166,0.60),transparent_52%)]'
                        : 'bg-[#D6E7FB] bg-[radial-gradient(circle_at_15%_20%,rgba(56,189,248,0.85),transparent_52%),radial-gradient(circle_at_85%_20%,rgba(167,139,250,0.78),transparent_52%),radial-gradient(circle_at_55%_90%,rgba(45,212,191,0.72),transparent_54%)]'
                    }`}
                  >
                    <div
                      className={`w-full h-10 rounded-full px-2.5 flex items-center justify-between border backdrop-blur-md backdrop-saturate-200 ${
                        isDark
                          ? 'bg-gradient-to-br from-white/24 via-slate-900/28 to-sky-300/18 border-white/35 shadow-[0_10px_24px_-6px_rgba(0,0,0,0.75),inset_0_1.5px_1.5px_rgba(255,255,255,0.52),inset_0_-1.5px_3px_rgba(96,165,250,0.32)]'
                          : 'bg-gradient-to-br from-white/62 via-white/22 to-sky-100/42 border-white/85 shadow-[0_10px_22px_-6px_rgba(15,23,42,0.22),inset_0_2px_1.5px_rgba(255,255,255,1),inset_0_-1.5px_3px_rgba(125,211,252,0.42)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-5 h-5 rounded-full border ${
                            isDark
                              ? 'bg-gradient-to-br from-white/40 to-sky-400/40 border-white/50 shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)]'
                              : 'bg-gradient-to-br from-white/95 to-sky-200/70 border-white shadow-[inset_0_1px_1px_rgba(255,255,255,1)]'
                          }`}
                        />
                        <div className="flex flex-col gap-1">
                          <span
                            className={`h-1.5 w-14 rounded-full ${
                              isDark ? 'bg-white/90' : 'bg-slate-900/80'
                            }`}
                          />
                          <span
                            className={`h-1 w-9 rounded-full ${
                              isDark ? 'bg-white/50' : 'bg-slate-700/55'
                            }`}
                          />
                        </div>
                      </div>
                      <span
                        className={`h-5 w-9 rounded-full border ${
                          isDark
                            ? 'bg-white/22 border-white/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.55)]'
                            : 'bg-white/75 border-white shadow-[inset_0_1px_1px_rgba(255,255,255,1)]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2.5 px-0.5">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Kính lỏng Apple
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug mt-0.5">
                        Trong suốt khúc xạ, viền sáng pha lê iOS 26
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full border shrink-0 transition-colors ${
                        glassStyle === 'liquid'
                          ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'border-light-outline dark:border-dark-outline bg-transparent'
                      }`}
                    >
                      {glassStyle === 'liquid' && (
                        <svg
                          viewBox="0 0 12 12"
                          className="w-3 h-3 block"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M2.5 6.2 4.9 8.6 9.5 3.6" />
                        </svg>
                      )}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Fullscreen Mode Toggle (shown on web browsers supporting Fullscreen API) */}
          {onToggleFullscreen &&
            runtimeLabel !== 'Android APK' &&
            typeof document !== 'undefined' &&
            Boolean(
              document.fullscreenEnabled ||
                (document as Document & { webkitFullscreenEnabled?: boolean })
                  .webkitFullscreenEnabled
            ) && (
              <div className="p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Hiển thị toàn màn hình
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {isFullscreen ? 'Đang mở rộng tối đa không gian làm việc' : 'Mở rộng hết màn hình trình duyệt'}
                    </p>
                  </div>
                </div>
                <FullscreenSwitch isFullscreen={isFullscreen} onToggle={onToggleFullscreen} />
              </div>
            )}

          {/* Open in New Tab Toggle */}
          <div className="p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  open_in_new
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Mở liên kết trong tab mới
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Giữ nguyên danh sách ToolHub ở nền
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={openInNewTab}
              aria-label="Mở liên kết trong tab mới"
              onClick={onToggleOpenInNewTab}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                openInNewTab
                  ? 'bg-light-primary dark:bg-dark-primary justify-end'
                  : 'bg-light-outline dark:bg-dark-outline justify-start'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full shadow-sm ${
                  openInNewTab
                    ? 'bg-light-on-primary dark:bg-dark-on-primary'
                    : 'bg-light-surface dark:bg-dark-surface'
                }`}
              />
            </button>
          </div>

          {/* Haptic Feedback Toggle */}
          <div className="p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  vibration
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Rung phản hồi khi chạm
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Hỗ trợ thao tác một tay nhanh
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hapticEnabled}
              aria-label="Rung phản hồi khi chạm"
              onClick={onToggleHaptic}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                hapticEnabled
                  ? 'bg-light-primary dark:bg-dark-primary justify-end'
                  : 'bg-light-outline dark:bg-dark-outline justify-start'
              }`}
            >
                <span
                  className={`w-5 h-5 rounded-full shadow-sm ${
                    hapticEnabled
                      ? 'bg-light-on-primary dark:bg-dark-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface'
                  }`}
                />
              </button>
            </div>

          {/* Welcome Voice Greeting on Launch Toggle */}
          {onToggleWelcomeVoice && (
            <div className="p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    record_voice_over
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Phát lời chào khi mở app
                  </p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Tự động đọc câu chào &amp; câu nói truyền cảm hứng
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={welcomeVoiceEnabled}
                aria-label="Phát lời chào khi mở app"
                onClick={onToggleWelcomeVoice}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                  welcomeVoiceEnabled
                    ? 'bg-light-primary dark:bg-dark-primary justify-end'
                    : 'bg-light-outline dark:bg-dark-outline justify-start'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full shadow-sm ${
                    welcomeVoiceEnabled
                      ? 'bg-light-on-primary dark:bg-dark-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface'
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Group 2: Ứng dụng PWA & Quản lý */}
      <section aria-labelledby="pwa-heading" className="flex flex-col gap-2">
        <h2
          id="pwa-heading"
          className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
        >
          Ứng dụng PWA
        </h2>

        <div className="soft-glass-card rounded-[18px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-hidden">
          <PWAInstallButton variant="settings" />

          <button
            type="button"
            onClick={onOpenStudy}
            className="w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  school
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Lịch học &amp; Sự kiện cá nhân
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                  {studyCount > 0 || eventsCount > 0
                    ? `${studyCount} buổi học · ${eventsCount} sự kiện cá nhân`
                    : 'Chưa có lịch học hay sự kiện nào'}
                </p>
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenFavorites}
            className="w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  favorite
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Liên kết yêu thích
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                  {pinnedCount > 0 ? `${pinnedCount} liên kết đã ghim` : 'Chưa có liên kết nào được ghim'}
                </p>
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenBackup}
            className="w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  cloud_done
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Sao lưu &amp; Đồng bộ dữ liệu
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Xuất / nhập file JSON &amp; đồng bộ Firebase
                </p>
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  folder
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Quản lý nhóm phân loại
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {categoryNamesPreview}
                </p>
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </button>

          <div className="px-3.5 py-3 flex items-center justify-between gap-3">
            <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Phiên bản ứng dụng
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              v{APP_VERSION} • {runtimeLabel}
            </span>
          </div>
        </div>
      </section>

      {/* Group 3: Ứng dụng Android (.APK), Thông báo & Tự động cập nhật */}
      <section aria-labelledby="android-update-heading" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="android-update-heading"
            className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
          >
            Ứng dụng Android (.APK) &amp; Cập nhật
          </h2>
          <span className="font-mono text-[11.5px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] tabular-nums">
            v{APP_VERSION}
          </span>
        </div>

        <div className="soft-glass-card rounded-[18px] p-4 flex flex-col gap-3.5">
          {/* Update Status & Check Button */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {appUpdateInfo?.hasUpdate
                  ? `Có bản mới v${appUpdateInfo.latestVersion} sẵn sàng!`
                  : pwaNeedRefresh
                  ? 'Có bản cập nhật giao diện mới'
                  : 'Kiểm tra cập nhật từ GitHub Releases'}
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {githubRepo
                  ? `Đang theo dõi kho: ${githubRepo}`
                  : 'Nhập tên kho GitHub (VD: ten-ban/toolhub) để tự động báo khi có APK mới.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {appUpdateInfo?.hasUpdate && appUpdateInfo.downloadUrl ? (
                onInstallApkUpdate && runtimeLabel === 'Android APK' ? (
                  <button
                    type="button"
                    disabled={isDownloadingApk}
                    onClick={() => onInstallApkUpdate(appUpdateInfo.downloadUrl!)}
                    className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 disabled:opacity-70 transition-opacity cursor-pointer"
                  >
                    <MinimalDownloadIcon size={15} downloading={isDownloadingApk} />
                    <span>
                      {isDownloadingApk
                        ? `Đang tải ${downloadProgress}%`
                        : `Cập nhật v${appUpdateInfo.latestVersion}`}
                    </span>
                  </button>
                ) : (
                  <a
                    href={appUpdateInfo.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <MinimalDownloadIcon size={15} />
                    <span>Tải APK v{appUpdateInfo.latestVersion}</span>
                  </a>
                )
              ) : pwaNeedRefresh && onApplyPwaUpdate ? (
                <button
                  type="button"
                  onClick={onApplyPwaUpdate}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>Cập nhật ngay</span>
                </button>
              ) : null}

              <button
                type="button"
                disabled={isCheckingUpdate}
                onClick={() => onCheckUpdate?.(repoInput)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-[#EEF4FF] hover:bg-[#E0ECFF] text-[#2563EB] border border-[#D4E4FF] dark:bg-[#1C2D4A] dark:hover:bg-[#243A5E] dark:text-[#93C5FD] dark:border-[#60A5FA]/25 text-[12px] font-semibold disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {isCheckingUpdate ? 'sync' : 'system_update'}
                </span>
                <span>{isCheckingUpdate ? 'Đang kiểm tra...' : 'Kiểm tra mới'}</span>
              </button>
            </div>
          </div>

          {/* GitHub Repository Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveGithubRepo?.(repoInput);
              if (repoInput.trim()) {
                onCheckUpdate?.(repoInput);
              }
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="GitHub repo (VD: hungboa/toolhub)"
              className="flex-1 min-w-0 bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-1.5 font-mono text-[12.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[12px] font-semibold hover:opacity-90 shrink-0 cursor-pointer"
            >
              Lưu repo
            </button>
          </form>

          {/* Native / System Notification Controls & Lock-screen Readiness */}
          <div className="pt-3 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Thông báo nhắc tự động (Android &amp; PWA)
                </p>
                <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nhắc báo cáo, việc cần làm, lịch học, sự kiện &amp; lịch làm việc trước 2 phút (kể cả khi khóa màn hình)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRequestNotificationPermission?.()}
                className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-[9px] text-[12px] font-semibold border transition-colors cursor-pointer ${
                  browserNotifyEnabled
                    ? 'bg-sync-green/12 text-sync-green border-sync-green/30'
                    : 'bg-[#EEF4FF] text-[#2563EB] border-[#D4E4FF] dark:bg-[#1C2D4A] dark:text-[#93C5FD] dark:border-[#60A5FA]/25'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {browserNotifyEnabled ? 'notifications_active' : 'notifications'}
                </span>
                <span>{browserNotifyEnabled ? 'Đã bật thông báo' : 'Cấp quyền thông báo'}</span>
              </button>
            </div>

            {isAndroidApk && (() => {
              const permItems: Array<{
                key: string;
                icon: string;
                label: string;
                desc: string;
                granted: boolean;
                action: () => void;
                actionLabel: string;
              }> = [
                {
                  key: 'notifications',
                  icon: 'notifications_active',
                  label: 'Thông báo',
                  desc: 'Nhắc lịch làm, việc cần làm, sự kiện và báo cáo',
                  granted: androidPerms ? androidPerms.notifications : browserNotifyEnabled,
                  action: () => {
                    void requestAndroidCorePermissions().then((n) => {
                      if (n === 0) void openAndroidBackgroundAlarmSettings('notifications');
                      window.setTimeout(() => void refreshAndroidPermissions(), 800);
                    });
                  },
                  actionLabel: 'Bật'
                },
                {
                  key: 'microphone',
                  icon: 'mic',
                  label: 'Micro (Giọng nói)',
                  desc: 'Nói chuyện trực tiếp với Trợ lý mini AI',
                  granted: Boolean(androidPerms?.microphone),
                  action: () => {
                    void requestAndroidCorePermissions().then((n) => {
                      if (n === 0) void openAndroidBackgroundAlarmSettings('app_settings');
                      window.setTimeout(() => void refreshAndroidPermissions(), 800);
                    });
                  },
                  actionLabel: 'Cấp quyền'
                },
                {
                  key: 'location',
                  icon: 'my_location',
                  label: 'Vị trí (GPS)',
                  desc: 'Tự động cập nhật thời tiết nơi bạn đang ở',
                  granted: Boolean(androidPerms?.location),
                  action: () => {
                    void requestAndroidCorePermissions().then((n) => {
                      if (n === 0) void openAndroidBackgroundAlarmSettings('app_settings');
                      window.setTimeout(() => void refreshAndroidPermissions(), 800);
                    });
                  },
                  actionLabel: 'Cấp quyền'
                },
                {
                  key: 'battery',
                  icon: 'battery_charging_full',
                  label: 'Chạy nền không tối ưu pin',
                  desc: 'Chuông nhắc lịch kêu ổn định khi khóa màn hình',
                  granted: Boolean(
                    androidPerms?.ignoringBatteryOptimizations ??
                      bgAlarmStatus?.ignoringBatteryOptimizations
                  ),
                  action: () => void openAndroidBackgroundAlarmSettings('battery'),
                  actionLabel: 'Bật'
                },
                {
                  key: 'exact_alarm',
                  icon: 'alarm',
                  label: 'Báo thức chính xác',
                  desc: 'Hẹn giờ đọc giọng nói và nhắc việc đúng phút',
                  granted: Boolean(androidPerms?.exactAlarm ?? bgAlarmStatus?.exactAlarmAllowed),
                  action: () => void openAndroidBackgroundAlarmSettings('exact_alarm'),
                  actionLabel: 'Bật'
                },
                {
                  key: 'install_packages',
                  icon: 'system_update',
                  label: 'Cài đặt cập nhật APK',
                  desc: 'Cho phép cập nhật ToolHub bản mới ngay trong app',
                  granted: Boolean(androidPerms?.installPackages),
                  action: () => void openAndroidBackgroundAlarmSettings('install_packages'),
                  actionLabel: 'Bật'
                }
              ];

              const grantedCount = permItems.filter((item) => item.granted).length;
              const allGranted = grantedCount === permItems.length;

              return (
                <div className="p-3 rounded-[14px] bg-light-background/75 dark:bg-dark-background/60 border border-light-outline-variant/75 dark:border-dark-outline-variant/75 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-light-on-surface dark:text-dark-on-surface">
                        Quyền ứng dụng Android ({grantedCount}/{permItems.length})
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        {allGranted
                          ? 'Đã cấp đủ tất cả quyền cần thiết để app hoạt động trọn vẹn'
                          : 'Cấp đủ quyền để Micro, Thời tiết, Nhắc lịch chạy nền và Cập nhật hoạt động ổn định'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isRequestingPerms}
                      onClick={() => void handleRequestAllAndroidPermissions()}
                      className={`inline-flex items-center gap-1 h-8 px-3 rounded-[10px] text-[12px] font-semibold border shrink-0 transition-colors cursor-pointer ${
                        allGranted
                          ? 'bg-sync-green/12 text-sync-green border-sync-green/30'
                          : 'bg-[#2563EB] text-white border-[#2563EB] hover:bg-[#1D4ED8]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {allGranted ? 'verified_user' : 'shield_person'}
                      </span>
                      <span>{allGranted ? 'Mở cài đặt quyền' : 'Xin đủ quyền ngay'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {permItems.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] bg-light-surface/85 dark:bg-dark-surface/75 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`material-symbols-outlined text-[17px] shrink-0 ${
                              item.granted
                                ? 'text-sync-green'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                            aria-hidden="true"
                          >
                            {item.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                              {item.label}
                            </p>
                            <p className="text-[10.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {item.desc}
                            </p>
                          </div>
                        </div>

                        {item.granted ? (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sync-green shrink-0">
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              check_circle
                            </span>
                            <span>Đã cấp</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={item.action}
                            className="h-7 px-2.5 rounded-[8px] text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 shrink-0 cursor-pointer hover:bg-amber-500/25 transition-colors"
                          >
                            {item.actionLabel}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {onTestNotification && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
                  Thử chuông:
                </span>
                <button
                  type="button"
                  onClick={() => onTestNotification('hourly')}
                  className="h-7 px-2.5 rounded-[8px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 transition-colors cursor-pointer"
                >
                  Báo cáo giờ
                </button>
                <button
                  type="button"
                  onClick={() => onTestNotification('shift')}
                  className="h-7 px-2.5 rounded-[8px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 transition-colors cursor-pointer"
                >
                  Giao ca
                </button>
                <button
                  type="button"
                  onClick={() => onTestNotification('task')}
                  className="h-7 px-2.5 rounded-[8px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 transition-colors cursor-pointer"
                >
                  Việc làm
                </button>
                <button
                  type="button"
                  onClick={() => onTestNotification('study')}
                  className="h-7 px-2.5 rounded-[8px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 transition-colors cursor-pointer"
                >
                  Lịch học
                </button>
                <button
                  type="button"
                  onClick={() => onTestNotification('event')}
                  className="h-7 px-2.5 rounded-[8px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 transition-colors cursor-pointer"
                >
                  Sự kiện
                </button>
                <button
                  type="button"
                  onClick={() => onTestNotification('work_shift')}
                  className="h-7 px-2.5 rounded-[8px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 transition-colors cursor-pointer"
                >
                  Lịch làm
                </button>
              </div>
            )}
          </div>

          {/* Expandable GitHub Auto-APK Guide */}
          <div className="pt-2 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80">
            <button
              type="button"
              onClick={() => setShowApkGuide((prev) => !prev)}
              className="w-full flex items-center justify-between text-[12px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] cursor-pointer"
            >
              <span>Hướng dẫn tự động đẩy Git &amp; xuất file .APK</span>
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {showApkGuide ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {showApkGuide && (
              <ol className="mt-2.5 space-y-1.5 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed list-decimal pl-4">
                <li>
                  Tải mã nguồn dự án và đẩy lên kho GitHub của bạn (workflow GitHub Actions đã được cài sẵn).
                </li>
                <li>
                  Mỗi khi sửa code, chỉ cần chạy lệnh{' '}
                  <code className="px-1.5 py-0.5 rounded bg-light-background dark:bg-dark-background font-mono text-[11.5px] text-light-on-surface dark:text-dark-on-surface">
                    npm run release
                  </code>{' '}
                  để tự động tăng phiên bản, commit và đẩy lên GitHub.
                </li>
                <li>
                  GitHub Actions sẽ tự động biên dịch file <strong className="text-light-on-surface dark:text-dark-on-surface">ToolHub-vX.Y.Z.apk</strong> và tạo bản Release mới.
                </li>
                <li>
                  Điện thoại cài bản APK sẽ tự động hiện thông báo có phiên bản mới để bấm tải về và cài đè ngay.
                </li>
              </ol>
            )}
          </div>
        </div>
      </section>

      {/* Isolated Destructive Actions */}
      <div className="flex flex-col gap-2.5 pt-1 pb-2">
        {toolsCount > 0 && (
          <button
            type="button"
            onClick={onRequestClearAll}
            className="soft-glass-card w-full py-3 rounded-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:border-delete-red/40 flex items-center justify-center gap-1.5 text-[13px] font-medium transition-colors duration-150 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              delete_sweep
            </span>
            <span>Xóa sạch toàn bộ liên kết ({toolsCount})</span>
          </button>
        )}

        {currentUser && (
          <button
            type="button"
            onClick={onLogout}
            className="soft-glass-card w-full py-3 rounded-[16px] text-delete-red flex items-center justify-center gap-1.5 text-[13px] font-medium hover:bg-white/40 dark:hover:bg-white/[0.06] transition-colors duration-150 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            <span>Đăng xuất tài khoản</span>
          </button>
        )}
      </div>
    </div>
  );
};
