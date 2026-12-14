import React from 'react';
import { ToolItem } from '../types';

interface PinnedQuickBarProps {
  pinnedTools: ToolItem[];
  onOpenTool: (tool: ToolItem) => void;
  onCopyUrl: (url: string) => void;
  onContextMenu: (e: React.MouseEvent, tool: ToolItem) => void;
  openInNewTab: boolean;
}

export const PinnedQuickBar: React.FC<PinnedQuickBarProps> = ({
  pinnedTools,
  onOpenTool,
  onCopyUrl,
  onContextMenu,
  openInNewTab
}) => {
  if (pinnedTools.length === 0) return null;

  return (
    <section aria-labelledby="pinned-heading" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span
            className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            push_pin
          </span>
          <h2
            id="pinned-heading"
            className="text-[13px] font-semibold leading-[18px] tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
          >
            Ghim truy cập nhanh
          </h2>
        </div>
        <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Chạm để mở
        </span>
      </div>

      {/* Horizontal scroll peeking ~2.5 cards on mobile, fluid 3-6 col grid on desktop */}
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex md:grid md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 items-stretch gap-3 overflow-x-auto no-scrollbar">
        {pinnedTools.map((tool) => (
          <a
            key={tool.id}
            href={tool.url}
            target={openInNewTab ? '_blank' : '_self'}
            rel={openInNewTab ? 'noopener noreferrer' : undefined}
            onClick={() => onOpenTool(tool)}
            onContextMenu={(e) => {
              e.preventDefault();
              onContextMenu(e, tool);
            }}
            title={`Mở ${tool.name}`}
            className="w-[136px] md:w-auto shrink-0 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3 flex flex-col justify-between gap-3 cursor-pointer hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 no-underline active:scale-[0.99]"
          >
            <div className="flex items-start justify-between gap-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {tool.icon || 'link'}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Sao chép liên kết ${tool.name}`}
                title="Sao chép liên kết"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onCopyUrl(tool.url);
                }}
                className="inline-flex items-center justify-center w-7 h-7 rounded-[8px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  content_copy
                </span>
              </button>
            </div>
            <h3 className="text-[13px] font-semibold leading-[18px] tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface line-clamp-2">
              {tool.name}
            </h3>
          </a>
        ))}
      </div>
    </section>
  );
};
