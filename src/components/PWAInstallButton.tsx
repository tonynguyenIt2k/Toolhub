import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'settings';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = ''
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="w-full p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-emerald-50 dark:bg-emerald-950/50 text-sync-green shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                check_circle
              </span>
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Đã cài đặt dạng ứng dụng
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Đang chạy ở chế độ toàn màn hình (PWA)
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-sync-green shrink-0">
            Đã cài
          </span>
        </div>
      );
    }
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'header' && (
        <button
          onClick={handleAction}
          title="Cài đặt ToolHub về máy"
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[12px] font-medium hover:opacity-90 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 ${className}`}
          type="button"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            install_mobile
          </span>
          <span className="hidden lg:inline">Cài ứng dụng</span>
        </button>
      )}

      {variant === 'banner' && (
        <button
          onClick={handleAction}
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-medium hover:opacity-95 active:scale-95 transition-all cursor-pointer ${className}`}
          type="button"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            install_mobile
          </span>
          <span>Cài ứng dụng về máy</span>
        </button>
      )}

      {variant === 'settings' && (
        <button
          onClick={handleAction}
          className={`w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer ${className}`}
          type="button"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                install_mobile
              </span>
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Thêm vào màn hình chính
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Chạy toàn màn hình như ứng dụng gốc
              </p>
            </div>
          </div>
          <span
            className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
            aria-hidden="true"
          >
            chevron_right
          </span>
        </button>
      )}

      {/* Install Guide Modal */}
      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => setShowGuide(false)}
            className="soft-glass-scrim fixed inset-0"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="soft-glass-modal relative z-10 w-full max-w-md md:max-w-[520px] rounded-[26px] p-5 sm:p-6 flex flex-col gap-4 animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-[20px]">
                  {isIOS ? 'phone_iphone' : 'desktop_windows'}
                </span>
                <h3 className="font-semibold text-[14px] text-light-on-surface dark:text-dark-on-surface">
                  {isIOS ? 'Cài đặt trên iPhone / iPad' : 'Cài đặt ứng dụng ToolHub'}
                </h3>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
                type="button"
                aria-label="Đóng"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {isIOS ? (
              <div className="flex flex-col gap-2 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                <div className="flex items-start gap-2.5 p-2.5 rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    1
                  </span>
                  <div>
                    Chạm biểu tượng <strong className="text-light-on-surface dark:text-dark-on-surface">Chia sẻ (Share)</strong> ở thanh dưới trình duyệt Safari.
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-2.5 rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    2
                  </span>
                  <div>
                    Chọn <strong className="text-light-on-surface dark:text-dark-on-surface">Thêm vào Màn hình chính</strong> (Add to Home Screen).
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-2.5 rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    3
                  </span>
                  <div>
                    Bấm <strong className="text-light-on-surface dark:text-dark-on-surface">Thêm</strong> để mở ToolHub toàn màn hình như ứng dụng gốc.
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                <div className="p-3 rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <div className="font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                    Trên Chrome / Edge (Máy tính)
                  </div>
                  <div>
                    Bấm biểu tượng cài đặt ở góc phải thanh địa chỉ URL, hoặc chọn Menu (⋮) → Cài đặt ToolHub.
                  </div>
                </div>
                <div className="p-3 rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <div className="font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                    Trên Android (Chrome)
                  </div>
                  <div>
                    Bấm Menu (⋮) ở góc trên bên phải → Chọn Cài đặt ứng dụng hoặc Thêm vào màn hình chính.
                  </div>
                </div>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="mt-1 w-full py-2.5 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium hover:opacity-95 cursor-pointer transition-opacity"
              type="button"
            >
              Đã hiểu
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
