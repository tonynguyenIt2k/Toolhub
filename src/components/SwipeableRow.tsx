import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface RowContextMenuItem {
  label: string;
  icon: string;
  iconClassName?: string;
  onClick: () => void;
  dividerAfter?: boolean;
}

export const CLOSE_ROW_MENUS_EVENT = 'toolhub-close-row-menus';

interface SwipeableRowProps {
  rowId: string;
  isSwipedOpen: boolean;
  onSwipeOpenChange: (id: string | null) => void;
  onEdit?: () => void;
  onDelete: () => void;
  editLabel?: string;
  deleteLabel?: string;
  /** Header title displayed at top of the right-click context menu */
  menuTitle?: string;
  /** Full delete label shown inside the right-click context menu (e.g. "Xóa công việc") */
  menuDeleteLabel?: string;
  /** Optional additional actions rendered above Edit/Delete in the right-click context menu */
  extraMenuItems?: RowContextMenuItem[];
  onHaptic?: () => void;
  /** Multi-select mode triggered by long-press */
  selectionMode?: boolean;
  isSelected?: boolean;
  onLongPress?: () => void;
  onToggleSelect?: () => void;
  /** Wrapper element tag ('div' or 'li') */
  as?: 'div' | 'li';
  /** Outer container classes (rounded, border, etc.) */
  containerClassName?: string;
  /** Foreground sliding surface classes (background, padding, flex layout, etc.) */
  contentClassName?: string;
  /** Optional click handler on foreground content */
  onContentClick?: (e: React.MouseEvent) => void;
  /** When true, left-clicking non-interactive areas of the row on desktop (>= 768px) also opens the action menu */
  openMenuOnDesktopClick?: boolean;
  children: React.ReactNode;
}

