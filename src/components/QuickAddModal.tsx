import React, { useEffect, useState } from 'react';
import { BottomSheetModal } from './BottomSheetModal';
import {
  PersonalEvent,
  ScheduleEntry,
  ShiftCategory,
  StudyEntry,
  StudyMode,
  StudySession,
  TaskPriority
} from '../types';
import {
  ParsedScheduleItem,
  SHIFT_TYPE_LABELS,
  WEEKDAY_DISPLAY,
  WEEKDAY_ORDER,
  getWeekdayKeyFromDate,
  parsePastedSchedule
} from '../utils/scheduleParser';
import {
  ParsedStudyItem,
  STUDY_SESSION_LABELS,
  STUDY_WEEKDAYS,
  computeStudySortOrder,
  inferSessionFromTime,
  parsePastedStudyScheduleDetailed
} from '../utils/studyParser';
import { ParsedPersonalEventItem } from '../utils/eventHelpers';
import { PersonalEventModal } from './PersonalEventModal';
import { PastePersonalEventsModal } from './PastePersonalEventsModal';
import { AppTab } from './HeaderBar';
import { getTodayDateKey } from '../utils/reportHelpers';

type QuickAddSection = 'menu' | 'task' | 'schedule' | 'study';

interface QuickAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  workSchedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  personalEvents: PersonalEvent[];
  onOpenAddTool: () => void;
  onAddTask: (data: {
    title: string;
    priority: TaskPriority;
    dueDate?: string;
    dueTime?: string;
    note?: string;
  }) => Promise<void> | void;
  onSaveSingleSchedule: (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedSchedule: (
    entries: ParsedScheduleItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onSaveSingleStudy: (
    entry: Omit<StudyEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedStudy: (
    entries: ParsedStudyItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onSavePersonalEvent: (
    event: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedPersonalEvents: (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onNavigateTab: (tab: AppTab) => void;
  onHaptic: () => void;
}

const DEFAULT_SHIFT_TIMES: Record<ShiftCategory, string> = {
  morning: '08:00 - 15:00',
  afternoon: '15:00 - 22:00',
  full: '08:00 - 22:00',
  off: '',
  other: ''
};

const DEFAULT_SHIFT_NAMES: Record<ShiftCategory, string> = {
  morning: 'Ca 7 CPS',
  afternoon: 'Ca 8 CPS',
  full: 'Full ca',
  off: 'OFF',
  other: 'Ca khác'
};

function getTodayShort(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  onClose,
  workSchedules,
  studyEntries,
  personalEvents,
  onOpenAddTool,
  onAddTask,
  onSaveSingleSchedule,
  onSavePastedSchedule,
  onSaveSingleStudy,
  onSavePastedStudy,
  onSavePersonalEvent,
  onSavePastedPersonalEvents,
  onNavigateTab,
  onHaptic
}) => {
  const [section, setSection] = useState<QuickAddSection>('menu');

  // Delegated modals for Personal Events (kept outside isOpen so they stay open when menu closes)
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isPasteEventModalOpen, setIsPasteEventModalOpen] = useState(false);

  // Task quick form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDueDate, setTaskDueDate] = useState<string>(() => getTodayDateKey());
  const [taskDueTime, setTaskDueTime] = useState('');
  const [taskNote, setTaskNote] = useState('');

  // Schedule quick form (manual or paste)
  const [scheduleMode, setScheduleMode] = useState<'single' | 'paste'>('single');
  const [shiftWeekday, setShiftWeekday] = useState<string>(() => getWeekdayKeyFromDate(new Date()));
  const [shiftDateStr, setShiftDateStr] = useState<string>(() => getTodayShort());
  const [shiftType, setShiftType] = useState<ShiftCategory>('morning');
  const [shiftName, setShiftName] = useState('Ca 7 CPS');
  const [shiftTimeRange, setShiftTimeRange] = useState('08:00 - 15:00');
  const [shiftPasteText, setShiftPasteText] = useState('');
  const [shiftPasteError, setShiftPasteError] = useState('');

  // Study quick form (manual or paste)
  const [studyModeTab, setStudyModeTab] = useState<'single' | 'paste'>('single');
  const [studySubject, setStudySubject] = useState('');
  const [studyWeekday, setStudyWeekday] = useState<string>(() => getWeekdayKeyFromDate(new Date()));
  const [studyDateStr, setStudyDateStr] = useState<string>(() => getTodayShort());
  const [studySession, setStudySession] = useState<StudySession>('morning');
  const [studyStartTime, setStudyStartTime] = useState('09:00');
  const [studyEndTime, setStudyEndTime] = useState('11:00');
  const [studyFormat, setStudyFormat] = useState<StudyMode>('online');
  const [studyRoom, setStudyRoom] = useState('');
  const [studyPasteText, setStudyPasteText] = useState('');
  const [studyPasteError, setStudyPasteError] = useState('');

  // Reset to main menu each time the launcher opens
  useEffect(() => {
    if (isOpen) {
      setSection('menu');
      setTaskTitle('');
      setTaskPriority('medium');
      setTaskDueDate(getTodayDateKey());
      setTaskDueTime('');
      setTaskNote('');
      setScheduleMode('single');
      setShiftWeekday(getWeekdayKeyFromDate(new Date()));
      setShiftDateStr(getTodayShort());
      setShiftType('morning');
      setShiftName('Ca 7 CPS');
      setShiftTimeRange('08:00 - 15:00');
      setShiftPasteText('');
      setShiftPasteError('');
      setStudyModeTab('single');
      setStudySubject('');
      setStudyWeekday(getWeekdayKeyFromDate(new Date()));
      setStudyDateStr(getTodayShort());
      setStudySession('morning');
      setStudyStartTime('09:00');
      setStudyEndTime('11:00');
      setStudyFormat('online');
      setStudyRoom('');
      setStudyPasteText('');
      setStudyPasteError('');
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (section !== 'menu') {
          setSection('menu');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, section, onClose]);

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onHaptic();
    await onAddTask({
      title: taskTitle.trim(),
      priority: taskPriority,
      dueDate: taskDueDate || getTodayDateKey(),
      dueTime: taskDueTime.trim(),
      note: taskNote.trim()
    });
    onClose();
  };

  const handleSubmitSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    onHaptic();
    if (scheduleMode === 'paste') {
      const parsed = parsePastedSchedule(shiftPasteText);
      if (parsed.entries.length === 0) {
        setShiftPasteError('Chưa nhận diện được ca làm nào. Hãy dán lịch có thứ/ngày và tên ca.');
        return;
      }
      await onSavePastedSchedule(parsed.entries, 'append');
      onClose();
      return;
    }

    const cleanDate = shiftDateStr.trim();
    const dayPrefix = WEEKDAY_DISPLAY[shiftWeekday] || shiftWeekday;
    const autoLabel = cleanDate ? `${dayPrefix} (${cleanDate})` : dayPrefix;
    await onSaveSingleSchedule({
      dayLabel: autoLabel.slice(0, 60),
      dateStr: cleanDate.slice(0, 20),
      weekdayKey: shiftWeekday,
      shiftName: (shiftName.trim() || SHIFT_TYPE_LABELS[shiftType]).slice(0, 80),
      shiftType,
      timeRange: shiftTimeRange.trim().slice(0, 60),
      note: '',
      sortOrder: shiftWeekday in WEEKDAY_ORDER ? WEEKDAY_ORDER[shiftWeekday] : workSchedules.length
    });
    onClose();
  };

  const handleSubmitStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    onHaptic();
    if (studyModeTab === 'paste') {
      const parsed = parsePastedStudyScheduleDetailed(studyPasteText);
      if (parsed.entries.length === 0) {
        setStudyPasteError('Chưa nhận diện được lịch học nào. Hãy dán nội dung có ngày/thứ và môn học.');
        return;
      }
      await onSavePastedStudy(parsed.entries, 'append');
      onClose();
      return;
    }

    const cleanSubject = studySubject.trim();
    if (!cleanSubject) return;
    const inferredSession = studyStartTime ? inferSessionFromTime(studyStartTime) : studySession;
    await onSaveSingleStudy({
      subject: cleanSubject.slice(0, 120),
      weekdayKey: studyWeekday,
      session: inferredSession,
      startTime: studyStartTime.trim().slice(0, 10),
      endTime: studyEndTime.trim().slice(0, 10),
      periods: '',
      room: studyRoom.trim().slice(0, 80),
      instructor: '',
      mode: studyFormat,
      dateStr: studyDateStr.trim().slice(0, 20),
      note: '',
      color: studyFormat === 'exam' ? 'rose' : studyFormat === 'online' ? 'cobalt' : 'emerald',
      sortOrder: computeStudySortOrder(studyWeekday, inferredSession, studyStartTime)
    });
    onClose();
  };

  const quickItems = [
    {
      id: 'tool',
      title: 'Thêm liên kết',
      subtitle: 'Công cụ, trang web',
      icon: 'link',
      iconClass: 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]',
      onClick: () => {
        onHaptic();
        onClose();
        onOpenAddTool();
      }
    },
    {
      id: 'task',
      title: 'Việc cần làm',
      subtitle: 'Checklist trong ca',
      icon: 'check_circle',
      iconClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      onClick: () => {
        onHaptic();
        setSection('task');
      }
    },
    {
      id: 'event',
      title: 'Sự kiện cá nhân',
      subtitle: 'Cưới hỏi, sinh nhật...',
      icon: 'celebration',
      iconClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
      onClick: () => {
        onHaptic();
        onClose();
        setIsEventModalOpen(true);
      }
    },
    {
      id: 'schedule',
      title: 'Lịch làm việc',
      subtitle: 'Thêm ca / Dán lịch',
      icon: 'calendar_month',
      iconClass: 'bg-amber-500/14 text-amber-600 dark:text-amber-400',
      onClick: () => {
        onHaptic();
        setSection('schedule');
      }
    },
    {
      id: 'study',
      title: 'Lịch học / Đào tạo',
      subtitle: 'Thêm buổi / Dán lịch',
      icon: 'school',
      iconClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
      onClick: () => {
        onHaptic();
        setSection('study');
      }
    },
    {
      id: 'paste-event',
      title: 'Dán sự kiện nhanh',
      subtitle: 'Tự tách nhiều ngày',
      icon: 'content_paste',
      iconClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
      onClick: () => {
        onHaptic();
        onClose();
        setIsPasteEventModalOpen(true);
      }
    }
  ];

  return (
    <>
      <BottomSheetModal
        isOpen={isOpen}
        onClose={onClose}
        ariaLabelledBy="quick-add-modal-title"
        panelClassName="sm:max-w-xl md:max-w-[680px] max-h-[88vh] overflow-y-auto soft-glass-scroll flex flex-col pb-[max(16px,env(safe-area-inset-bottom))] sm:pb-2"
      >
            {/* Header */}
            <div className="px-4 sm:px-6 py-3 sm:py-4 bg-white/35 dark:bg-white/[0.03] border-b border-white/60 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {section !== 'menu' && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setSection('menu');
                    }}
                    aria-label="Quay lại"
                    className="w-8 h-8 sm:w-9 sm:h-9 -ml-1 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      arrow_back
                    </span>
                  </button>
                )}
                <h2
                  id="quick-add-modal-title"
                  className="text-[15.5px] sm:text-[17.5px] font-bold text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  {section === 'menu'
                    ? 'Thêm nhanh'
                    : section === 'task'
                    ? 'Thêm việc cần làm'
                    : section === 'schedule'
                    ? 'Thêm lịch làm việc'
                    : 'Thêm lịch học / Đào tạo'}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="hidden sm:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* MENU VIEW */}
            {section === 'menu' && (
              <div className="p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                  {quickItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className="soft-glass-subcard flex items-center gap-3 sm:gap-3.5 p-3 sm:p-4 rounded-[16px] sm:rounded-[18px] hover:bg-white/75 dark:hover:bg-white/[0.09] hover:border-light-primary/45 dark:hover:border-dark-primary/45 active:scale-[0.98] transition-all text-left cursor-pointer"
                    >
                      <div
                        className={`w-10 h-10 sm:w-12 sm:h-12 rounded-[12px] sm:rounded-[14px] flex items-center justify-center shrink-0 ${item.iconClass}`}
                      >
                        <span className="material-symbols-outlined text-[21px] sm:text-[24px]" aria-hidden="true">
                          {item.icon}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] sm:text-[14.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] sm:text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Quick Report Shortcut */}
                <button
                  type="button"
                  onClick={() => {
                    onHaptic();
                    onClose();
                    onNavigateTab('reports');
                  }}
                  className="soft-glass-subcard w-full px-4 py-3 sm:py-3.5 rounded-[14px] sm:rounded-[16px] hover:bg-white/75 dark:hover:bg-white/[0.09] flex items-center justify-between gap-2 text-[12.5px] sm:text-[13.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[18px] sm:text-[20px]" aria-hidden="true">
                      description
                    </span>
                    <span>Mở báo cáo nhanh theo khung giờ</span>
                  </span>
                  <span className="material-symbols-outlined text-[17px] sm:text-[19px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            )}

            {/* TASK SUB-FORM */}
            {section === 'task' && (
              <form onSubmit={handleSubmitTask} className="p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Nội dung công việc *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={200}
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="VD: Kiểm kê máy, đăng bài seeding..."
                    className="w-full rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2.5 text-[13.5px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Mức ưu tiên
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'medium', label: 'Thường' },
                          { id: 'high', label: 'Gấp' }
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setTaskPriority(p.id)}
                          className={`h-9 rounded-[10px] border text-[12px] font-semibold transition-colors cursor-pointer ${
                            taskPriority === p.id
                              ? p.id === 'high'
                                ? 'bg-delete-red/10 text-delete-red border-delete-red/35'
                                : 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978]'
                              : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Giờ / Ca
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={taskDueTime}
                      onChange={(e) => setTaskDueTime(e.target.value)}
                      placeholder="VD: 12h, 8h-15h"
                      className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Ngày hiện việc (đến ngày mới hiện, hết ngày tự xoá)
                    </label>
                    <div className="flex items-center gap-1">
                      {(() => {
                        const todayKey = getTodayDateKey();
                        const tomorrowDate = new Date();
                        tomorrowDate.setDate(tomorrowDate.getDate() + 1);
                        const tomorrowKey = getTodayDateKey(tomorrowDate);
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => setTaskDueDate(todayKey)}
                              className={`px-2 py-0.5 rounded-[7px] text-[11px] font-semibold cursor-pointer transition-colors ${
                                taskDueDate === todayKey
                                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                              }`}
                            >
                              Hôm nay
                            </button>
                            <button
                              type="button"
                              onClick={() => setTaskDueDate(tomorrowKey)}
                              className={`px-2 py-0.5 rounded-[7px] text-[11px] font-semibold cursor-pointer transition-colors ${
                                taskDueDate === tomorrowKey
                                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                              }`}
                            >
                              Ngày mai
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                  <input
                    type="date"
                    min={getTodayDateKey()}
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value || getTodayDateKey())}
                    className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Ghi chú (tuỳ chọn)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={taskNote}
                    onChange={(e) => setTaskNote(e.target.value)}
                    placeholder="Ghi chú thêm nếu cần..."
                    className="w-full rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!taskTitle.trim()}
                  className="mt-1 w-full h-10 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13.5px] font-semibold disabled:opacity-45 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
                >
                  Lưu việc cần làm
                </button>
              </form>
            )}

            {/* WORK SCHEDULE SUB-FORM */}
            {section === 'schedule' && (
              <form onSubmit={handleSubmitSchedule} className="p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4">
                <div className="grid grid-cols-2 p-1 rounded-[11px] bg-light-surface-variant dark:bg-dark-surface-variant gap-1">
                  <button
                    type="button"
                    onClick={() => setScheduleMode('single')}
                    className={`py-1.5 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      scheduleMode === 'single'
                        ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-2xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Thêm 1 ca
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleMode('paste');
                      setShiftPasteError('');
                    }}
                    className={`py-1.5 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      scheduleMode === 'paste'
                        ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-2xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Dán lịch nhanh
                  </button>
                </div>

                {scheduleMode === 'single' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Thứ
                        </label>
                        <select
                          value={shiftWeekday}
                          onChange={(e) => setShiftWeekday(e.target.value)}
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2.5 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        >
                          {STUDY_WEEKDAYS.map((wk) => (
                            <option key={wk} value={wk}>
                              {WEEKDAY_DISPLAY[wk] || wk}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Ngày (DD/MM)
                        </label>
                        <input
                          type="text"
                          value={shiftDateStr}
                          onChange={(e) => setShiftDateStr(e.target.value)}
                          placeholder="14/12"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Chọn nhanh loại ca
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['morning', 'afternoon', 'full', 'off'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setShiftType(st);
                              setShiftName(DEFAULT_SHIFT_NAMES[st]);
                              setShiftTimeRange(DEFAULT_SHIFT_TIMES[st]);
                            }}
                            className={`py-1.5 rounded-[9px] border text-[11.5px] font-semibold transition-colors cursor-pointer ${
                              shiftType === st
                                ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978]'
                                : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {st === 'morning'
                              ? 'Ca sáng'
                              : st === 'afternoon'
                              ? 'Ca chiều'
                              : st === 'full'
                              ? 'Full ca'
                              : 'OFF'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Tên ca
                        </label>
                        <input
                          type="text"
                          value={shiftName}
                          onChange={(e) => setShiftName(e.target.value)}
                          placeholder="Ca 7 CPS"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Khung giờ
                        </label>
                        <input
                          type="text"
                          value={shiftTimeRange}
                          onChange={(e) => setShiftTimeRange(e.target.value)}
                          placeholder="08:00 - 15:00"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <textarea
                      rows={5}
                      value={shiftPasteText}
                      onChange={(e) => {
                        setShiftPasteText(e.target.value);
                        setShiftPasteError('');
                      }}
                      placeholder={'Dán tin nhắn lịch làm việc vào đây...\nVD:\nThứ 2 (14/12): Ca 7 CPS (08:00 - 15:00)\nThứ 3 (15/12): Ca 8 CPS (15:00 - 22:00)'}
                      className="w-full rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background p-3 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                    {shiftPasteError && (
                      <p className="text-[12px] text-delete-red font-medium">{shiftPasteError}</p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  className="mt-1 w-full h-10 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13.5px] font-semibold hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
                >
                  {scheduleMode === 'paste' ? 'Tách & lưu lịch làm việc' : 'Lưu ca làm việc'}
                </button>
              </form>
            )}

            {/* STUDY SCHEDULE SUB-FORM */}
            {section === 'study' && (
              <form onSubmit={handleSubmitStudy} className="p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4">
                <div className="grid grid-cols-2 p-1 rounded-[11px] bg-light-surface-variant dark:bg-dark-surface-variant gap-1">
                  <button
                    type="button"
                    onClick={() => setStudyModeTab('single')}
                    className={`py-1.5 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      studyModeTab === 'single'
                        ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-2xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Thêm 1 buổi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudyModeTab('paste');
                      setStudyPasteError('');
                    }}
                    className={`py-1.5 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      studyModeTab === 'paste'
                        ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-2xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Dán lịch học
                  </button>
                </div>

                {studyModeTab === 'single' ? (
                  <>
                    <div className="flex flex-col gap-1">
                      <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Môn học / Nội dung đào tạo *
                      </label>
                      <input
                        type="text"
                        required
                        autoFocus
                        maxLength={120}
                        value={studySubject}
                        onChange={(e) => setStudySubject(e.target.value)}
                        placeholder="VD: Đào tạo nghiệp vụ AIO..."
                        className="w-full rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Thứ
                        </label>
                        <select
                          value={studyWeekday}
                          onChange={(e) => setStudyWeekday(e.target.value)}
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2.5 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        >
                          {STUDY_WEEKDAYS.map((wk) => (
                            <option key={wk} value={wk}>
                              {WEEKDAY_DISPLAY[wk] || wk}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Ngày (DD/MM)
                        </label>
                        <input
                          type="text"
                          value={studyDateStr}
                          onChange={(e) => setStudyDateStr(e.target.value)}
                          placeholder="16/12"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Bắt đầu
                        </label>
                        <input
                          type="text"
                          value={studyStartTime}
                          onChange={(e) => setStudyStartTime(e.target.value)}
                          placeholder="09:00"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2.5 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Kết thúc
                        </label>
                        <input
                          type="text"
                          value={studyEndTime}
                          onChange={(e) => setStudyEndTime(e.target.value)}
                          placeholder="11:00"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2.5 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Buổi
                        </label>
                        <select
                          value={studySession}
                          onChange={(e) => setStudySession(e.target.value as StudySession)}
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2 text-[12.5px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        >
                          {(['morning', 'afternoon', 'evening'] as const).map((s) => (
                            <option key={s} value={s}>
                              {STUDY_SESSION_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Hình thức
                        </label>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'online', label: 'Online' },
                              { id: 'offline', label: 'Trực tiếp' },
                              { id: 'exam', label: 'Thi' }
                            ] as const
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setStudyFormat(m.id)}
                              className={`h-9 rounded-[9px] border text-[11px] font-semibold transition-colors cursor-pointer ${
                                studyFormat === m.id
                                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978]'
                                  : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Phòng / Địa điểm
                        </label>
                        <input
                          type="text"
                          value={studyRoom}
                          onChange={(e) => setStudyRoom(e.target.value)}
                          placeholder="Zoom / P.302"
                          className="w-full h-9 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <textarea
                      rows={5}
                      value={studyPasteText}
                      onChange={(e) => {
                        setStudyPasteText(e.target.value);
                        setStudyPasteError('');
                      }}
                      placeholder={'Dán lịch học hoặc lịch đào tạo vào đây...\nVD: Thứ 4 (16/12) 09:00 Đào tạo nghiệp vụ AIO (Online)'}
                      className="w-full rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background p-3 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                    {studyPasteError && (
                      <p className="text-[12px] text-delete-red font-medium">{studyPasteError}</p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={studyModeTab === 'single' && !studySubject.trim()}
                  className="mt-1 w-full h-10 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13.5px] font-semibold disabled:opacity-45 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
                >
                  {studyModeTab === 'paste' ? 'Tách & lưu lịch học' : 'Lưu lịch học'}
                </button>
              </form>
            )}
      </BottomSheetModal>

      {/* Delegated Full Personal Event Modals (work seamlessly from any tab) */}
      <PersonalEventModal
        isOpen={isEventModalOpen}
        editingEvent={null}
        presetCategory="wedding"
        workSchedules={workSchedules}
        studyEntries={studyEntries}
        onClose={() => setIsEventModalOpen(false)}
        onSave={onSavePersonalEvent}
        onHaptic={onHaptic}
      />

      <PastePersonalEventsModal
        isOpen={isPasteEventModalOpen}
        existingCount={personalEvents.length}
        workSchedules={workSchedules}
        studyEntries={studyEntries}
        onClose={() => setIsPasteEventModalOpen(false)}
        onSavePasted={onSavePastedPersonalEvents}
        onHaptic={onHaptic}
      />
    </>
  );
};
