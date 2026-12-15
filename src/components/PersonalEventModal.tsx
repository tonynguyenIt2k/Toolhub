import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PersonalEvent,
  PersonalEventCategory,
  ScheduleEntry,
  StudyEntry
} from '../types';
import { getWeekdayKeyFromDate } from '../utils/scheduleParser';
import {
  STUDY_SESSION_SHORT,
  dateStrToIsoInput,
  formatStudyTimeRange,
  isoInputToDateInfo,
  parseFlexibleStudyDate
} from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  EVENT_TIME_PRESETS,
  PERSONAL_EVENT_CATEGORIES,
  findEventConflicts
} from '../utils/eventHelpers';

interface PersonalEventModalProps {
  isOpen: boolean;
  editingEvent?: PersonalEvent | null;
  presetCategory?: PersonalEventCategory;
  presetDateStr?: string;
  workSchedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  onClose: () => void;
  onSave: (event: Omit<PersonalEvent, 'id'> & { id?: string }) => Promise<void> | void;
  onHaptic: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const PersonalEventModal: React.FC<PersonalEventModalProps> = ({
  isOpen,
  editingEvent = null,
  presetCategory = 'wedding',
  presetDateStr = '',
  workSchedules,
  studyEntries,
  onClose,
  onSave,
  onHaptic
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PersonalEventCategory>('wedding');
  const [dateStr, setDateStr] = useState('');
  const [weekdayKey, setWeekdayKey] = useState<string>(() => getWeekdayKeyFromDate(new Date()));
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('14:00');
  const [location, setLocation] = useState('');
  const [repeatYearly, setRepeatYearly] = useState(false);
  const [note, setNote] = useState('');

  const initSessionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      initSessionRef.current = null;
      return;
    }

    const sessionKey = editingEvent
      ? `edit:${editingEvent.id}`
      : `new:${presetCategory}:${presetDateStr}`;
    if (initSessionRef.current === sessionKey) {
      return;
    }
    initSessionRef.current = sessionKey;

    if (editingEvent) {
      setTitle(editingEvent.title);
      setCategory(editingEvent.category);
      setDateStr(editingEvent.dateStr);
      setWeekdayKey(editingEvent.weekdayKey || getWeekdayKeyFromDate(new Date()));
      setAllDay(editingEvent.allDay);
      setStartTime(editingEvent.startTime || '');
      setEndTime(editingEvent.endTime || '');
      setLocation(editingEvent.location || '');
      setRepeatYearly(Boolean(editingEvent.repeatYearly));
      setNote(editingEvent.note || '');
    } else {
      const meta = EVENT_CATEGORY_MAP[presetCategory] || EVENT_CATEGORY_MAP.wedding;
      const parsedPreset = presetDateStr ? parseFlexibleStudyDate(presetDateStr) : null;
      const fallbackToday = isoInputToDateInfo(getTodayIso());
      setTitle('');
      setCategory(presetCategory);
      setDateStr(parsedPreset?.dateStr || fallbackToday?.dateStr || '');
      setWeekdayKey(
        parsedPreset?.weekdayKey || fallbackToday?.weekdayKey || getWeekdayKeyFromDate(new Date())
      );
      setAllDay(meta.defaultAllDay);
      setStartTime(meta.defaultAllDay ? '' : meta.defaultStartTime);
      setEndTime(meta.defaultAllDay ? '' : meta.defaultEndTime);
      setLocation('');
      setRepeatYearly(meta.defaultRepeatYearly);
      setNote('');
    }
  }, [isOpen, editingEvent, presetCategory, presetDateStr]);

  const draftConflicts = useMemo(() => {
    if (!isOpen || !dateStr.trim()) {
      return { workShifts: [], studyClasses: [], total: 0 };
    }
    return findEventConflicts(
      { dateStr, weekdayKey, allDay, startTime, endTime, repeatYearly },
      workSchedules,
      studyEntries
    );
  }, [isOpen, dateStr, weekdayKey, allDay, startTime, endTime, repeatYearly, workSchedules, studyEntries]);

  if (!isOpen) return null;

  const handleSelectCategory = (nextCat: PersonalEventCategory) => {
    setCategory(nextCat);
    if (!editingEvent) {
      const meta = EVENT_CATEGORY_MAP[nextCat];
      setRepeatYearly(meta.defaultRepeatYearly);
      setAllDay(meta.defaultAllDay);
      if (!meta.defaultAllDay) {
        setStartTime(meta.defaultStartTime);
        setEndTime(meta.defaultEndTime);
      } else {
        setStartTime('');
        setEndTime('');
      }
    }
  };

  const handleDateChange = (isoVal: string) => {
    if (!isoVal) {
      setDateStr('');
      return;
    }
    const info = isoInputToDateInfo(isoVal);
    if (info) {
      setDateStr(info.dateStr);
      setWeekdayKey(info.weekdayKey);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 120);
    const parsedDate = parseFlexibleStudyDate(dateStr);
    if (!cleanTitle || !parsedDate) return;

    onHaptic();
    await onSave({
      id: editingEvent?.id || undefined,
      title: cleanTitle,
      category,
      dateStr: parsedDate.dateStr.slice(0, 20),
      weekdayKey: parsedDate.weekdayKey,
      allDay,
      startTime: allDay ? '' : startTime.trim().slice(0, 10),
      endTime: allDay ? '' : endTime.trim().slice(0, 10),
      location: location.trim().slice(0, 100),
      repeatYearly,
      note: note.trim().slice(0, 240)
    });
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
        aria-labelledby="event-modal-title"
        className="soft-glass-modal relative z-10 w-full sm:max-w-xl md:max-w-[660px] rounded-t-[26px] sm:rounded-[26px] overflow-hidden max-h-[92vh] flex flex-col animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 py-4 bg-white/35 dark:bg-white/[0.03] border-b border-white/60 dark:border-white/10 flex items-center justify-between">
          <h2
            id="event-modal-title"
            className="text-[16px] sm:text-[17.5px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            {editingEvent ? 'Chỉnh sửa sự kiện cá nhân' : 'Thêm sự kiện cá nhân'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto soft-glass-scroll flex flex-col gap-4">
          {/* Category Selector */}
          <div>
            <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
              Loại sự kiện
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {PERSONAL_EVENT_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-[10px] text-[12px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978]'
                        : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                    <span className="truncate">{cat.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Event Title */}
          <div>
            <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Tên sự kiện *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'wedding'
                  ? 'VD: Đám cưới bạn Minh, Tiệc cưới anh Tuấn...'
                  : category === 'birthday'
                  ? 'VD: Sinh nhật mẹ, Sinh nhật người yêu...'
                  : 'VD: Họp mặt gia đình, Khám sức khỏe...'
              }
              className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />
          </div>

          {/* Date + Repeat Yearly */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Ngày diễn ra *
              </label>
              <input
                type="date"
                required
                value={dateStrToIsoInput(dateStr)}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2.5 h-[38px] px-3 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={repeatYearly}
                  onChange={(e) => setRepeatYearly(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#0B57D0] cursor-pointer"
                />
                <span className="text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Lặp lại hàng năm
                </span>
              </label>
            </div>
          </div>

          {/* Quick Time Presets */}
          <div>
            <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
              Khung giờ nhanh
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EVENT_TIME_PRESETS.map((preset) => {
                const isSelected =
                  (preset.allDay && allDay) ||
                  (!preset.allDay &&
                    !allDay &&
                    startTime === preset.startTime &&
                    endTime === preset.endTime);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setAllDay(preset.allDay);
                      setStartTime(preset.startTime);
                      setEndTime(preset.endTime);
                    }}
                    className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Start / End Time */}
          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                  Giờ kết thúc
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Location & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Địa điểm
              </label>
              <input
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="VD: Trung tâm tiệc cưới, Quê nhà..."
                className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Ghi chú
              </label>
              <input
                type="text"
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Xin đổi ca, chuẩn bị quà..."
                className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </div>
          </div>

          {/* LIVE CONFLICT CHECKER PREVIEW */}
          {dateStr && (
            <div
              className={`rounded-[11px] border px-3.5 py-2.5 text-[12.5px] ${
                draftConflicts.total > 0
                  ? 'bg-delete-red/8 border-delete-red/30 text-delete-red'
                  : 'bg-sync-green/8 border-sync-green/25 text-sync-green'
              }`}
            >
              {draftConflicts.total > 0 ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      warning
                    </span>
                    <span>Phát hiện {draftConflicts.total} lịch bị trùng vào ngày này:</span>
                  </div>
                  <ul className="pl-6 list-disc space-y-0.5 text-[12px]">
                    {draftConflicts.workShifts.map((sh) => (
                      <li key={sh.id}>
                        Lịch làm việc: <strong>{sh.shiftName}</strong>
                        {sh.timeRange ? ` (${sh.timeRange})` : ''}
                      </li>
                    ))}
                    {draftConflicts.studyClasses.map((st) => (
                      <li key={st.id}>
                        Lịch học: <strong>{st.subject}</strong>
                        {formatStudyTimeRange(st)
                          ? ` (${STUDY_SESSION_SHORT[st.session]} ${formatStudyTimeRange(st)})`
                          : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 font-medium">
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    verified
                  </span>
                  <span>Trống lịch — không trùng lịch làm việc và lịch học hiện tại.</span>
                </div>
              )}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !dateStr}
              className="px-4 py-2 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold disabled:opacity-45 transition-all cursor-pointer"
            >
              {editingEvent ? 'Lưu thay đổi' : 'Lưu sự kiện'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