const ACTION_BTN_WIDTH = 58;
const LONG_PRESS_DELAY_MS = 450;
const MOVE_CANCEL_PX = 10;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  rowId,
  isSwipedOpen,
  onSwipeOpenChange,
  onEdit,
  onDelete,
  editLabel = 'Sửa',
  deleteLabel = 'Xóa',
  menuTitle,
  menuDeleteLabel,
  extraMenuItems,
  onHaptic,
  selectionMode = false,
  isSelected = false,
  onLongPress,
  onToggleSelect,
  as = 'div',
  containerClassName = '',
  contentClassName = '',
  onContentClick,
  openMenuOnDesktopClick = false,
  children
}) => {
  const actionCount = onEdit ? 2 : 1;
  const maxOffset = actionCount * ACTION_BTN_WIDTH;

  const [dragOffset, setDragOffset] = useState<number>(isSwipedOpen && !selectionMode ? -maxOffset : 0);
  const [isDragging, setIsDragging] = useState(false);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number; initialOffset: number } | null>(null);
  const mouseStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeLockedRef = useRef<'horizontal' | 'vertical' | null>(null);
  const suppressNextClickRef = useRef(false);
  const closedMenuOnMouseDownRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const closeContextMenu = useCallback(() => {
    setContextMenuPos(null);
  }, []);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  useEffect(() => {
    if (selectionMode) {
      clearLongPressTimer();
      setContextMenuPos(null);
      setIsDragging(false);
      setDragOffset(0);
      return;
    }
    if (!isDragging) {
      setDragOffset(isSwipedOpen ? -maxOffset : 0);
    }
  }, [isSwipedOpen, isDragging, maxOffset, selectionMode]);

  useEffect(() => {
    if (!contextMenuPos) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    const handleScroll = () => closeContextMenu();
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closedMenuOnMouseDownRef.current = true;
        closeContextMenu();
      }
    };
    const handleOtherMenuOpen = (e: Event) => {
      const custom = e as CustomEvent<string | undefined>;
      if (custom.detail !== rowId) {
        closeContextMenu();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener(CLOSE_ROW_MENUS_EVENT, handleOtherMenuOpen);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener(CLOSE_ROW_MENUS_EVENT, handleOtherMenuOpen);
    };
  }, [contextMenuPos, closeContextMenu, rowId]);

  const startLongPressTimer = () => {
    if (!onLongPress || selectionMode) return;
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      suppressNextClickRef.current = true;
      setContextMenuPos(null);
      setIsDragging(false);
      setDragOffset(0);
      onSwipeOpenChange(null);
      onHaptic?.();
      onLongPress();
    }, LONG_PRESS_DELAY_MS);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    suppressNextClickRef.current = false;
    longPressTriggeredRef.current = false;

    if (selectionMode) {
      touchStartRef.current = null;
      swipeLockedRef.current = null;
      return;
    }

    startLongPressTimer();

    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      initialOffset: isMobileViewport && isSwipedOpen ? -maxOffset : 0
    };
    swipeLockedRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    if (Math.abs(dx) > MOVE_CANCEL_PX || Math.abs(dy) > MOVE_CANCEL_PX) {
      clearLongPressTimer();
    }

    if (selectionMode || longPressTriggeredRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth >= 768) return;

    if (!swipeLockedRef.current) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        swipeLockedRef.current = 'horizontal';
        setIsDragging(true);
        suppressNextClickRef.current = true;
      } else if (Math.abs(dy) > 10) {
        swipeLockedRef.current = 'vertical';
        return;
      } else {
        return;
      }
    }

    if (swipeLockedRef.current === 'horizontal') {
      const next = Math.max(-maxOffset, Math.min(0, touchStartRef.current.initialOffset + dx));
      setDragOffset(next);
    }
  };

  const handleTouchEnd = () => {
    clearLongPressTimer();
    if (!selectionMode && !longPressTriggeredRef.current && swipeLockedRef.current === 'horizontal') {
      const shouldOpen = dragOffset < -maxOffset / 3;
      setIsDragging(false);
      setDragOffset(shouldOpen ? -maxOffset : 0);
      if (shouldOpen !== isSwipedOpen) {
        onHaptic?.();
      }
      onSwipeOpenChange(shouldOpen ? rowId : null);
    }
    touchStartRef.current = null;
    swipeLockedRef.current = null;
  };

  // Also support desktop long-press with left mouse button
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || !onLongPress || selectionMode) return;
    // Do not hijack direct clicks on desktop action buttons / links / inputs
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, input, textarea, select')) return;
    mouseStartRef.current = { x: e.clientX, y: e.clientY };
    suppressNextClickRef.current = false;
    longPressTriggeredRef.current = false;
    startLongPressTimer();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!mouseStartRef.current) return;
    const dx = e.clientX - mouseStartRef.current.x;
    const dy = e.clientY - mouseStartRef.current.y;
    if (Math.abs(dx) > MOVE_CANCEL_PX || Math.abs(dy) > MOVE_CANCEL_PX) {
      clearLongPressTimer();
      mouseStartRef.current = null;
    }
  };

  const handleMouseUpOrLeave = () => {
    clearLongPressTimer();
    mouseStartRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (selectionMode) {
      e.preventDefault();
      return;
    }
    if (onLongPress && (longPressTriggeredRef.current || longPressTimerRef.current !== null)) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    clearLongPressTimer();
    onSwipeOpenChange(null);
    window.dispatchEvent(new CustomEvent(CLOSE_ROW_MENUS_EVENT, { detail: rowId }));
    setContextMenuPos({ x: e.clientX, y: e.clientY });
  };

  const handleForegroundClick = (e: React.MouseEvent) => {
    if (selectionMode) return;
    if (closedMenuOnMouseDownRef.current) {
      closedMenuOnMouseDownRef.current = false;
      return;
    }
    if (
      openMenuOnDesktopClick &&
      typeof window !== 'undefined' &&
      window.innerWidth >= 768 &&
      e.button === 0
    ) {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('button, a, input, textarea, select, option, [role="button"], [role="menuitem"]')) {
        e.stopPropagation();
        clearLongPressTimer();
        onSwipeOpenChange(null);
        window.dispatchEvent(new CustomEvent(CLOSE_ROW_MENUS_EVENT, { detail: rowId }));
        setContextMenuPos({ x: e.clientX, y: e.clientY });
        return;
      }
    }
    onContentClick?.(e);
  };

  const handleClickCapture = (e: React.MouseEvent) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
      longPressTriggeredRef.current = false;
      return;
    }
    if (selectionMode) {
      e.preventDefault();
      e.stopPropagation();
      onHaptic?.();
      onToggleSelect?.();
      return;
    }
    if (isSwipedOpen) {
      e.preventDefault();
      e.stopPropagation();
      onSwipeOpenChange(null);
    }
  };

  const renderContextMenu = () => {
    if (!contextMenuPos || typeof document === 'undefined') return null;

    const extras = extraMenuItems ?? [];
    const itemCount =
      (menuTitle ? 1 : 0) +
      extras.length +
      (onLongPress ? 1 : 0) +
      (onEdit ? 1 : 0) +
      1;
    const menuWidth = 216;
    const estimatedHeight = Math.max(120, itemCount * 40 + 28);
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

    const left = Math.min(Math.max(8, contextMenuPos.x), vw - menuWidth - 8);
    const top = Math.min(Math.max(8, contextMenuPos.y), vh - estimatedHeight - 8);

    return createPortal(
      <div
        ref={menuRef}
        role="menu"
        aria-label={menuTitle ? `Tùy chọn cho ${menuTitle}` : 'Tùy chọn mục'}
        style={{ top, left }}
        className="soft-glass-modal fixed z-[90] w-[216px] rounded-[18px] p-1.5 flex flex-col gap-0.5 animate-fade-in"
      >
        {menuTitle && (
          <div className="px-2.5 py-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant mb-0.5">
            <p className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
              {menuTitle}
            </p>
          </div>
        )}

        {extras.map((item, idx) => (
          <React.Fragment key={`${item.label}_${idx}`}>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onHaptic?.();
                closeContextMenu();
                item.onClick();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[17px] ${
                  item.iconClassName || 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
            {item.dividerAfter && (
              <div className="my-0.5 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />
            )}
          </React.Fragment>
        ))}

        {onEdit && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onHaptic?.();
              closeContextMenu();
              onEdit();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[17px] text-edit-blue dark:text-dark-primary"
              aria-hidden="true"
            >
              edit
            </span>
            <span>Chỉnh sửa</span>
          </button>
        )}

        {onLongPress && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onHaptic?.();
              closeContextMenu();
              onLongPress();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
              aria-hidden="true"
            >
              checklist
            </span>
            <span>Chọn nhiều mục</span>
          </button>
        )}

        <div className="my-0.5 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onHaptic?.();
            closeContextMenu();
            onDelete();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-delete-red hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left cursor-pointer"
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            delete
          </span>
          <span>{menuDeleteLabel || deleteLabel}</span>
        </button>
      </div>,
      document.body
    );
  };

  const Wrapper = as;

  return (
    <Wrapper
      className={`relative overflow-hidden ${containerClassName} ${
        selectionMode && isSelected
          ? 'ring-1 ring-inset ring-light-primary/50 dark:ring-dark-primary/60'
          : ''
      }`}
    >
      {/* Mobile Swipe-to-Reveal Action Tray (hidden while at rest or in multi-select mode to keep Soft Glass clean) */}
      {!selectionMode && (dragOffset < 0 || isDragging || isSwipedOpen) && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch z-0 md:hidden"
          aria-label="Thao tác nhanh"
        >
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHaptic?.();
                onSwipeOpenChange(null);
                onEdit();
              }}
              className="w-[58px] bg-edit-blue text-white flex flex-col items-center justify-center gap-0.5 active:opacity-90 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                edit
              </span>
              <span className="text-[11px] font-medium leading-[14px]">{editLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHaptic?.();
              onSwipeOpenChange(null);
              onDelete();
            }}
            className="w-[58px] bg-delete-red text-white flex flex-col items-center justify-center gap-0.5 active:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              delete
            </span>
            <span className="text-[11px] font-medium leading-[14px]">{deleteLabel}</span>
          </button>
        </div>
      )}

      {/* Foreground Sliding Row Content */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onContextMenu={handleContextMenu}
        onClickCapture={handleClickCapture}
        onClick={handleForegroundClick}
        style={{
          transform: !selectionMode && dragOffset !== 0 ? `translateX(${dragOffset}px)` : undefined,
          WebkitTouchCallout: onLongPress ? 'none' : undefined
        }}
        className={`relative z-10 w-full flex items-stretch ${
          onLongPress ? 'select-none' : ''
        } ${
          selectionMode
            ? isSelected
              ? 'bg-[#EDF4FF] dark:bg-[#172844] cursor-pointer transition-colors'
              : 'bg-light-surface dark:bg-dark-surface cursor-pointer transition-colors'
            : isDragging
            ? 'transition-none'
            : 'transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]'
        }`}
      >
        {selectionMode && (
          <div className="pl-3 pr-0.5 flex items-center justify-center shrink-0">
            <span
              role="checkbox"
              aria-checked={isSelected}
              className={`w-5 h-5 rounded-full border-[1.75px] flex items-center justify-center transition-all ${
                isSelected
                  ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary scale-105'
                  : 'border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface'
              }`}
            >
              {isSelected && (
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                  className="block shrink-0"
                >
                  <path
                    d="M3.2 8.4L6.4 11.6L12.8 4.8"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </span>
          </div>
        )}

        <div
          className={`flex-1 min-w-0 ${contentClassName} ${
            selectionMode && isSelected ? '!bg-transparent' : ''
          }`}
        >
          {children}
        </div>
      </div>

      {renderContextMenu()}
    </Wrapper>
  );
};
