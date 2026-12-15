import React, { useEffect, useRef, useState } from 'react';
import { AppTab } from './HeaderBar';
import { AnimatedNavIcon, AnimatedPlusIcon } from './AnimatedIcons';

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
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const maxHeightRef = useRef<number>(typeof window !== 'undefined' ? window.innerHeight : 800);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isTextField = (el: Element | null) => {
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(type);
      }
      return (el as HTMLElement).isContentEditable;
    };

    const checkKeyboard = () => {
      if (window.innerWidth >= 768) {
        setKeyboardVisible(false);
        return;
      }
      const vv = window.visualViewport;
      const h = vv ? Math.round(vv.height) : window.innerHeight;
      if (h > maxHeightRef.current) {
        maxHeightRef.current = h;
      }
      const shrunk = maxHeightRef.current - h > 130 || window.innerHeight - h > 80;
      const inputFocused = isTextField(document.activeElement);
      setKeyboardVisible(shrunk && inputFocused);
    };

    const handleFocusChange = () => {
      window.setTimeout(checkKeyboard, 120);
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', checkKeyboard);
    window.addEventListener('resize', checkKeyboard);
    document.addEventListener('focusin', handleFocusChange);
    document.addEventListener('focusout', handleFocusChange);

    return () => {
      vv?.removeEventListener('resize', checkKeyboard);
      window.removeEventListener('resize', checkKeyboard);
      document.removeEventListener('focusin', handleFocusChange);
      document.removeEventListener('focusout', handleFocusChange);
    };
  }, []);

  const settingsActive =
    currentTab === 'settings' ||
    currentTab === 'backup' ||
    currentTab === 'pinned' ||
    currentTab === 'study';

  if (keyboardVisible) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 md:hidden pointer-events-none px-2.5 pt-1 pb-[max(12px,env(safe-area-inset-bottom))] select-none">
      <nav
        aria-label="Điều hướng chính"
        className="soft-glass-dock pointer-events-auto relative w-full max-w-[440px] mx-auto rounded-[28px] p-1.5"
      >
        {/* Specular liquid top sheen overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[28px] bg-gradient-to-b from-white/45 via-transparent to-transparent dark:from-white/[0.08] dark:via-transparent dark:to-transparent"
        />

        <div className="relative z-10 grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center gap-1">
          {/* Tab 1: Tổng quan */}
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            aria-current={currentTab === 'dashboard' ? 'page' : undefined}
            className={`relative h-[50px] w-full min-w-0 rounded-[22px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 py-1 transition-all duration-150 active:scale-95 cursor-pointer ${
              currentTab === 'dashboard'
                ? 'soft-glass-active text-light-primary dark:text-[#93C5FD] font-semibold'
                : 'border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-medium'
            }`}
          >
            <div className="relative">
              <AnimatedNavIcon kind="dashboard" active={currentTab === 'dashboard'} size={20} />
              {pendingTasksCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#DCEAFF] dark:bg-[#243E6B] text-[#2563EB] dark:text-[#BFDBFE] border border-[#BDD7FF] dark:border-[#60A5FA]/35 text-[9.5px] font-bold tabular-nums flex items-center justify-center leading-none">
                  {pendingTasksCount > 99 ? '99+' : pendingTasksCount}
                </span>
              )}
            </div>
            <span className="text-[10px] sm:text-[10.5px] leading-[13px] whitespace-nowrap">Tổng quan</span>
          </button>

          {/* Tab 2: Tất cả */}
          <button
            type="button"
            onClick={() => onSelectTab('tools')}
            aria-current={currentTab === 'tools' ? 'page' : undefined}
            className={`h-[50px] w-full min-w-0 rounded-[22px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 py-1 transition-all duration-150 active:scale-95 cursor-pointer ${
              currentTab === 'tools'
                ? 'soft-glass-active text-light-primary dark:text-[#93C5FD] font-semibold'
                : 'border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-medium'
            }`}
          >
            <AnimatedNavIcon kind="tools" active={currentTab === 'tools'} size={20} />
            <span className="text-[10px] sm:text-[10.5px] leading-[13px] whitespace-nowrap">Tất cả</span>
          </button>

          {/* Center Soft-Glass Quick-Add Button */}
          <div className="flex items-center justify-center px-0.5">
            <button
              type="button"
              aria-label="Thêm nhanh"
              onClick={onOpenAddModal}
              className="w-11 h-11 rounded-full bg-[#E8F1FF] hover:bg-[#DCEAFF] text-[#2563EB] border border-[#C6DCFF] shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_4px_12px_-4px_rgba(59,118,232,0.22)] dark:bg-[#22385E]/90 dark:hover:bg-[#2A4675] dark:text-[#93C5FD] dark:border-[#60A5FA]/35 dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.2),0_4px_14px_-4px_rgba(59,130,246,0.28)] flex items-center justify-center active:scale-90 transition-all duration-150 cursor-pointer"
            >
              <AnimatedPlusIcon size={20} />
            </button>
          </div>

          {/* Tab 3: Báo cáo nhanh */}
          <button
            type="button"
            onClick={() => onSelectTab('reports')}
            aria-current={currentTab === 'reports' ? 'page' : undefined}
            className={`relative h-[50px] w-full min-w-0 rounded-[22px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 py-1 transition-all duration-150 active:scale-95 cursor-pointer ${
              currentTab === 'reports'
                ? 'soft-glass-active text-light-primary dark:text-[#93C5FD] font-semibold'
                : 'border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-medium'
            }`}
          >
            <div className="relative">
              <AnimatedNavIcon kind="reports" active={currentTab === 'reports'} size={20} />
              {hasActiveReminder && (
                <span
                  className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-pin-amber ring-2 ring-white/90 dark:ring-[#181E2C]"
                  aria-label="Đến giờ báo cáo"
                />
              )}
            </div>
            <span className="text-[10px] sm:text-[10.5px] leading-[13px] whitespace-nowrap">Báo cáo</span>
          </button>

          {/* Tab 4: Cài đặt */}
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-current={settingsActive ? 'page' : undefined}
            className={`h-[50px] w-full min-w-0 rounded-[22px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 py-1 transition-all duration-150 active:scale-95 cursor-pointer ${
              settingsActive
                ? 'soft-glass-active text-light-primary dark:text-[#93C5FD] font-semibold'
                : 'border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-medium'
            }`}
          >
            <AnimatedNavIcon kind="settings" active={settingsActive} size={20} />
            <span className="text-[10px] sm:text-[10.5px] leading-[13px] whitespace-nowrap">Cài đặt</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
