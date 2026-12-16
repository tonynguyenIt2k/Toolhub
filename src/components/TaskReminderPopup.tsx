import React from 'react';
import {
  ActiveTaskReminder,
  formatTaskCountdownLabel,
  getUpcomingReminderCopy
} from '../utils/taskReminderHelpers';

interface TaskReminderPopupProps {
  reminders: ActiveTaskReminder[];
  hasReportPopupAbove?: boolean;
  onConfirmInProgress: (reminder: ActiveTaskReminder) => void;
  onCompleteTask: (reminder: ActiveTaskReminder) => void;
  onOpenTasks: (reminder: ActiveTaskReminder) => void;
}

export const TaskReminderPopup: React.FC<TaskReminderPopupProps> = ({
  reminders,
  hasReportPopupAbove = false,
  onConfirmInProgress,
  onCompleteTask,
  onOpenTasks
}) => {
  if (reminders.length === 0) return null;

  const current = reminders[0];
  const remainingCount = reminders.length - 1;
  const countdown = formatTaskCountdownLabel(current);
  const copy = getUpcomingReminderCopy(current);
  const isTask = current.kind === 'task';

  const toneBadgeClass =
    countdown.tone === 'overdue'
      ? 'bg-delete-red/12 text-delete-red border-delete-red/25'
      : countdown.tone === 'now'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
      : 'bg-[#E8F1FF] dark:bg-[#1E3357] text-[#2563EB] dark:text-[#93C5FD] border-[#C6DCFF] dark:border-[#60A5FA]/30';

  const iconContainerClass =
    countdown.tone === 'overdue'
      ? 'bg-delete-red/12 border-delete-red/25 text-delete-red'
      : current.kind === 'study'
      ? 'bg-indigo-500/12 border-indigo-500/25 text-indigo-600 dark:text-indigo-300'
      : current.kind === 'event'
      ? 'bg-rose-500/12 border-rose-500/25 text-rose-600 dark:text-rose-300'
      : current.kind === 'work_shift'
      ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-600 dark:text-emerald-300'
      : 'bg-[#E8F1FF] dark:bg-[#1E3357] border-[#C6DCFF] dark:border-[#60A5FA]/30 text-[#2563EB] dark:text-[#93C5FD]';

  const secondaryLabel =
    current.kind === 'study'
      ? 'Mở lịch học'
      : current.kind === 'event'
      ? 'Mở sự kiện'
      : current.kind === 'work_shift'
      ? 'Xem lịch làm'
      : 'Đã xong';

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label={copy.heading}
      className={`fixed inset-x-3 sm:left-auto sm:right-4 sm:w-[392px] z-[65] animate-notif-slide-down transition-[top] duration-200 ${
        hasReportPopupAbove
          ? 'top-[196px] sm:top-[196px]'
          : 'top-[max(12px,env(safe-area-inset-top))] sm:top-4'
      }`}
    >
      <div className="soft-glass-dock rounded-[20px] overflow-hidden">
        {/* Top Accent Strip indicating persistent active reminder */}
        <div
          aria-hidden="true"
          className={`h-[3px] w-full ${
            countdown.tone === 'overdue'
              ? 'bg-delete-red/80'
              : countdown.tone === 'now'
              ? 'bg-amber-500/80'
              : current.kind === 'study'
              ? 'bg-indigo-500/80'
              : current.kind === 'event'
              ? 'bg-rose-500/80'
              : current.kind === 'work_shift'
              ? 'bg-emerald-500/80'
              : 'bg-light-primary/80 dark:bg-dark-primary/80'
          }`}
        />

        {/* Body */}
        <div className="p-3.5 pb-3 flex items-start gap-3">
          {/* Icon Badge */}
          <div className="relative shrink-0 mt-0.5">
            <div
              className={`w-11 h-11 rounded-[14px] border flex items-center justify-center ${iconContainerClass}`}
            >
              <span
                className="material-symbols-outlined text-[22px]"
                aria-hidden="true"
              >
                {copy.icon}
              </span>
            </div>
            <span
              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-delete-red ring-2 ring-white dark:ring-[#181E2C] animate-pulse"
              aria-hidden="true"
            />
          </div>

          {/* Reminder Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-light-primary dark:text-dark-primary truncate">
                {copy.heading}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold tabular-nums shrink-0 ${toneBadgeClass}`}
              >
                <span>{countdown.label}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenTasks(current)}
              className="block w-full text-left mt-1 group cursor-pointer"
            >
              <p className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug group-hover:underline break-words">
                {current.title}
              </p>
            </button>

            <div className="flex items-center flex-wrap gap-1.5 mt-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  schedule
                </span>
                <span>{current.timeLabel || current.parsedTime.displayTime}</span>
              </span>
              {current.subtitle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[160px]">{current.subtitle}</span>
                </>
              )}
              {current.badgeLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold ${
                      current.task?.priority === 'high'
                        ? 'text-delete-red'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {current.badgeLabel}
                  </span>
                </>
              )}
              {remainingCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-light-primary dark:text-dark-primary tabular-nums">
                    +{remainingCount} nhắc sắp tới
                  </span>
                </>
              )}
            </div>

            {current.note && (
              <p className="mt-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                {current.note}
              </p>
            )}
          </div>
        </div>

        {/* Action Footer */}
        <div className="px-3.5 py-2.5 bg-light-background/75 dark:bg-dark-background/65 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-between gap-2">
          <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-tight">
            {isTask ? 'Xác nhận đang làm để tắt nhắc' : 'Nhắc trước 2 phút tự động'}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (isTask ? onCompleteTask(current) : onOpenTasks(current))}
              className="px-3 py-1.5 rounded-[10px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:border-sync-green/50 hover:text-sync-green transition-colors cursor-pointer whitespace-nowrap"
            >
              {secondaryLabel}
            </button>

            <button
              type="button"
              onClick={() => onConfirmInProgress(current)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#DCEAFF] hover:bg-[#CCE0FF] text-[#1D4ED8] border border-[#B8D4FF] dark:bg-[#243E6B] dark:hover:bg-[#2C4B80] dark:text-[#DBEAFE] dark:border-[#60A5FA]/40 text-[12px] font-semibold active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {isTask ? 'play_arrow' : 'check'}
              </span>
              <span>{isTask ? 'Đang làm' : 'Đã biết'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
