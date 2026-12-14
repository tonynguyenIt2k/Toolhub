import React from 'react';
import { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  currentUser: User | null;
  onLogin: () => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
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
  return (
    <div className="w-full max-w-3xl flex flex-col gap-5">
      {/* Identity Block */}
      <section
        aria-label="Tài khoản nhân viên"
        className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex items-center gap-3"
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

      {/* Group 1: Giao diện & Thao tác */}
      <section aria-labelledby="pref-heading" className="flex flex-col gap-2">
        <h2
          id="pref-heading"
          className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
        >
          Giao diện &amp; Thao tác
        </h2>

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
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

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-hidden">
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
            className="w-full py-3 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:border-delete-red/40 flex items-center justify-center gap-1.5 text-[13px] font-medium transition-colors duration-150 cursor-pointer"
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
            className="w-full py-3 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-delete-red flex items-center justify-center gap-1.5 text-[13px] font-medium hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 cursor-pointer"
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
