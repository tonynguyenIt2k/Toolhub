import React from 'react';
import { AppTab } from './HeaderBar';

interface BottomNavBarProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenAddModal: () => void;
  pendingTasksCount?: number;
  hasActiveReminder?: boolean;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  currentTab,
  onSelectTab,
  onOpenAddModal,
  pendingTasksCount = 0,
  hasActiveReminder = false
}) => {
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-2 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-md mx-auto grid grid-cols-5 items-center">
        {/* Tab 1: Tất cả */}
        <button
          type="button"
          onClick={() => onSelectTab('tools')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors duration-150 cursor-pointer ${
            currentTab === 'tools'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[22px] ${currentTab === 'tools' ? 'fill' : ''}`}
            aria-hidden="true"
          >
            apps
          </span>
          <span className="text-[11px] font-medium leading-[14px] whitespace-nowrap">Tất cả</span>
        </button>

        {/* Tab 2: Tổng quan (Việc cần làm & Lịch làm việc) */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className={`relative flex flex-col items-center justify-center gap-0.5 py-1 transition-colors duration-150 cursor-pointer ${
            currentTab === 'dashboard'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <div className="relative">
            <span
              className={`material-symbols-outlined text-[22px] ${currentTab === 'dashboard' ? 'fill' : ''}`}
              aria-hidden="true"
            >
              space_dashboard
            </span>
            {pendingTasksCount > 0 && (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[10px] font-semibold tabular-nums flex items-center justify-center leading-none">
                {pendingTasksCount > 99 ? '99+' : pendingTasksCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-medium leading-[14px] whitespace-nowrap">Tổng quan</span>
        </button>

        {/* Center FAB: + */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            aria-label="Thêm liên kết mới"
            onClick={onOpenAddModal}
            className="w-12 h-12 -mt-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-md flex items-center justify-center hover:opacity-95 active:scale-95 transition-transform duration-150 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              add
            </span>
          </button>
        </div>

        {/* Tab 3: Báo cáo nhanh */}
        <button
          type="button"
          onClick={() => onSelectTab('reports')}
          className={`relative flex flex-col items-center justify-center gap-0.5 py-1 transition-colors duration-150 cursor-pointer ${
            currentTab === 'reports'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <div className="relative">
            <span
              className={`material-symbols-outlined text-[22px] ${currentTab === 'reports' ? 'fill' : ''}`}
              aria-hidden="true"
            >
              assignment
            </span>
            {hasActiveReminder && (
              <span
                className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-pin-amber ring-2 ring-light-surface dark:ring-dark-surface"
                aria-label="Đến giờ báo cáo"
              />
            )}
          </div>
          <span className="text-[11px] font-medium leading-[14px] whitespace-nowrap">Báo cáo</span>
        </button>

        {/* Tab 4: Cài đặt (includes Yêu thích & Sao lưu shortcuts on mobile) */}
        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors duration-150 cursor-pointer ${
            currentTab === 'settings' || currentTab === 'backup' || currentTab === 'pinned'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[22px] ${
              currentTab === 'settings' || currentTab === 'backup' || currentTab === 'pinned'
                ? 'fill'
                : ''
            }`}
            aria-hidden="true"
          >
            settings
          </span>
          <span className="text-[11px] font-medium leading-[14px] whitespace-nowrap">Cài đặt</span>
        </button>
      </div>
    </nav>
  );
};
