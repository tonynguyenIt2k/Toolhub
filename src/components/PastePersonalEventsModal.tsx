import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ScheduleEntry, StudyEntry } from '../types';
import { WEEKDAY_DISPLAY } from '../utils/scheduleParser';
import { STUDY_SESSION_SHORT, formatStudyTimeRange } from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  ParsedPersonalEventItem,
  findEventConflicts,
  formatEventTimeDisplay,
  parsePastedPersonalEvents
} from '../utils/eventHelpers';

interface PastePersonalEventsModalProps {
  isOpen: boolean;
  existingCount: number;
  workSchedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  onClose: () => void;
  onSavePasted: (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onHaptic: () => void;
}

export const PastePersonalEventsModal: React.FC<PastePersonalEventsModalProps> = ({
  isOpen,
  existingCount,
  workSchedules,
  studyEntries,
  onClose,
  onSavePasted,
  onHaptic
}) => {
  const [rawText, setRawText] = useState('');
  const [saveMode, setSaveMode] = useState<'append' | 'replace'>('append');
  const [clipboardError, setClipboardError] = useState('');

  const parseResult = useMemo(() => parsePastedPersonalEvents(rawText), [rawText]);

  if (!isOpen) return null;

  const handleReadClipboard = async () => {
    setClipboardError('');
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setRawText(text);
        onHaptic();
      } else {
        setClipboardError('Bộ nhớ tạm đang trống. Hãy sao chép tin nhắn hoặc danh sách sự kiện trước.');
      }
    } catch {
      setClipboardError('Trình duyệt chặn đọc bộ nhớ tạm tự động. Hãy bấm vào ô dưới rồi dán (Ctrl+V).');
    }
  };

  const handleConfirmSave = async () => {
    if (parseResult.entries.length === 0) return;
    onHaptic();
    await onSavePasted(parseResult.entries, existingCount > 0 ? saveMode : 'append');
    setRawText('');
    setClipboardError('');
    setSaveMode('append');
    onClose();
  };

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="soft-glass-scrim fixed inset-0"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-events-title"
        className="soft-glass-modal relative z-10 w-full sm:max-w-xl md:max-w-[700px] max-h-[90vh] overflow-y-auto soft-glass-scroll rounded-t-[26px] sm:rounded-[26px] p-5 sm:p-6 flex flex-col gap-4 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-[20px]">
              content_paste
            </span>
            <h3
              id="paste-events-title"
              className="font-semibold text-[15px] text-light-on-surface dark:text-dark-on-surface"
            >
              Dán sự kiện cá nhân nhanh
            </h3>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Hỗ trợ tin nhắn thiệp mời Zalo, ghi chú nhiều dòng hoặc bảng Excel — tự nhận diện ngày, giờ, loại sự kiện và báo trùng lịch.
          </p>
          <button
            type="button"
            onClick={handleReadClipboard}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[12px] font-semibold shrink-0 hover:opacity-90 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              content_paste_go
            </span>
            <span>Dán từ bộ nhớ</span>
          </button>
        </div>

        {clipboardError && (
          <p className="text-[12px] text-pin-amber bg-pin-amber/10 border border-pin-amber/25 rounded-[10px] px-3 py-2">
            {clipboardError}
          </p>
        )}

        <textarea
          rows={6}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={
            'Dán danh sách sự kiện hoặc thiệp mời vào đây, ví dụ:\n16/12/2026: Đám cưới bạn Minh (11h-14h) - Nhà hàng Sen Hồng\n20/12: Sinh nhật mẹ\n22/12/2026: Khám răng sáng 9h tại Nha khoa Kim\n28/12: Họp mặt gia đình tối 18h-21h'
          }
          aria-label="Nội dung sự kiện cá nhân cần dán"
          className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] p-3 font-mono text-[12.5px] leading-relaxed text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/75 dark:placeholder:text-dark-on-surface-variant/75 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-y"
        />

        {/* Live Parsed Preview with 3-way Conflict Detection */}
        {rawText.trim().length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Xem trước ({parseResult.entries.length} sự kiện nhận diện được)
              </span>
              {parseResult.detectedFormat !== 'empty' && (
                <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {parseResult.detectedFormat === 'tsv'
                    ? 'Định dạng bảng Excel/Sheets'
                    : parseResult.detectedFormat === 'blocks'
                    ? 'Định dạng tin nhắn nhiều dòng'
                    : 'Định dạng danh sách'}
                </span>
              )}
            </div>

            {parseResult.entries.length > 0 ? (
              <div className="max-h-56 overflow-y-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant bg-light-background/50 dark:bg-dark-background/50">
                {parseResult.entries.map((item, idx) => {
                  const cat = EVENT_CATEGORY_MAP[item.category] || EVENT_CATEGORY_MAP.other;
                  const conflicts = findEventConflicts(item, workSchedules, studyEntries);
                  const hasConflict = conflicts.total > 0;
                  return (
                    <div
                      key={`${item.dateStr}_${idx}`}
                      className={`px-3 py-2.5 flex flex-col gap-1 text-[12.5px] ${
                        hasConflict ? 'bg-delete-red/[0.04] dark:bg-delete-red/[0.08]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                          <span className="font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                            {item.title}
                          </span>
                          <span className={`text-[11px] font-medium shrink-0 ${cat.text}`}>
                            · {cat.shortLabel}
                          </span>
                          {item.repeatYearly && (
                            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                              · Hàng năm
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 tabular-nums">
                          {WEEKDAY_DISPLAY[item.weekdayKey] || item.weekdayKey} ({item.dateStr})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant pl-3.5">
                        <span className="font-mono tabular-nums">{formatEventTimeDisplay(item)}</span>
                        {item.location && <span>· {item.location}</span>}
                        {hasConflict && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-delete-red">
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              warning
                            </span>
                            <span>
                              {[
                                ...conflicts.workShifts.map((s) => `Trùng ${s.shiftName}`),
                                ...conflicts.studyClasses.map(
                                  (c) =>
                                    `Trùng học ${c.subject}${
                                      formatStudyTimeRange(c)
                                        ? ` (${STUDY_SESSION_SHORT[c.session]} ${formatStudyTimeRange(c)})`
                                        : ''
                                    }`
                                )
                              ].join(' · ')}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2.5">
                Chưa nhận diện được sự kiện có ngày hợp lệ. Hãy ghi rõ ngày (VD: <span className="font-mono">16/12/2026: Đám cưới bạn Minh 11h-14h</span> hoặc <span className="font-mono">20/12 Sinh nhật mẹ</span>).
              </p>
            )}
          </div>
        )}

        {/* Append vs Replace mode */}
        {existingCount > 0 && parseResult.entries.length > 0 && (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setSaveMode('append')}
              className={`flex-1 py-2 px-3 rounded-[10px] text-[12px] font-medium border transition-colors cursor-pointer ${
                saveMode === 'append'
                  ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-light-primary/30 dark:border-dark-primary/30 font-semibold'
                  : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              Thêm vào danh sách hiện tại
            </button>
            <button
              type="button"
              onClick={() => setSaveMode('replace')}
              className={`flex-1 py-2 px-3 rounded-[10px] text-[12px] font-medium border transition-colors cursor-pointer ${
                saveMode === 'replace'
                  ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-light-primary/30 dark:border-dark-primary/30 font-semibold'
                  : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              Thay thế sự kiện cũ
            </button>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={parseResult.entries.length === 0}
            onClick={handleConfirmSave}
            className="px-4 py-2 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold disabled:opacity-45 transition-all cursor-pointer"
          >
            Lưu {parseResult.entries.length > 0 ? `${parseResult.entries.length} sự kiện` : 'sự kiện'}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
