import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BACKGROUND_PRESETS,
  BackgroundConfig,
  DEFAULT_BACKGROUND_CONFIG,
  compressWallpaperImage
} from '../utils/backgroundPresets';

interface SettingsViewProps {
  currentUser: User | null;
  onLogin: () => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  backgroundConfig: BackgroundConfig;
  onChangeBackground: (next: BackgroundConfig) => void;
  onShowToast?: (msg: string) => void;
  openInNewTab: boolean;
  onToggleOpenInNewTab: () => void;
  hapticEnabled: boolean;
  onToggleHaptic: () => void;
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
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  onLogin,
  onLogout,
  isDark,
  onToggleTheme,
  backgroundConfig,
  onChangeBackground,
  onShowToast,
  openInNewTab,
  onToggleOpenInNewTab,
  hapticEnabled,
  onToggleHaptic,
  categoryNamesPreview,
  onOpenCategoryManager,
  onOpenBackup,
  onOpenFavorites,
  onOpenStudy,
  pinnedCount,
  studyCount,
  eventsCount,
  toolsCount,
  onRequestClearAll
}) => {
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');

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

      {/* Identity Block */}
      <section
        aria-label="Tài khoản nhân viên"
        className="soft-glass-card rounded-[18px] p-4 flex items-center gap-3"
      >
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
          {/* Dark Mode Toggle */}
          <div className="p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  dark_mode
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chế độ tối (Dark Mode)
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Giảm chói khi làm việc buổi tối
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              aria-label="Bật chế độ tối"
              onClick={onToggleTheme}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                isDark
                  ? 'bg-light-primary dark:bg-dark-primary justify-end'
                  : 'bg-light-outline dark:bg-dark-outline justify-start'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full shadow-sm ${
                  isDark
                    ? 'bg-light-on-primary dark:bg-dark-on-primary'
                    : 'bg-light-surface dark:bg-dark-surface'
                }`}
              />
            </button>
          </div>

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
              v1.4.2 • PWA
            </span>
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
