import React from 'react';
import { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';

export type AppTab = 'tools' | 'dashboard' | 'pinned' | 'reports' | 'backup' | 'settings';

interface HeaderBarProps {
  onOpenAddModal: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  currentUser: User | null;
  onLogin: () => void;
  isSyncing?: boolean;
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  pinnedCount?: number;
  pendingTasksCount?: number;
  hasActiveReminder?: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  onOpenAddModal,
  isDark,
  onToggleTheme,
  currentUser,
  onLogin,
  isSyncing = false,
  currentTab,
  onSelectTab,
  pinnedCount = 0,
  pendingTasksCount = 0,
  hasActiveReminder = false
}) => {
  const navItems: { id: AppTab; label: string; icon: string; badge?: number; alert?: boolean }[] = [
    { id: 'tools', label: 'Tất cả', icon: 'apps' },
    { id: 'dashboard', label: 'Tổng quan', icon: 'space_dashboard', badge: pendingTasksCount },
    { id: 'reports', label: 'Báo cáo', icon: 'assignment', alert: hasActiveReminder },
    { id: 'pinned', label: 'Yêu thích', icon: 'favorite', badge: pinnedCount },
    { id: 'settings', label: 'Cài đặt', icon: 'settings' }
  ];

  return (
    <header className="sticky top-0 z-30 w-full h-[52px] md:h-[58px] bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant transition-colors duration-150">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Brand + Live Firebase Sync Status */}
        <button
          type="button"
          onClick={() => onSelectTab('tools')}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer shrink-0 group"
        >
          <div className="w-8 h-8 rounded-[8px] bg-light-primary dark:bg-dark-primary flex items-center justify-center shrink-0 transition-transform duration-150 group-active:scale-95">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-primary dark:text-dark-on-primary"
              aria-hidden="true"
            >
              bolt
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface leading-none whitespace-nowrap">
              ToolHub
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  !currentUser
                    ? 'bg-light-outline dark:bg-dark-outline'
                    : isSyncing
                    ? 'bg-pin-amber'
                    : 'bg-sync-green'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate leading-none">
                {!currentUser
                  ? 'Chế độ cục bộ'
                  : isSyncing
                  ? 'Firebase • Đang đồng bộ'
                  : 'Firebase • Đã đồng bộ'}
              </span>
            </div>
          </div>
        </button>

        {/* Zone 2: Desktop Navigation Tabs */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-1"
        >
          {navItems.map((item) => {
            const active =
              currentTab === item.id || (item.id === 'settings' && currentTab === 'backup');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[13px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-medium'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[17px] ${active ? 'fill' : ''}`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="text-[11px] tabular-nums opacity-80">
                    ({item.badge})
                  </span>
                )}
                {item.alert && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-pin-amber shrink-0"
                    aria-label="Đến giờ báo cáo"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" className="hidden sm:inline-flex" />

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            title={isDark ? 'Chế độ sáng' : 'Chế độ tối'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-150 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          {currentUser ? (
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Tài khoản Google"
              title={`${currentUser.displayName || currentUser.email} — Mở cài đặt`}
              className="w-8 h-8 rounded-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant shrink-0 cursor-pointer bg-light-primary-container dark:bg-dark-primary-container flex items-center justify-center hover:border-light-primary dark:hover:border-dark-primary transition-colors"
            >
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'Tài khoản'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[12px] font-semibold text-light-on-primary-container dark:text-dark-on-primary-container">
                  {(currentUser.displayName || currentUser.email || 'U')[0].toUpperCase()}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span>Đăng nhập</span>
            </button>
          )}

          {/* Desktop Primary Add CTA */}
          <button
            type="button"
            onClick={onOpenAddModal}
            className="hidden md:inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">add</span>
            <span>Thêm liên kết</span>
          </button>
        </div>
      </div>
    </header>
  );
};
