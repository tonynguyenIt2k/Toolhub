import React, { useEffect, useRef } from 'react';
import { ToolItem } from '../types';
import { CLOSE_ROW_MENUS_EVENT } from './SwipeableRow';

interface ContextMenuProps {
  tool: ToolItem | null;
  position: { x: number; y: number } | null;
  onClose: () => void;
  onOpen: (tool: ToolItem) => void;
  onCopyUrl: (url: string) => void;
  onShare: (tool: ToolItem) => void;
  onTogglePin: (id: string) => void;
  onEdit: (tool: ToolItem) => void;
  onDelete: (id: string) => void;
  openInNewTab: boolean;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  tool,
  position,
  onClose,
  onOpen,
  onCopyUrl,
  onShare,
  onTogglePin,
  onEdit,
  onDelete,
  openInNewTab
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tool || !position) return;

    window.dispatchEvent(new CustomEvent(CLOSE_ROW_MENUS_EVENT, { detail: 'tool_context_menu' }));

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScroll = () => onClose();
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleOtherMenuOpen = (e: Event) => {
      const custom = e as CustomEvent<string | undefined>;
      if (custom.detail !== 'tool_context_menu') {
        onClose();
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
  }, [tool, position, onClose]);

  if (!tool || !position) return null;

  const menuWidth = 216;
  const menuHeight = 258;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const left = Math.min(Math.max(8, position.x), vw - menuWidth - 8);
  const top = Math.min(Math.max(8, position.y), vh - menuHeight - 8);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Tùy chọn cho ${tool.name}`}
      style={{ top, left }}
      className="soft-glass-modal fixed z-50 w-[216px] rounded-[18px] p-1.5 flex flex-col gap-0.5 animate-fade-in"
    >
      <div className="px-2.5 py-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant mb-0.5">
        <p className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
          {tool.name}
        </p>
      </div>

      <a
        href={tool.url}
        target={openInNewTab ? '_blank' : '_self'}
        rel={openInNewTab ? 'noopener noreferrer' : undefined}
        role="menuitem"
        onClick={() => {
          onOpen(tool);
          onClose();
        }}
        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors no-underline cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary" aria-hidden="true">
          open_in_new
        </span>
        <span>Mở liên kết</span>
      </a>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onCopyUrl(tool.url);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
          content_copy
        </span>
        <span>Sao chép đường dẫn</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onShare(tool);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
          share
        </span>
        <span>Chia sẻ</span>
      </button>

      <div className="my-0.5 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onTogglePin(tool.id);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px] text-pin-amber" aria-hidden="true">
          {tool.isPinned ? 'keep_off' : 'push_pin'}
        </span>
        <span>{tool.isPinned ? 'Bỏ ghim nhanh' : 'Ghim truy cập nhanh'}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onEdit(tool);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px] text-edit-blue dark:text-dark-primary" aria-hidden="true">
          edit
        </span>
        <span>Chỉnh sửa</span>
      </button>

      <div className="my-0.5 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDelete(tool.id);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-delete-red hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          delete
        </span>
        <span>Xóa liên kết</span>
      </button>
    </div>
  );
};
