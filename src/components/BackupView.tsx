import React from 'react';
import { User } from 'firebase/auth';
import { ToolItem } from '../types';

export interface BackupRecord {
  id: string;
  timestamp: string;
  count: number;
  type: 'auto' | 'manual';
  snapshot: ToolItem[];
}

interface BackupViewProps {
  currentUser: User | null;
  isSyncing: boolean;
  lastSyncedAt: string;
  toolsCount: number;
  categoriesCount: number;
  pinnedCount: number;
  onSyncNow: () => void;
  onLogin: () => void;
  onExportBackup: () => void;
  onTriggerImport: () => void;
  backupHistory: BackupRecord[];
  onRestoreBackup: (record: BackupRecord) => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  currentUser,
  isSyncing,
  lastSyncedAt,
  toolsCount,
  categoriesCount,
  pinnedCount,
  onSyncNow,
  onLogin,
  onExportBackup,
  onTriggerImport,
  backupHistory,
  onRestoreBackup
}) => {
  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-5">
      {/* Firebase Cloud Sync Status Card */}
      <section
        aria-labelledby="sync-heading"
        className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-[12px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {currentUser ? 'cloud_done' : 'cloud_off'}
              </span>
            </span>
            <div className="min-w-0">
              <h1
                id="sync-heading"
                className="text-[15px] font-semibold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface"
              >
                Đồng bộ Firebase
              </h1>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {currentUser ? `Lần cuối: ${lastSyncedAt}` : 'Chưa đăng nhập tài khoản Google'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface shrink-0">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !currentUser
                  ? 'bg-light-outline dark:bg-dark-outline'
                  : isSyncing
                  ? 'bg-pin-amber'
                  : 'bg-sync-green'
              }`}
              aria-hidden="true"
            />
            <span className="text-[11px] font-medium">
              {!currentUser ? 'Cục bộ' : isSyncing ? 'Đang đồng bộ' : 'Đã đồng bộ'}
            </span>
          </span>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-3 gap-2 bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] p-3 text-center">
          <div className="flex flex-col">
            <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {toolsCount}
            </span>
            <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Liên kết
            </span>
          </div>
          <div className="flex flex-col border-x border-light-outline-variant dark:border-dark-outline-variant">
            <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {categoriesCount}
            </span>
            <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Nhóm
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {pinnedCount}
            </span>
            <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ghim nhanh
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={currentUser ? onSyncNow : onLogin}
          className="w-full py-2.5 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center gap-1.5 text-[13px] font-medium hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {currentUser ? 'sync' : 'login'}
          </span>
          <span>{currentUser ? 'Đồng bộ ngay' : 'Đăng nhập Google để đồng bộ'}</span>
        </button>
      </section>

      {/* Manual JSON Backup & Restore */}
      <section aria-labelledby="manual-backup-heading" className="flex flex-col gap-2">
        <h2
          id="manual-backup-heading"
          className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
        >
          Sao lưu thủ công
        </h2>

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-hidden">
          <button
            type="button"
            onClick={onExportBackup}
            className="w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  download
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Xuất dữ liệu JSON
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Lưu toàn bộ {toolsCount} liên kết và nhóm về máy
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

          <button
            type="button"
            onClick={onTriggerImport}
            className="w-full p-3 flex items-center justify-between gap-3 hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-150 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  upload_file
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Khôi phục từ tệp JSON
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Nhập lại danh sách từ bản sao lưu cũ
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
        </div>
      </section>

      {/* Backup History */}
      <section aria-labelledby="history-heading" className="flex flex-col gap-2">
        <h2
          id="history-heading"
          className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
        >
          Lịch sử bản sao lưu
        </h2>

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-hidden">
          {backupHistory.length > 0 ? (
            backupHistory.map((item, idx) => (
              <div
                key={item.id}
                className="px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {item.timestamp}
                  </p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {item.count} liên kết • {item.type === 'auto' ? 'Đồng bộ tự động' : 'Sao lưu thủ công'}
                  </p>
                </div>

                {idx === 0 ? (
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                    Mới nhất
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRestoreBackup(item)}
                    className="text-[12px] font-medium text-light-primary dark:text-dark-primary hover:opacity-80 shrink-0 cursor-pointer"
                  >
                    Khôi phục
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="px-4 py-6 text-center">
              <p className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Chưa có bản sao lưu cục bộ
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Bấm “Đồng bộ ngay” hoặc “Xuất dữ liệu JSON” để lưu điểm khôi phục.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
