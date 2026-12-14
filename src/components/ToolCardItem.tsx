import React, { useRef, useState, useEffect } from 'react';
import { ToolItem } from '../types';
import { CATEGORY_NAMES } from '../data/defaultTools';

interface ToolCardItemProps {
  tool: ToolItem;
  onOpenTool: (tool: ToolItem) => void;
  onTogglePin: (id: string) => void;
  onEdit: (tool: ToolItem) => void;
  onDelete: (id: string) => void;
  onContextMenu: (e: React.MouseEvent, tool: ToolItem) => void;
  isSwipedOpen: boolean;
  onSwipeOpenChange: (id: string | null) => void;
  openInNewTab: boolean;
  variant?: 'default' | 'favorite';
  onHaptic?: () => void;
}

const SWIPE_ACTION_WIDTH = 162; // 3 buttons * 54px

export const ToolCardItem: React.FC<ToolCardItemProps> = ({
  tool,
  onOpenTool,
  onTogglePin,
  onEdit,
  onDelete,
  onContextMenu,
  isSwipedOpen,
  onSwipeOpenChange,
  openInNewTab,
  variant = 'default',
  onHaptic
}) => {
  const [dragOffset, setDragOffset] = useState<number>(isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0);
  const [isDragging, setIsDragging] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number; initialOffset: number } | null>(null);
  const swipeLockedRef = useRef<'horizontal' | 'vertical' | null>(null);
  const suppressNextClickRef = useRef(false);

  useEffect(() => {
    if (!isDragging) {
      setDragOffset(isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0);
    }
  }, [isSwipedOpen, isDragging]);

  let displayUrl = tool.url;
  try {
    const parsed = new URL(tool.url);
    const host = parsed.hostname.replace(/^www\./, '');
    const path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/$/, '') : '';
    displayUrl = `${host}${path}`;
  } catch {
    displayUrl = tool.url;
  }

  const badgeText = tool.label?.trim() || CATEGORY_NAMES[tool.category] || tool.category;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      initialOffset: isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0
    };
    swipeLockedRef.current = null;
    suppressNextClickRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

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
      const next = Math.max(-SWIPE_ACTION_WIDTH, Math.min(0, touchStartRef.current.initialOffset + dx));
      setDragOffset(next);
    }
  };

  const handleTouchEnd = () => {
    if (swipeLockedRef.current === 'horizontal') {
      const shouldOpen = dragOffset < -SWIPE_ACTION_WIDTH / 3;
      setIsDragging(false);
      setDragOffset(shouldOpen ? -SWIPE_ACTION_WIDTH : 0);
      if (shouldOpen !== isSwipedOpen) {
        onHaptic?.();
      }
      onSwipeOpenChange(shouldOpen ? tool.id : null);
    }
    touchStartRef.current = null;
    swipeLockedRef.current = null;
  };

  const handleCardClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      suppressNextClickRef.current = false;
      return;
    }
    if (isSwipedOpen) {
      e.preventDefault();
      onSwipeOpenChange(null);
      return;
    }
    onHaptic?.();
    onOpenTool(tool);
  };

  return (
    <div
      className="soft-glass-card relative w-full rounded-[16px] overflow-hidden hover:border-light-primary/60 dark:hover:border-dark-primary/50 transition-all duration-150"
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e, tool);
      }}
    >
      {/* Mobile Swipe-to-Reveal 3 Colored Action Buttons Behind Card (only mounted while swiping/open to prevent glass bleed) */}
      {(dragOffset < 0 || isDragging || isSwipedOpen) && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch z-0 md:hidden"
          aria-label="Thao tác nhanh"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHaptic?.();
              onSwipeOpenChange(null);
              onTogglePin(tool.id);
            }}
            className="w-[54px] bg-pin-amber text-white flex flex-col items-center justify-center gap-0.5 active:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {tool.isPinned ? 'keep_off' : 'push_pin'}
            </span>
            <span className="text-[11px] font-medium leading-[14px]">
              {tool.isPinned ? 'Bỏ' : 'Ghim'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHaptic?.();
              onSwipeOpenChange(null);
              onEdit(tool);
            }}
            className="w-[54px] bg-edit-blue text-white flex flex-col items-center justify-center gap-0.5 active:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              edit
            </span>
            <span className="text-[11px] font-medium leading-[14px]">Sửa</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHaptic?.();
              onSwipeOpenChange(null);
              onDelete(tool.id);
            }}
            className="w-[54px] bg-delete-red text-white flex flex-col items-center justify-center gap-0.5 active:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              delete
            </span>
            <span className="text-[11px] font-medium leading-[14px]">Xóa</span>
          </button>
        </div>
      )}

      {/* Foreground Semantic Link Card (1 Click / 1 Tap Opens Link Directly) */}
      <a
        href={tool.url}
        target={openInNewTab ? '_blank' : '_self'}
        rel={openInNewTab ? 'noopener noreferrer' : undefined}
        onClick={handleCardClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: dragOffset !== 0 ? `translateX(${dragOffset}px)` : undefined
        }}
        title={`${tool.name} — Chuột phải để tùy chọn`}
        className={`relative z-10 flex items-center gap-3 w-full px-3 py-3 no-underline cursor-pointer ${
          isDragging
            ? 'transition-none'
            : 'transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]'
        } ${
          dragOffset !== 0
            ? 'bg-white/92 dark:bg-[#171D2C]/94 rounded-[16px] border-r border-light-outline-variant dark:border-dark-outline-variant'
            : 'bg-transparent'
        }`}
      >
        <span className="inline-flex items-center justify-center w-10 h-10 rounded-[12px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {tool.icon || 'link'}
          </span>
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5">
            <h3 className="text-[15px] font-semibold leading-[20px] tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
              {tool.name}
            </h3>
            {badgeText && (
              <span className="text-[11px] font-medium leading-[14px] px-2 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                {badgeText}
              </span>
            )}
          </div>
          <p className="font-mono text-[12px] leading-[16px] tracking-[-0.2px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
            {displayUrl}
          </p>
        </div>

        {/* Favorite Heart Action (shown in Favorites tab, matching Stitch Yêu thích) */}
        {variant === 'favorite' && (
          <button
            type="button"
            aria-label={`Bỏ yêu thích ${tool.name}`}
            title="Bỏ yêu thích"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onHaptic?.();
              onTogglePin(tool.id);
            }}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-light-primary dark:text-dark-primary hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined fill text-[18px]" aria-hidden="true">
              favorite
            </span>
          </button>
        )}
      </a>
    </div>
  );
};
