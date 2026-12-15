import React from 'react';
import { User } from 'firebase/auth';
import { AnimatedBoltIcon } from './AnimatedIcons';

export type AppTab = 'tools' | 'dashboard' | 'study' | 'pinned' | 'reports' | 'backup' | 'settings';

interface HeaderBarProps {
  currentUser: User | null;
  isSyncing?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onOpenGlobalSearch: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  currentUser,
  isSyncing = false,
  onSelectTab,
  onOpenGlobalSearch,
  isFullscreen = false,
  onToggleFullscreen
}) => {
  return (
    <header className="md:hidden sticky top-0 z-30 w-full pt-[env(safe-area-inset-top,0px)] soft-glass-header transition-colors duration-150">
      <div className="w-full h-[54px] px-4 flex items-center justify-between gap-3">
        {/* Zone 1: Brand + Live Firebase Sync Status */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer shrink-0 group"
        >
          <div className="w-8 h-8 rounded-[9px] bg-light-primary dark:bg-dark-primary flex items-center justify-center shrink-0 transition-transform duration-150 group-active:scale-95">
            <AnimatedBoltIcon size={20} />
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

        {/* Zone 2: Fullscreen & App-Wide Global Search Icon Triggers */}
        <div className="flex items-center gap-2 shrink-0">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Hiển thị toàn màn hình'}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Hiển thị toàn màn hình'}
              className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-[0.95] transition-all duration-150 shrink-0 cursor-pointer ${
                isFullscreen
                  ? 'soft-glass-active text-light-primary dark:text-[#93C5FD]'
                  : 'soft-glass-pill text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary'
              }`}
            >
              <span
                className="material-symbols-outlined text-[20px]"
                aria-hidden="true"
              >
                {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGlobalSearch}
            aria-label="Tìm kiếm toàn ứng dụng"
            title="Tìm kiếm toàn ứng dụng"
            className="soft-glass-pill w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary active:scale-[0.95] transition-all duration-150 shrink-0 cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[20px]"
              aria-hidden="true"
            >
              search
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
