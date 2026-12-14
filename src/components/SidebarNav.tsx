import React from 'react';
import { User } from 'firebase/auth';
import { AppTab } from './HeaderBar';
import { PWAInstallButton } from './PWAInstallButton';
import {
  AnimatedBoltIcon,
  AnimatedNavIcon,
  AnimatedThemeIcon,
  AnimatedPlusIcon
} from './AnimatedIcons';

interface SidebarNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenAddModal: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  currentUser: User | null;
  onLogin: () => void;
  isSyncing?: boolean;
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  toolsCount?: number;
  pinnedCount?: number;
  pendingTasksCount?: number;
  studyCount?: number;
  eventsCount?: number;
  hasScheduleConflict?: boolean;
  hasActiveReminder?: boolean;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  collapsed,
  onToggleCollapse,
  onOpenAddModal,
  isDark,
  onToggleTheme,
  currentUser,
  onLogin,
  isSyncing = false,
  currentTab,
  onSelectTab,
  toolsCount = 0,
  pinnedCount = 0,
  pendingTasksCount = 0,
  studyCount = 0,
  eventsCount = 0,
  hasScheduleConflict = false,
  hasActiveReminder = false
}) => {
  const workspaceItems: {
    id: Exclude<AppTab, 'backup' | 'settings'>;
    label: string;
    badge?: number;
    alert?: boolean;
    alertTone?: 'amber' | 'red';
  }[] = [
    { id: 'tools', label: 'Tất cả liên kết', badge: toolsCount },
    { id: 'dashboard', label: 'Tổng quan', badge: pendingTasksCount },
    {
      id: 'study',
      label: 'Lịch học & Sự kiện',
      badge: studyCount + eventsCount,
      alert: hasScheduleConflict,
      alertTone: 'red'
    },
    { id: 'reports', label: 'Báo cáo nhanh', alert: hasActiveReminder, alertTone: 'amber' },
    { id: 'pinned', label: 'Yêu thích', badge: pinnedCount }
  ];

  const isSettingsActive = currentTab === 'settings' || currentTab === 'backup';

  return (
    <aside
      aria-label="Thanh điều hướng chính"
      className={`hidden md:flex flex-col sticky top-0 h-screen shrink-0 bg-light-surface dark:bg-dark-surface border-r border-light-outline-variant dark:border-dark-outline-variant transition-[width] duration-200 ease-out select-none z-30 ${
        collapsed ? 'w-[74px]' : 'w-[248px]'
      }`}
    >
      {/* Top Brand Row + Collapse Button */}
      <div
        className={`h-[62px] flex items-center border-b border-light-outline-variant/80 dark:border-dark-outline-variant/80 shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4 gap-2'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectTab('tools')}
          title="ToolHub"
          className={`flex items-center gap-2.5 min-w-0 text-left cursor-pointer group ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <div className="w-8 h-8 rounded-[9px] bg-light-primary dark:bg-dark-primary flex items-center justify-center shrink-0 transition-transform duration-150 group-active:scale-95">
            <AnimatedBoltIcon size={20} />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface leading-none truncate">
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
                    ? 'Đang đồng bộ'
                    : 'Đã đồng bộ'}
                </span>
              </div>
            </div>
          )}
        </button>

        {/* Compact edge chevron toggle (< / >) */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          className="absolute top-[19px] -right-3 w-6 h-6 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-[#0B57D0] dark:hover:text-[#8EC0FF] hover:border-[#C7DDFC] dark:hover:border-[#2C4978] hover:bg-[#E8F1FF] dark:hover:bg-[#1B2E4E] shadow-[0_1px_3px_rgba(15,23,42,0.08)] flex items-center justify-center transition-all duration-150 cursor-pointer z-40"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            className={`transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
            aria-hidden="true"
          >
            <path
              d="M9.75 3.75L5.5 8L9.75 12.25"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Quick Action CTA: Thêm liên kết */}
      <div className={`pt-3.5 pb-2 shrink-0 ${collapsed ? 'px-3' : 'px-3.5'}`}>
        <button
          type="button"
          onClick={onOpenAddModal}
          title={collapsed ? 'Thêm liên kết mới' : undefined}
          aria-label="Thêm liên kết mới"
          className={`group w-full flex items-center rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] font-semibold active:scale-[0.98] transition-all duration-150 cursor-pointer ${
            collapsed
              ? 'h-10 justify-center px-0'
              : 'h-9 justify-start gap-2.5 px-2.5 text-[13px]'
          }`}
        >
          <span
            className={`rounded-[6px] bg-[#0B57D0]/12 dark:bg-[#8EC0FF]/18 flex items-center justify-center shrink-0 ${
              collapsed ? 'w-6 h-6' : 'w-5 h-5'
            }`}
            aria-hidden="true"
          >
            <AnimatedPlusIcon size={collapsed ? 14 : 13} />
          </span>
          {!collapsed && <span className="truncate">Thêm liên kết</span>}
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <nav
        aria-label="Danh mục trang"
        className={`flex-1 overflow-y-auto no-scrollbar py-2 flex flex-col gap-1 ${
          collapsed ? 'px-2.5' : 'px-3'
        }`}
      >
        {!collapsed && (
          <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/80">
            Không gian làm việc
          </div>
        )}

        {workspaceItems.map((item) => {
          const active = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              className={`relative w-full flex items-center rounded-[10px] transition-colors duration-150 cursor-pointer ${
                collapsed ? 'h-10 justify-center px-0' : 'h-10 justify-between px-2.5 gap-2.5'
              } ${
                active
                  ? 'bg-[#EBF3FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/70 font-medium'
              }`}
            >
              {active && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#0B57D0] dark:bg-[#8EC0FF]"
                  aria-hidden="true"
                />
              )}

              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative flex items-center justify-center shrink-0">
                  <AnimatedNavIcon kind={item.id} active={active} size={21} />
                  {collapsed && item.alert && (
                    <span
                      className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-light-surface dark:ring-dark-surface ${
                        item.alertTone === 'red' ? 'bg-delete-red' : 'bg-pin-amber'
                      }`}
                      aria-label={item.alertTone === 'red' ? 'Có lịch bị trùng' : 'Đến giờ báo cáo'}
                    />
                  )}
                </div>
                {!collapsed && (
                  <span className="text-[13.5px] truncate">{item.label}</span>
                )}
              </div>

              {!collapsed && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.alert && (
                    <span
                      className={`w-2 h-2 rounded-full ${
                        item.alertTone === 'red' ? 'bg-delete-red' : 'bg-pin-amber'
                      }`}
                      aria-label={item.alertTone === 'red' ? 'Có lịch bị trùng' : 'Đến giờ báo cáo'}
                    />
                  )}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums flex items-center justify-center leading-none ${
                        active
                          ? 'bg-[#0B57D0]/12 dark:bg-[#8EC0FF]/18 text-[#0B57D0] dark:text-[#8EC0FF]'
                          : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}

        <div className="my-2 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80" />

        {!collapsed && (
          <div className="px-2.5 pt-0.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/80">
            Hệ thống
          </div>
        )}

        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          title={collapsed ? 'Cài đặt' : undefined}
          aria-current={isSettingsActive ? 'page' : undefined}
          className={`relative w-full flex items-center rounded-[10px] transition-colors duration-150 cursor-pointer ${
            collapsed ? 'h-10 justify-center px-0' : 'h-10 justify-start px-2.5 gap-2.5'
          } ${
            isSettingsActive
              ? 'bg-[#EBF3FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] font-semibold'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/70 font-medium'
          }`}
        >
          {isSettingsActive && (
            <span
              className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#0B57D0] dark:bg-[#8EC0FF]"
              aria-hidden="true"
            />
          )}
          <AnimatedNavIcon kind="settings" active={isSettingsActive} size={21} />
          {!collapsed && <span className="text-[13.5px] truncate">Cài đặt</span>}
        </button>

      </nav>

      {/* Bottom Utility Dock: PWA Install, Theme Toggle, Profile */}
      <div
        className={`border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 py-3 flex flex-col gap-2 shrink-0 ${
          collapsed ? 'px-2.5 items-center' : 'px-3'
        }`}
      >
        {!collapsed && <PWAInstallButton variant="header" className="w-full justify-center" />}

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
          aria-label={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
          className={`flex items-center rounded-[10px] bg-light-background/80 dark:bg-dark-background/70 border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer ${
            collapsed
              ? 'w-10 h-10 justify-center'
              : 'w-full h-9 px-2.5 justify-between text-[12.5px] font-medium'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <AnimatedThemeIcon isDark={isDark} size={17} />
            {!collapsed && (
              <span className="truncate">{isDark ? 'Chế độ sáng' : 'Chế độ tối'}</span>
            )}
          </span>
          {!collapsed && (
            <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isDark ? 'Tối' : 'Sáng'}
            </span>
          )}
        </button>

        {/* User Account / Google Sign-in */}
        {currentUser ? (
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            title={`${currentUser.displayName || currentUser.email} — Mở cài đặt`}
            className={`flex items-center rounded-[10px] hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/70 transition-colors cursor-pointer ${
              collapsed ? 'w-10 h-10 justify-center p-1' : 'w-full p-1.5 gap-2.5 text-left'
            }`}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant shrink-0 bg-light-primary-container dark:bg-dark-primary-container flex items-center justify-center">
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
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate leading-tight">
                  {currentUser.displayName || 'Tài khoản Google'}
                </p>
                <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate leading-tight mt-0.5">
                  {currentUser.email}
                </p>
              </div>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={onLogin}
            title="Đăng nhập Google"
            className={`flex items-center justify-center gap-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant border border-light-outline-variant dark:border-dark-outline-variant text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors cursor-pointer ${
              collapsed ? 'w-10 h-10' : 'w-full h-9 px-3'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            {!collapsed && <span>Đăng nhập</span>}
          </button>
        )}
      </div>
    </aside>
  );
};
