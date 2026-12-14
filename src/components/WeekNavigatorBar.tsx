import React from 'react';

interface WeekNavigatorBarProps {
  weekLabel: string;
  weekOffset: number;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onResetToday: () => void;
  nextHint?: {
    shortDate: string;
    title: string;
    weekOffset: number;
  } | null;
  onJumpToWeek?: (targetOffset: number) => void;
}

export const WeekNavigatorBar: React.FC<WeekNavigatorBarProps> = ({
  weekLabel,
  weekOffset,
  onPrevWeek,
  onNextWeek,
  onResetToday,
  nextHint,
  onJumpToWeek
}) => {
  return (
    <div className="soft-glass-subcard rounded-[14px] px-3 py-2 mb-3.5 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onPrevWeek}
          aria-label="Tuần trước"
          title="Tuần trước"
          className="w-8 h-8 rounded-[9px] flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
            chevron_left
          </span>
        </button>

        <div className="flex items-center gap-1.5 px-1">
          <span className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
            Tuần {weekLabel}
          </span>
          {weekOffset === 0 && (
            <span className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF]">
              · Tuần này
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onNextWeek}
          aria-label="Tuần sau"
          title="Tuần sau"
          className="w-8 h-8 rounded-[9px] flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
            chevron_right
          </span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {weekOffset !== 0 && (
          <button
            type="button"
            onClick={onResetToday}
            className="h-8 px-2.5 rounded-[9px] text-[12px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] bg-[#E8F1FF]/85 hover:bg-[#D9E8FF] dark:bg-[#1B2E4E]/80 dark:hover:bg-[#233B63] border border-[#C7DDFC]/80 dark:border-[#2C4978]/80 transition-colors cursor-pointer"
          >
            Về tuần này
          </button>
        )}

        {nextHint && onJumpToWeek && (
          <button
            type="button"
            onClick={() => onJumpToWeek(nextHint.weekOffset)}
            title={`Chuyển tới tuần có ${nextHint.title} (${nextHint.shortDate})`}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[9px] text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface bg-light-surface-variant/75 hover:bg-light-surface-variant dark:bg-dark-surface-variant/75 dark:hover:bg-dark-surface-variant border border-light-outline-variant/80 dark:border-dark-outline-variant/80 transition-colors max-w-[260px] cursor-pointer"
          >
            <span className="font-mono text-[11.5px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] shrink-0 tabular-nums">
              {nextHint.shortDate}:
            </span>
            <span className="truncate">{nextHint.title}</span>
            <span className="material-symbols-outlined text-[15px] shrink-0 opacity-75" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
