import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AppTab } from './HeaderBar';
import { PWAInstallButton } from './PWAInstallButton';
import {
  AnimatedBoltIcon,
  AnimatedNavIcon,
  AnimatedPlusIcon
} from './AnimatedIcons';
import { ThemeSkySwitch, FullscreenSwitch } from './AnimatedControls';

interface SidebarNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenAddModal: () => void;
  onOpenGlobalSearch: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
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

interface DockItem {
  id: Exclude<AppTab, 'backup'>;
  label: string;
  badge?: number;
  alert?: boolean;
  alertTone?: 'amber' | 'red';
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  collapsed,
  onToggleCollapse,
  onOpenAddModal,
  onOpenGlobalSearch,
  isDark,
  onToggleTheme,
  isFullscreen = false,
  onToggleFullscreen,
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
  const [isHoverExpanded, setIsHoverExpanded] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const isExpanded = !collapsed || isHoverExpanded;
  const isFloatingOverlay = collapsed && isHoverExpanded;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (collapsed) {
      setIsHoverExpanded(true);
    }
  };

  const handleMouseLeave = () => {
    if (!collapsed) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setIsHoverExpanded(false);
      closeTimerRef.current = null;
    }, 110);
  };

  const collapseHoverImmediately = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsHoverExpanded(false);
  };

  // Upper 3 navigation buttons (above the center + button)
  const upperItems: DockItem[] = [
    { id: 'dashboard', label: 'Tổng quan', badge: pendingTasksCount },
    { id: 'tools', label: 'Tất cả liên kết', badge: toolsCount },
    {
      id: 'study',
      label: 'Lịch học & Sự kiện',
      badge: studyCount + eventsCount,
      alert: hasScheduleConflict,
      alertTone: 'red'
    }
  ];

  // Lower 3 navigation buttons (below the center + button)
  const lowerItems: DockItem[] = [
    { id: 'reports', label: 'Báo cáo nhanh', alert: hasActiveReminder, alertTone: 'amber' },
    { id: 'pinned', label: 'Yêu thích', badge: pinnedCount },
    { id: 'settings', label: 'Cài đặt' }
  ];

  const isItemActive = (id: DockItem['id']) => {
    if (id === 'settings') {
      return currentTab === 'settings' || currentTab === 'backup';
    }
    return currentTab === id;
  };

  const renderDockButton = (item: DockItem) => {
    const active = isItemActive(item.id);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
        className={`relative w-full h-[42px] flex items-center overflow-hidden transition-all duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 active:scale-[0.98] ${
          isExpanded ? 'rounded-[14px] pr-3' : 'rounded-full'
        } ${
          active
            ? 'soft-glass-active text-light-primary dark:text-[#93C5FD] font-semibold'
            : 'border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] font-medium'
        }`}
      >
        {/* Fixed-width icon rail so icons stay locked at exact X/Y while dock expands */}
        <div className="w-[42px] h-full shrink-0 flex items-center justify-center relative">
          <div className="relative flex items-center justify-center">
            <AnimatedNavIcon kind={item.id} active={active} size={21} />
            {!isExpanded && item.alert && (
              <span
                className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white/90 dark:ring-[#181E2C] ${
                  item.alertTone === 'red' ? 'bg-delete-red' : 'bg-pin-amber'
                }`}
                aria-label={item.alertTone === 'red' ? 'Có lịch bị trùng' : 'Đến giờ báo cáo'}
              />
            )}
            {!isExpanded && !item.alert && item.id === 'dashboard' && (item.badge ?? 0) > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[9px] font-bold tabular-nums flex items-center justify-center leading-none shadow-sm">
                {(item.badge ?? 0) > 9 ? '9+' : item.badge}
              </span>
            )}
          </div>
        </div>

        {/* Label + right count smoothly fade in as the dock glides open */}
        <div
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 transition-opacity duration-150 ${
            isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <span className="text-[13.5px] truncate whitespace-nowrap">{item.label}</span>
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
                className={`text-[11.5px] font-semibold tabular-nums leading-none ${
                  active
                    ? 'text-light-primary dark:text-[#93C5FD]'
                    : 'text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85'
                }`}
              >
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    /* Layout spacer stays fixed width when hover-expanding so page content never jumps */
    <div
      className={`hidden md:block shrink-0 sticky top-0 h-screen z-40 select-none transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[84px]' : 'w-[264px]'
      }`}
    >
      <aside
        aria-label="Thanh điều hướng dạng dock dọc"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`soft-glass-dock absolute left-3.5 top-1/2 -translate-y-1/2 flex flex-col max-h-[calc(100vh-28px)] py-3.5 px-[11px] transition-[width,border-radius,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isExpanded ? 'w-[244px] rounded-[28px]' : 'w-[66px] rounded-[33px]'
        } ${isFloatingOverlay ? 'z-50 shadow-2xl' : 'z-40'}`}
      >
        {/* Specular liquid top sheen overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-b from-white/45 via-transparent to-transparent dark:from-white/[0.08] dark:via-transparent dark:to-transparent"
        />

        {/* TOP CAP: Brand & Integrated Collapse/Pin Toggle + Global Search */}
        <div className="relative z-10 w-full flex flex-col gap-2 shrink-0">
          <div className="w-full h-[44px] flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              aria-label="ToolHub"
              className={`group flex-1 min-w-0 h-full flex items-center overflow-hidden cursor-pointer transition-all duration-150 active:scale-[0.98] ${
                isExpanded
                  ? 'rounded-[14px] pr-1.5 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                  : 'rounded-full'
              }`}
            >
              <div className="w-[44px] h-full shrink-0 flex items-center justify-center">
                <div className="w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary flex items-center justify-center shadow-[0_4px_12px_-3px_rgba(29,78,216,0.45),inset_0_1px_1px_rgba(255,255,255,0.45)]">
                  <AnimatedBoltIcon size={19} />
                </div>
              </div>
              <div
                className={`min-w-0 flex-1 text-left transition-opacity duration-150 ${
                  isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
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
            </button>

            {isExpanded && (
              <button
                type="button"
                onClick={() => {
                  collapseHoverImmediately();
                  onToggleCollapse();
                }}
                aria-label={collapsed ? 'Ghim mở rộng thanh bên' : 'Thu gọn thanh bên'}
                title={collapsed ? 'Ghim mở rộng thanh bên' : 'Thu gọn thanh bên'}
                className={`group/toggle w-8 h-8 rounded-[10px] shrink-0 flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                  collapsed
                    ? 'bg-light-primary/12 dark:bg-dark-primary/18 text-light-primary dark:text-[#93C5FD] hover:bg-light-primary/18 dark:hover:bg-dark-primary/25'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                }`}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="3.5" />
                  <path
                    d="M9.5 4v16"
                    className={`transition-transform duration-200 ${
                      collapsed
                        ? '-translate-x-[1px] group-hover/toggle:translate-x-[0.5px]'
                        : 'translate-x-0 group-hover/toggle:-translate-x-[1px]'
                    }`}
                  />
                  <path
                    d={collapsed ? 'M14 9.5L16.5 12L14 14.5' : 'M16 9.5L13.5 12L16 14.5'}
                    className={`transition-transform duration-200 ${
                      collapsed
                        ? 'group-hover/toggle:translate-x-[1px]'
                        : 'group-hover/toggle:-translate-x-[1px]'
                    }`}
                  />
                </svg>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              collapseHoverImmediately();
              onOpenGlobalSearch();
            }}
            aria-label="Tìm kiếm toàn app"
            className={`w-full h-[40px] rounded-full flex items-center overflow-hidden text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface bg-slate-900/[0.045] hover:bg-slate-900/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-900/[0.06] dark:border-white/[0.08] transition-all duration-150 cursor-pointer active:scale-[0.98] ${
              isExpanded ? 'pr-2.5' : ''
            }`}
          >
            <div className="w-[42px] h-full shrink-0 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                search
              </span>
            </div>
            <div
              className={`flex-1 min-w-0 flex items-center justify-between gap-2 transition-opacity duration-150 ${
                isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <span className="text-[12.5px] font-medium truncate whitespace-nowrap">
                Tìm toàn app...
              </span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-white/70 dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                Ctrl K
              </kbd>
            </div>
          </button>
        </div>

        {/* Hairline Liquid Divider */}
        <div
          aria-hidden="true"
          className="relative z-10 w-full h-px my-2.5 bg-gradient-to-r from-transparent via-slate-900/12 dark:via-white/14 to-transparent shrink-0"
        />

        {/* CENTER DOCK NAVIGATION: 3 Upper Buttons + CENTER (+) FAB + 3 Lower Buttons */}
        <nav
          aria-label="Danh mục trang"
          className="relative z-10 flex-1 w-full overflow-y-auto no-scrollbar flex flex-col gap-1"
        >
          {/* Upper 3 Buttons */}
          <div className="w-full flex flex-col gap-1">
            {upperItems.map(renderDockButton)}
          </div>

          {/* CENTER (+) QUICK-ADD ACTION BUTTON — Matches surrounding dock buttons */}
          <button
            type="button"
            onClick={() => {
              collapseHoverImmediately();
              onOpenAddModal();
            }}
            aria-label="Thêm nhanh"
            className={`relative w-full h-[42px] flex items-center overflow-hidden border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] font-medium transition-all duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 active:scale-[0.98] ${
              isExpanded ? 'rounded-[14px] pr-3' : 'rounded-full'
            }`}
          >
            <div className="w-[42px] h-full shrink-0 flex items-center justify-center">
              <AnimatedPlusIcon size={20} />
            </div>
            <div
              className={`flex-1 min-w-0 flex items-center justify-between gap-2 transition-opacity duration-150 ${
                isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <span className="text-[13.5px] truncate whitespace-nowrap">Thêm nhanh</span>
            </div>
          </button>

          {/* Lower 3 Buttons */}
          <div className="w-full flex flex-col gap-1">
            {lowerItems.map(renderDockButton)}
          </div>
        </nav>

        {/* Hairline Liquid Divider */}
        <div
          aria-hidden="true"
          className="relative z-10 w-full h-px my-2.5 bg-gradient-to-r from-transparent via-slate-900/12 dark:via-white/14 to-transparent shrink-0"
        />

        {/* BOTTOM CAP: Fullscreen, Theme Toggle & Account */}
        <div className="relative z-10 w-full flex flex-col gap-2 shrink-0">
          {isExpanded && <PWAInstallButton variant="header" className="w-full justify-center" />}

          {/* Fullscreen Lever Switch (Compact morphing icon when collapsed ↔ Sliding lever switch when expanded) */}
          {onToggleFullscreen &&
            (isExpanded ? (
              <div className="w-full h-[42px] pl-3.5 pr-2 rounded-full flex items-center justify-between gap-2 bg-slate-900/[0.04] hover:bg-slate-900/[0.065] dark:bg-white/[0.05] dark:hover:bg-white/[0.08] border border-slate-900/[0.05] dark:border-white/[0.07] transition-colors duration-150">
                <span
                  onClick={onToggleFullscreen}
                  className="flex-1 min-w-0 text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface truncate whitespace-nowrap cursor-pointer select-none"
                >
                  Toàn màn hình
                </span>
                <FullscreenSwitch
                  isFullscreen={isFullscreen}
                  onToggle={onToggleFullscreen}
                  size="sm"
                />
              </div>
            ) : (
              <div className="w-full h-[40px] flex items-center justify-center">
                <FullscreenSwitch
                  isFullscreen={isFullscreen}
                  onToggle={onToggleFullscreen}
                  compact
                />
              </div>
            ))}

          {/* Theme Sky Lever Switch (Compact sky orb when collapsed ↔ Day-Clouds / Night-Stars lever switch when expanded) */}
          {isExpanded ? (
            <div className="w-full h-[42px] pl-3.5 pr-2 rounded-full flex items-center justify-between gap-2 bg-slate-900/[0.04] hover:bg-slate-900/[0.065] dark:bg-white/[0.05] dark:hover:bg-white/[0.08] border border-slate-900/[0.05] dark:border-white/[0.07] transition-colors duration-150">
              <span
                onClick={onToggleTheme}
                className="flex-1 min-w-0 text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface truncate whitespace-nowrap cursor-pointer select-none"
              >
                {isDark ? 'Chế độ tối' : 'Chế độ sáng'}
              </span>
              <ThemeSkySwitch isDark={isDark} onToggle={onToggleTheme} size="sm" />
            </div>
          ) : (
            <div className="w-full h-[40px] flex items-center justify-center">
              <ThemeSkySwitch isDark={isDark} onToggle={onToggleTheme} compact />
            </div>
          )}

          {/* User Account / Google Sign-in */}
          {currentUser ? (
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Tài khoản và cài đặt"
              className={`w-full h-[44px] rounded-full flex items-center overflow-hidden hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                isExpanded ? 'pr-2.5' : ''
              }`}
            >
              <div className="w-[44px] h-full shrink-0 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-white/80 dark:border-white/20 shadow-sm bg-light-primary-container dark:bg-dark-primary-container flex items-center justify-center">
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
              </div>
              <div
                className={`min-w-0 flex-1 text-left transition-opacity duration-150 ${
                  isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate leading-tight">
                  {currentUser.displayName || 'Tài khoản Google'}
                </p>
                <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate leading-tight mt-0.5">
                  {currentUser.email}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                collapseHoverImmediately();
                onLogin();
              }}
              aria-label="Đăng nhập Google"
              className="w-full h-[40px] rounded-full flex items-center justify-center overflow-hidden bg-slate-900/[0.045] hover:bg-slate-900/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-900/[0.06] dark:border-white/[0.08] text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface transition-all duration-150 cursor-pointer active:scale-[0.98]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span
                className={`whitespace-nowrap overflow-hidden transition-all duration-200 ${
                  isExpanded ? 'max-w-[120px] ml-2 opacity-100' : 'max-w-0 ml-0 opacity-0'
                }`}
              >
                Đăng nhập
              </span>
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
