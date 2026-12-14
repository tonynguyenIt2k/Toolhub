import React, { useRef, useState } from 'react';
import { ActiveReminder } from '../utils/reportHelpers';

interface NotificationPopupProps {
  reminder: ActiveReminder | null;
  onCopyNow: () => void;
  onEditNumbers: () => void;
  onDismiss: () => void;
}

export const NotificationPopup: React.FC<NotificationPopupProps> = ({
  reminder,
  onCopyNow,
  onEditNumbers,
  onDismiss
}) => {
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [dragY, setDragY] = useState(0);
  const startYRef = useRef<number | null>(null);

  if (!reminder) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy < 0) {
      setDragY(dy);
    }
  };

  const handleTouchEnd = () => {
    if (dragY < -48) {
      setDragY(0);
      startYRef.current = null;
      onDismiss();
      return;
    }
    setDragY(0);
    startYRef.current = null;
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: dragY !== 0 ? `translateY(${dragY}px)` : undefined
      }}
      className="fixed top-[max(12px,env(safe-area-inset-top))] inset-x-3 sm:left-auto sm:right-4 sm:top-4 sm:w-[392px] z-[60] animate-notif-slide-down transition-transform duration-150"
    >
      <div className="bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border border-light-outline-variant dark:border-dark-outline-variant rounded-[18px] shadow-[0_14px_38px_-6px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_42px_-6px_rgba(0,0,0,0.6)] overflow-hidden">
        {/* Main Push Notification Header & Message */}
        <div className="p-3.5 pb-3 flex items-start gap-3">
          {/* App Avatar with Messenger/Zalo-style Notification Badge */}
          <div className="relative shrink-0 mt-0.5">
            <div className="w-11 h-11 rounded-[13px] bg-light-primary dark:bg-dark-primary flex items-center justify-center shadow-xs">
              <span
                className="material-symbols-outlined text-[22px] text-light-on-primary dark:text-dark-on-primary"
                aria-hidden="true"
              >
                bolt
              </span>
            </div>
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-delete-red text-white flex items-center justify-center ring-2 ring-light-surface dark:ring-dark-surface">
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                notifications_active
              </span>
            </span>
          </div>

          {/* Content */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[12px] font-bold text-light-primary dark:text-dark-primary truncate">
                  ToolHub
                </span>
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  • Vừa xong
                </span>
              </div>

              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={onDismiss}
                className="w-6 h-6 -mr-1 -mt-1 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>

            <p className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug mt-0.5">
              {reminder.title}
            </p>
            <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug mt-0.5 line-clamp-2">
              {reminder.subtitle}
            </p>

            {/* Expandable Message Preview */}
            {showFullPreview && (
              <pre className="mt-2.5 p-2.5 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11.5px] leading-[18px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap">
                {reminder.reportText}
              </pre>
            )}
          </div>
        </div>

        {/* Inline Action Bar (like Zalo / Facebook Quick Action Buttons) */}
        <div className="px-3.5 py-2.5 bg-light-background/90 dark:bg-dark-background/80 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowFullPreview((prev) => !prev)}
            className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer whitespace-nowrap"
          >
            {showFullPreview ? 'Ẩn mẫu' : 'Xem mẫu'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onEditNumbers}
              className="px-3 py-1.5 rounded-[10px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors cursor-pointer whitespace-nowrap"
            >
              Sửa số
            </button>

            <button
              type="button"
              onClick={onCopyNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                content_copy
              </span>
              <span>Sao chép</span>
            </button>
          </div>
        </div>

        {/* Subtle Mobile Swipe-Up Pill Handle */}
        <div className="sm:hidden flex justify-center py-1 bg-light-background/90 dark:bg-dark-background/80">
          <span className="w-9 h-1 rounded-full bg-light-outline/40 dark:bg-dark-outline/50" />
        </div>
      </div>
    </div>
  );
};
