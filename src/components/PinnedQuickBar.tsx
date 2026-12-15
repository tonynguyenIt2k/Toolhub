import React, { useEffect, useRef, useState } from 'react';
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (pinnedTools.length === 0) return null;

  const handleCopy = (e: React.MouseEvent, tool: ToolItem) => {
    e.preventDefault();
    e.stopPropagation();
    onCopyUrl(tool.url);
    setCopiedId(tool.id);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopiedId((prev) => (prev === tool.id ? null : prev));
      timerRef.current = null;
    }, 1400);
  };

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

      {/* Horizontal scroll on mobile, balanced multi-column grid on desktop; inside each card icon + title + copy stay on 1 line */}
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-stretch gap-2.5 overflow-x-auto no-scrollbar">
        {pinnedTools.map((tool) => {
          const isCopied = copiedId === tool.id;
          return (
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
              className="group soft-glass-card min-w-[180px] max-w-[240px] md:min-w-0 md:max-w-none shrink-0 md:shrink rounded-[14px] px-3 py-2.5 flex items-center gap-2.5 cursor-pointer hover:border-light-primary/60 dark:hover:border-dark-primary/50 transition-all duration-150 no-underline active:scale-[0.99]"
            >
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-[9px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {tool.icon || 'link'}
                </span>
              </span>

              <h3 className="flex-1 min-w-0 text-[13px] font-semibold leading-[18px] tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface truncate">
                {tool.name}
              </h3>

              {/* Compact single-line copy button — subtle on mobile, hover-reveal on desktop, morphs to green checkmark */}
              <button
                type="button"
                aria-label={isCopied ? `Đã sao chép ${tool.name}` : `Sao chép liên kết ${tool.name}`}
                title={isCopied ? 'Đã sao chép' : 'Sao chép liên kết'}
                onClick={(e) => handleCopy(e, tool)}
                className={`inline-flex items-center justify-center w-6 h-6 rounded-full transition-all duration-150 active:scale-90 cursor-pointer shrink-0 ${
                  isCopied
                    ? 'bg-emerald-500/15 text-sync-green border border-emerald-500/30 opacity-100'
                    : 'bg-slate-900/[0.045] hover:bg-slate-900/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.14] text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/75 hover:text-light-on-surface dark:hover:text-dark-on-surface border border-slate-900/[0.05] dark:border-white/[0.08] md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
                }`}
              >
                {isCopied ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3.2 8.4L6.5 11.7L12.8 4.8" />
                  </svg>
                ) : (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="9" y="9" width="11" height="11" rx="2.5" />
                    <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
                  </svg>
                )}
              </button>
            </a>
          );
        })}
      </div>
    </section>
  );
};
