import React from 'react';

interface MultiSelectBarProps {
  selectedCount: number;
  totalCount: number;
  onToggleSelectAll: () => void;
  onDeleteSelected: () => void;
  onCancel: () => void;
  compact?: boolean;
}

export const MultiSelectBar: React.FC<MultiSelectBarProps> = ({
  selectedCount,
  totalCount,
  onToggleSelectAll,
  onDeleteSelected,
  onCancel,
  compact = false
}) => {
  const allSelected = totalCount > 0 && selectedCount >= totalCount;

  return (
    <div
      role="region"
      aria-label="Thanh thao tác chọn nhiều"
      className={`${
        compact ? 'px-3 py-2 rounded-[14px] border' : 'px-4 py-2.5 border-b'
      } soft-glass-active backdrop-blur-md flex flex-wrap items-center justify-between gap-2 animate-fade-in`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[11px] font-bold tabular-nums shrink-0">
          {selectedCount}
        </span>
        <span className="text-[12.5px] font-semibold text-light-primary dark:text-dark-primary whitespace-nowrap">
          Đã chọn {selectedCount}/{totalCount}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleSelectAll}
          className="h-7 px-2.5 rounded-full bg-white/65 dark:bg-white/[0.08] border border-white/80 dark:border-white/15 text-[11.5px] font-semibold text-light-primary dark:text-dark-primary hover:bg-white/85 dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap cursor-pointer"
        >
          {allSelected ? 'Bỏ chọn' : 'Chọn tất cả'}
        </button>

        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={selectedCount === 0}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-delete-red/90 text-white text-[11.5px] font-semibold hover:bg-delete-red disabled:opacity-45 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            delete
          </span>
          <span>Xóa ({selectedCount})</span>
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="h-7 px-2.5 rounded-full bg-white/55 dark:bg-white/[0.08] border border-white/75 dark:border-white/12 text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-white/80 dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap cursor-pointer"
        >
          Hủy
        </button>
      </div>
    </div>
  );
};
