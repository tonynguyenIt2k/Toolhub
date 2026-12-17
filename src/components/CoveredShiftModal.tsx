import React, { useEffect, useMemo, useState } from 'react';
import { ScheduleEntry, ShiftCategory } from '../types';
import { BottomSheetModal } from './BottomSheetModal';
import {
  buildScheduleDateFieldsFromIso,
  collectRecentCoverNames,
  resolveScheduleIsoDate
} from '../utils/scheduleParser';

export interface CoveredShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingSchedules: ScheduleEntry[];
  editingShift?: ScheduleEntry | null;
  initialIsoDate?: string;
  defaultCoveredOn?: boolean;
  onSave: (entry: Omit<ScheduleEntry, 'id'> & { id?: string }) => Promise<void> | void;
  onDelete?: (id: string) => void;
  onHaptic?: () => void;
}

const SHIFT_PRESETS: Array<{
  type: ShiftCategory;
  label: string;
  defaultName: string;
  defaultTime: string;
}> = [
  { type: 'morning', label: 'Ca sáng', defaultName: 'Ca 7 CPS', defaultTime: '08:00 - 15:00' },
  { type: 'afternoon', label: 'Ca chiều', defaultName: 'Ca 8 CPS', defaultTime: '15:00 - 22:00' },
  { type: 'full', label: 'Ca Full', defaultName: 'Ca Full', defaultTime: '08:00 - 22:00' },
  { type: 'other', label: 'Ca khác', defaultName: 'Ca hỗ trợ', defaultTime: '' }
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CoveredShiftModal: React.FC<CoveredShiftModalProps> = ({
  isOpen,
  onClose,
  existingSchedules,
  editingShift,
  initialIsoDate,
  defaultCoveredOn = true,
  onSave,
  onDelete,
  onHaptic
}) => {
  const [targetId, setTargetId] = useState<string | undefined>(undefined);
  const [isoDate, setIsoDate] = useState<string>(getTodayIso());
  const [isCoveredByOther, setIsCoveredByOther] = useState<boolean>(true);
  const [coveredBy, setCoveredBy] = useState<string>('');
  const [shiftType, setShiftType] = useState<ShiftCategory>('morning');
  const [shiftName, setShiftName] = useState<string>('Ca 7 CPS');
  const [timeRange, setTimeRange] = useState<string>('08:00 - 15:00');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const recentCoverNames = useMemo(
    () => collectRecentCoverNames(existingSchedules),
    [existingSchedules]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (editingShift) {
      setTargetId(editingShift.id);
      const resolvedIso = resolveScheduleIsoDate(editingShift) || initialIsoDate || getTodayIso();
      setIsoDate(resolvedIso);
      setIsCoveredByOther(defaultCoveredOn ? true : Boolean(editingShift.isCoveredByOther));
      setCoveredBy(editingShift.coveredBy || '');
      setShiftType(editingShift.shiftType === 'off' ? 'other' : editingShift.shiftType);
      setShiftName(editingShift.shiftName || 'Ca làm việc');
      setTimeRange(editingShift.timeRange || '');
      setNote(editingShift.note || '');
    } else {
      setTargetId(undefined);
      setIsoDate(initialIsoDate || getTodayIso());
      setIsCoveredByOther(true);
      setCoveredBy('');
      setShiftType('morning');
      setShiftName('Ca 7 CPS');
      setTimeRange('08:00 - 15:00');
      setNote('');
    }
  }, [isOpen, editingShift, initialIsoDate, defaultCoveredOn]);

  // Detect if there is already a shift on the picked date when creating new
  const existingShiftOnPickedDate = useMemo(() => {
    if (targetId || !isoDate) return null;
    return (
      existingSchedules.find((s) => resolveScheduleIsoDate(s) === isoDate) || null
    );
  }, [existingSchedules, isoDate, targetId]);

  const handleSelectShiftType = (nextType: ShiftCategory) => {
    setShiftType(nextType);
    const preset = SHIFT_PRESETS.find((p) => p.type === nextType);
    if (!preset) return;
    const isUsingDefaultName = SHIFT_PRESETS.some(
      (p) => p.defaultName === shiftName.trim() || p.label === shiftName.trim()
    );
    if (!shiftName.trim() || isUsingDefaultName) {
      setShiftName(preset.defaultName);
    }
    const isUsingDefaultTime = SHIFT_PRESETS.some((p) => p.defaultTime === timeRange.trim());
    if (!timeRange.trim() || isUsingDefaultTime) {
      setTimeRange(preset.defaultTime);
    }
  };

  const handleAttachToExistingShift = () => {
    if (!existingShiftOnPickedDate) return;
    onHaptic?.();
    setTargetId(existingShiftOnPickedDate.id);
    setShiftType(
      existingShiftOnPickedDate.shiftType === 'off' ? 'other' : existingShiftOnPickedDate.shiftType
    );
    setShiftName(existingShiftOnPickedDate.shiftName);
    setTimeRange(existingShiftOnPickedDate.timeRange || '');
    setNote(existingShiftOnPickedDate.note || '');
    if (existingShiftOnPickedDate.coveredBy && !coveredBy.trim()) {
      setCoveredBy(existingShiftOnPickedDate.coveredBy);
    }
    setIsCoveredByOther(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const dateFields = buildScheduleDateFieldsFromIso(isoDate);
      const matchedExisting = targetId
        ? existingSchedules.find((s) => s.id === targetId)
        : undefined;
      onHaptic?.();
      await onSave({
        id: targetId,
        dayLabel: dateFields.dayLabel,
        dateStr: dateFields.dateStr,
        weekdayKey: dateFields.weekdayKey,
        shiftName: shiftName.trim() || 'Ca làm việc',
        shiftType,
        timeRange: timeRange.trim(),
        note: note.trim(),
        isCoveredByOther,
        coveredBy: isCoveredByOther ? coveredBy.trim() : '',
        sortOrder: matchedExisting?.sortOrder ?? dateFields.sortOrder
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="covered-shift-modal-title"
      asForm
      onSubmit={handleSubmit}
      panelClassName="sm:max-w-md max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[10px] bg-amber-500/15 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              swap_horiz
            </span>
          </div>
          <div className="min-w-0">
            <h2
              id="covered-shift-modal-title"
              className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
            >
              {targetId ? 'Cập nhật ca người khác làm hộ' : 'Thêm ca người khác làm hộ'}
            </h2>
            <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Ghi nhận đồng nghiệp đi ca thay để theo dõi theo tháng &amp; năm
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      {/* Status Toggle (when editing existing shift) */}
      {targetId && (
        <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] border border-amber-500/30 bg-amber-500/[0.06] dark:bg-amber-400/[0.08] cursor-pointer">
          <div className="min-w-0">
            <span className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface block">
              Người khác làm hộ ca này
            </span>
            <span className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
              Tắt công tắc nếu bạn tự đi làm ca này
            </span>
          </div>
          <input
            type="checkbox"
            checked={isCoveredByOther}
            onChange={(e) => setIsCoveredByOther(e.target.checked)}
            className="w-4 h-4 accent-amber-600 cursor-pointer shrink-0"
          />
        </label>
      )}

      {/* Existing Shift Notice when adding on a date that already has a shift */}
      {existingShiftOnPickedDate && (
        <div className="px-3 py-2.5 rounded-[12px] border border-light-primary/30 dark:border-dark-primary/35 bg-[#EEF5FF] dark:bg-[#172640] flex items-center justify-between gap-2.5">
          <div className="min-w-0 text-[12px] text-light-on-surface dark:text-dark-on-surface leading-snug">
            Ngày này đã có <strong className="font-semibold">{existingShiftOnPickedDate.shiftName}</strong>
            {existingShiftOnPickedDate.timeRange ? ` (${existingShiftOnPickedDate.timeRange})` : ''}.
          </div>
          <button
            type="button"
            onClick={handleAttachToExistingShift}
            className="shrink-0 h-7 px-2.5 rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[11.5px] font-semibold cursor-pointer"
          >
            Gán vào ca này
          </button>
        </div>
      )}

      {/* Date & Colleague Name */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="covered-shift-date"
            className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Ngày làm hộ
          </label>
          <input
            id="covered-shift-date"
            type="date"
            required
            value={isoDate}
            onChange={(e) => setIsoDate(e.target.value)}
            className="h-10 px-3 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13.5px] font-mono text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="covered-shift-person"
            className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Người làm hộ
          </label>
          <input
            id="covered-shift-person"
            type="text"
            maxLength={60}
            disabled={!isCoveredByOther}
            value={coveredBy}
            onChange={(e) => setCoveredBy(e.target.value)}
            placeholder="VD: A Thành, Hùng..."
            className="h-10 px-3 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary disabled:opacity-50"
          />
        </div>
      </div>

      {/* Quick-pick Colleague Chips */}
      {isCoveredByOther && recentCoverNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 -mt-1">
          <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Chọn nhanh:
          </span>
          {recentCoverNames.map((name) => {
            const active = coveredBy.trim().toLowerCase() === name.toLowerCase();
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  onHaptic?.();
                  setCoveredBy(name);
                }}
                className={`px-2 py-0.5 rounded-[7px] text-[11.5px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 border-amber-500/45 font-semibold'
                    : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface border-transparent hover:border-light-outline dark:hover:border-dark-outline'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {/* Shift Type Selector */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          Loại ca
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {SHIFT_PRESETS.map((preset) => {
            const active = shiftType === preset.type;
            return (
              <button
                key={preset.type}
                type="button"
                onClick={() => {
                  onHaptic?.();
                  handleSelectShiftType(preset.type);
                }}
                className={`h-8 rounded-[9px] text-[12px] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#B6D4FE] dark:border-[#3A5F99]'
                    : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shift Name & Time Range */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="covered-shift-name"
            className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Tên ca
          </label>
          <input
            id="covered-shift-name"
            type="text"
            maxLength={80}
            value={shiftName}
            onChange={(e) => setShiftName(e.target.value)}
            placeholder="VD: Ca 7 CPS, Ca 8 CPS..."
            className="h-9 px-3 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label
            htmlFor="covered-shift-time"
            className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Khung giờ
          </label>
          <input
            id="covered-shift-time"
            type="text"
            maxLength={60}
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            placeholder="VD: 08:00 - 15:00"
            className="h-9 px-3 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
          />
        </div>
      </div>

      {/* Note */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor="covered-shift-note"
          className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface"
        >
          Ghi chú <span className="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">(tùy chọn)</span>
        </label>
        <input
          id="covered-shift-note"
          type="text"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="VD: Làm bù tuần sau, đã báo quản lý..."
          className="h-9 px-3 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        {targetId && onDelete ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(targetId);
            }}
            className="inline-flex items-center gap-1 h-9 px-3 rounded-[10px] text-[12.5px] font-semibold text-delete-red hover:bg-delete-red/10 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              delete
            </span>
            <span>Xóa</span>
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-[10px] text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-[#1C1404] text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {isCoveredByOther ? 'swap_horiz' : 'check'}
            </span>
            <span>{isCoveredByOther ? 'Lưu ca làm hộ' : 'Cập nhật ca'}</span>
          </button>
        </div>
      </div>
    </BottomSheetModal>
  );
};
