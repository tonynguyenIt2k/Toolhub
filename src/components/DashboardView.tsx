import React, { useState, useMemo } from 'react';
import {
  TaskItem,
  TaskPriority,
  ScheduleEntry,
  ShiftCategory,
  StudyEntry,
  PersonalEvent
} from '../types';
import {
  ParsedScheduleItem,
  SHIFT_TYPE_LABELS,
  WEEKDAY_DISPLAY,
  WEEKDAY_ORDER,
  parsePastedSchedule,
  isScheduleEntryToday,
  sortScheduleEntries,
  formatScheduleForCopy,
  getWeekdayKeyFromDate,
  normalizeDateStr
} from '../utils/scheduleParser';
import {
  STUDY_SESSION_SHORT,
  formatStudyTimeRange,
  getRelativeDateLabel,
  isStudyEntryToday,
  sortStudyEntries
} from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  ParsedPersonalEventItem,
  findEventConflicts,
  findPersonalEventsOnWorkShiftDay,
  findStudyEntriesOnWorkShiftDay,
  formatEventTimeDisplay,
  getEffectiveEventDate,
  getEventCountdownBadge,
  sortPersonalEvents
} from '../utils/eventHelpers';
import {
  HOURLY_SLOTS,
  HourlySlot,
  HourlySlotsMap,
  HourlyReportData,
  hasHourlySlotActivity
} from '../utils/reportHelpers';
import { StepperControl } from './StepperControl';
import { PersonalEventModal } from './PersonalEventModal';
import { PastePersonalEventsModal } from './PastePersonalEventsModal';
import {
  AnimatedGaugeIcon,
  AnimatedCheckCircleIcon,
  AnimatedCalendarIcon,
  AnimatedChecklistIcon,
  AnimatedCopyIcon,
  AnimatedPasteIcon,
  AnimatedReportIcon,
  AnimatedPlusIcon,
  AnimatedStudyIcon
} from './AnimatedIcons';

interface DashboardViewProps {
  tasks: TaskItem[];
  schedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  personalEvents: PersonalEvent[];
  hourlyData: HourlyReportData;
  hourlySlots: HourlySlotsMap;
  onChangeHourly: (next: HourlyReportData) => void;
  onCopyHourly: (slot?: HourlySlot) => void;
  completedSlotsToday: number[];
  completedShiftsToday: string[];
  onAddTask: (data: {
    title: string;
    priority: TaskPriority;
    dueTime?: string;
    note?: string;
  }) => Promise<void> | void;
  onToggleTask: (id: string) => Promise<void> | void;
  onUpdateTask: (
    id: string,
    data: { title: string; priority: TaskPriority; dueTime?: string; note?: string }
  ) => Promise<void> | void;
  onDeleteTask: (id: string) => Promise<void> | void;
  onClearCompletedTasks: () => Promise<void> | void;
  onSavePastedSchedule: (
    entries: ParsedScheduleItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onSaveSingleSchedule: (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeleteSchedule: (id: string) => Promise<void> | void;
  onRequestClearSchedule: () => void;
  onSavePersonalEvent: (
    event: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedPersonalEvents: (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onDeletePersonalEvent: (id: string) => Promise<void> | void;
  onOpenReports: () => void;
  onOpenStudy: () => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}

const PRIORITY_META: Record<TaskPriority, { label: string; className: string }> = {
  high: {
    label: 'Gấp',
    className: 'bg-delete-red/10 text-delete-red border-delete-red/25'
  },
  medium: {
    label: 'Thường',
    className:
      'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
  },
  low: {
    label: 'Thấp',
    className:
      'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
  }
};

const SHIFT_BADGE_STYLES: Record<ShiftCategory, string> = {
  morning:
    'bg-pin-amber/12 text-pin-amber border-pin-amber/25',
  afternoon:
    'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-light-primary/20 dark:border-dark-primary/25',
  full:
    'bg-sync-green/12 text-sync-green border-sync-green/25',
  off:
    'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant',
  other:
    'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
};

const SHIFT_ICONS: Record<ShiftCategory, string> = {
  morning: 'wb_sunny',
  afternoon: 'wb_twilight',
  full: 'schedule',
  off: 'event_busy',
  other: 'work_history'
};

function getTodayLabelVi(now: Date): string {
  const wk = getWeekdayKeyFromDate(now);
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${WEEKDAY_DISPLAY[wk] || wk}, ${dd}/${mm}`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  tasks,
  schedules,
  studyEntries,
  personalEvents,
  hourlyData,
  hourlySlots,
  onChangeHourly,
  onCopyHourly,
  completedSlotsToday,
  completedShiftsToday,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onClearCompletedTasks,
  onSavePastedSchedule,
  onSaveSingleSchedule,
  onDeleteSchedule,
  onRequestClearSchedule,
  onSavePersonalEvent,
  onSavePastedPersonalEvents,
  onDeletePersonalEvent,
  onOpenReports,
  onOpenStudy,
  onCopyText,
  onHaptic
}) => {
  const now = new Date();
  const todayLabel = getTodayLabelVi(now);

  // Task quick-add & filter state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDueTime, setNewTaskDueTime] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [taskFilter, setTaskFilter] = useState<'pending' | 'all' | 'done'>('pending');
  const [copiedHourly, setCopiedHourly] = useState(false);

  // Edit Task modal state
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskPriority, setEditTaskPriority] = useState<TaskPriority>('medium');
  const [editTaskDueTime, setEditTaskDueTime] = useState('');
  const [editTaskNote, setEditTaskNote] = useState('');

  // Paste Schedule modal state
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const [selectedEmployeeIdx, setSelectedEmployeeIdx] = useState(0);
  const [pasteSaveMode, setPasteSaveMode] = useState<'replace' | 'append'>('replace');
  const [clipboardError, setClipboardError] = useState('');

  // Manual Add / Edit Shift modal state
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftWeekdayKey, setShiftWeekdayKey] = useState<string>(getWeekdayKeyFromDate(now));
  const [shiftDateStr, setShiftDateStr] = useState('');
  const [shiftDayLabel, setShiftDayLabel] = useState('');
  const [shiftType, setShiftType] = useState<ShiftCategory>('morning');
  const [shiftName, setShiftName] = useState('Ca sáng');
  const [shiftTimeRange, setShiftTimeRange] = useState('');
  const [shiftNote, setShiftNote] = useState('');

  // Personal Event modal state (embedded in Lịch làm việc)
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isPasteEventModalOpen, setIsPasteEventModalOpen] = useState(false);
  const [editingPersonalEvent, setEditingPersonalEvent] = useState<PersonalEvent | null>(null);
  const [eventPresetDateStr, setEventPresetDateStr] = useState('');
  const [showAllDashboardEvents, setShowAllDashboardEvents] = useState(false);

  // Derived Task metrics & sorted list
  const completedTasksCount = useMemo(() => tasks.filter((t) => t.completed).length, [tasks]);
  const pendingTasksCount = tasks.length - completedTasksCount;
  const taskProgressPct = tasks.length > 0 ? Math.round((completedTasksCount / tasks.length) * 100) : 0;

  const visibleTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
    const filtered = tasks.filter((t) => {
      if (taskFilter === 'pending') return !t.completed;
      if (taskFilter === 'done') return t.completed;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const pDiff = priorityRank[a.priority] - priorityRank[b.priority];
      if (pDiff !== 0) return pDiff;
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });
  }, [tasks, taskFilter]);

  // Derived Schedule sorted list & today's shift + today's study classes
  const sortedSchedules = useMemo(() => sortScheduleEntries(schedules), [schedules]);
  const todaySchedule = useMemo(
    () => sortedSchedules.find((entry) => isScheduleEntryToday(entry)) || null,
    [sortedSchedules]
  );
  const sortedStudyEntries = useMemo(() => sortStudyEntries(studyEntries), [studyEntries]);
  const todayStudyEntries = useMemo(
    () => sortedStudyEntries.filter((entry) => isStudyEntryToday(entry)),
    [sortedStudyEntries]
  );
  const nextUpcomingStudy = useMemo(() => {
    if (todayStudyEntries.length > 0) return null;
    for (const entry of sortedStudyEntries) {
      const rel = getRelativeDateLabel(entry.dateStr);
      if (rel && rel.tone === 'upcoming') {
        return { entry, rel };
      }
    }
    return null;
  }, [sortedStudyEntries, todayStudyEntries]);

  const upcomingPersonalEvents = useMemo(() => {
    return sortPersonalEvents(personalEvents).filter((ev) => {
      const eff = getEffectiveEventDate(ev);
      return eff ? eff.diffDays >= 0 : true;
    });
  }, [personalEvents]);

  const personalEventConflictCount = useMemo(() => {
    let count = 0;
    for (const ev of personalEvents) {
      if (findEventConflicts(ev, schedules, studyEntries).total > 0) {
        count += 1;
      }
    }
    return count;
  }, [personalEvents, schedules, studyEntries]);

  const openNewEventModal = (presetDate = '') => {
    setEditingPersonalEvent(null);
    setEventPresetDateStr(presetDate);
    setIsEventModalOpen(true);
  };

  const openEditEventModal = (ev: PersonalEvent) => {
    setEditingPersonalEvent(ev);
    setEventPresetDateStr('');
    setIsEventModalOpen(true);
  };

  // Live parser output for Smart Paste modal
  const parseResult = useMemo(() => parsePastedSchedule(pasteRawText), [pasteRawText]);
  const activeParsedEntries = useMemo(() => {
    if (parseResult.employeeRows && parseResult.employeeRows.length > 0) {
      const safeIdx = Math.min(selectedEmployeeIdx, parseResult.employeeRows.length - 1);
      return parseResult.employeeRows[safeIdx]?.entries || [];
    }
    return parseResult.entries;
  }, [parseResult, selectedEmployeeIdx]);

  // Handlers
  const handleSubmitQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    onHaptic();
    await onAddTask({
      title,
      priority: newTaskPriority,
      dueTime: newTaskDueTime.trim() || undefined
    });
    setNewTaskTitle('');
    setNewTaskDueTime('');
    setNewTaskPriority('medium');
    if (taskFilter === 'done') {
      setTaskFilter('pending');
    }
  };

  const openEditTaskModal = (task: TaskItem) => {
    setEditingTask(task);
    setEditTaskTitle(task.title);
    setEditTaskPriority(task.priority);
    setEditTaskDueTime(task.dueTime || '');
    setEditTaskNote(task.note || '');
  };

  const handleSaveEditTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editTaskTitle.trim()) return;
    onHaptic();
    await onUpdateTask(editingTask.id, {
      title: editTaskTitle.trim(),
      priority: editTaskPriority,
      dueTime: editTaskDueTime.trim() || undefined,
      note: editTaskNote.trim() || undefined
    });
    setEditingTask(null);
  };

  const handleReadClipboard = async () => {
    setClipboardError('');
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setPasteRawText(text);
        setSelectedEmployeeIdx(0);
        onHaptic();
      } else {
        setClipboardError('Bộ nhớ tạm đang trống. Hãy sao chép lịch từ Zalo hoặc Excel trước.');
      }
    } catch {
      setClipboardError('Trình duyệt chặn đọc bộ nhớ tạm tự động. Hãy bấm vào ô dưới và chọn Dán (Ctrl+V).');
    }
  };

  const handleConfirmPasteSave = async () => {
    if (activeParsedEntries.length === 0) return;
    onHaptic();
    await onSavePastedSchedule(activeParsedEntries, schedules.length > 0 ? pasteSaveMode : 'replace');
    setIsPasteModalOpen(false);
    setPasteRawText('');
    setSelectedEmployeeIdx(0);
    setClipboardError('');
  };

  const openManualShiftModal = (entry?: ScheduleEntry) => {
    if (entry) {
      setEditingShiftId(entry.id);
      setShiftWeekdayKey(entry.weekdayKey || '');
      setShiftDateStr(entry.dateStr || '');
      setShiftDayLabel(entry.dayLabel);
      setShiftType(entry.shiftType);
      setShiftName(entry.shiftName);
      setShiftTimeRange(entry.timeRange || '');
      setShiftNote(entry.note || '');
    } else {
      const todayWk = getWeekdayKeyFromDate(new Date());
      setEditingShiftId(null);
      setShiftWeekdayKey(todayWk);
      setShiftDateStr('');
      setShiftDayLabel(WEEKDAY_DISPLAY[todayWk] || todayWk);
      setShiftType('morning');
      setShiftName('Ca sáng');
      setShiftTimeRange('');
      setShiftNote('');
    }
    setIsShiftModalOpen(true);
  };

  const handleSubmitManualShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedDate = shiftDateStr.trim() ? normalizeDateStr(shiftDateStr) || shiftDateStr.trim() : '';
    const autoLabel =
      shiftDayLabel.trim() ||
      (shiftWeekdayKey && cleanedDate
        ? `${WEEKDAY_DISPLAY[shiftWeekdayKey] || shiftWeekdayKey} (${cleanedDate})`
        : shiftWeekdayKey
        ? WEEKDAY_DISPLAY[shiftWeekdayKey] || shiftWeekdayKey
        : cleanedDate
        ? `Ngày ${cleanedDate}`
        : 'Ca làm việc');

    const cleanedShiftName = shiftName.trim() || SHIFT_TYPE_LABELS[shiftType];
    onHaptic();
    await onSaveSingleSchedule({
      id: editingShiftId || undefined,
      dayLabel: autoLabel.slice(0, 60),
      dateStr: cleanedDate.slice(0, 20),
      weekdayKey: shiftWeekdayKey.slice(0, 10),
      shiftName: cleanedShiftName.slice(0, 80),
      shiftType,
      timeRange: shiftTimeRange.trim().slice(0, 60),
      note: shiftNote.trim().slice(0, 200),
      sortOrder: shiftWeekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[shiftWeekdayKey] : schedules.length
    });
    setIsShiftModalOpen(false);
  };

  return (
    <div className="w-full flex flex-col gap-5">
      {/* Top 4-Card Daily Overview Strip */}
      <section aria-label="Tổng quan hôm nay" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 md:gap-3">
        {/* KPI 1: Ca hôm nay */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ca hôm nay · {todayLabel}
            </span>
            <AnimatedCalendarIcon size={26} className="shrink-0" />
          </div>

          {todaySchedule ? (
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                  {todaySchedule.shiftName}
                </p>
                {todaySchedule.timeRange ? (
                  <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
                    {todaySchedule.timeRange}
                  </p>
                ) : todaySchedule.note ? (
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">
                    {todaySchedule.note}
                  </p>
                ) : null}
              </div>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${SHIFT_BADGE_STYLES[todaySchedule.shiftType]}`}
              >
                Hôm nay
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chưa có lịch hôm nay
              </span>
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(true)}
                className="text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0 cursor-pointer"
              >
                Dán lịch
              </button>
            </div>
          )}
        </div>

        {/* KPI 2: Lịch học / Đào tạo */}
        <button
          type="button"
          onClick={onOpenStudy}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary rounded-[14px] p-3.5 flex flex-col justify-between gap-2 text-left transition-colors duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {todayStudyEntries.length > 0
                ? 'Lịch học hôm nay'
                : nextUpcomingStudy
                ? 'Lịch học sắp tới'
                : 'Lịch học'}
            </span>
            <AnimatedStudyIcon
              size={25}
              className="group-hover:scale-105 transition-transform shrink-0"
            />
          </div>

          {todayStudyEntries.length > 0 ? (
            <div className="w-full min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[16px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                  {todayStudyEntries[0].subject}
                </p>
                <span className="text-[11.5px] font-semibold text-light-primary dark:text-dark-primary shrink-0 tabular-nums">
                  {todayStudyEntries.length} buổi
                </span>
              </div>
              <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate tabular-nums">
                {[
                  formatStudyTimeRange(todayStudyEntries[0])
                    ? `${STUDY_SESSION_SHORT[todayStudyEntries[0].session]} ${formatStudyTimeRange(todayStudyEntries[0])}`
                    : todayStudyEntries[0].periods,
                  todayStudyEntries[0].room
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Xem lịch học'}
              </p>
            </div>
          ) : nextUpcomingStudy ? (
            <div className="w-full min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[15.5px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                  {nextUpcomingStudy.entry.subject}
                </p>
                <span className="text-[11.5px] font-semibold text-light-primary dark:text-dark-primary shrink-0 tabular-nums">
                  {nextUpcomingStudy.rel.label}
                </span>
              </div>
              <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate tabular-nums">
                {[
                  nextUpcomingStudy.entry.dateStr,
                  formatStudyTimeRange(nextUpcomingStudy.entry)
                    ? `${STUDY_SESSION_SHORT[nextUpcomingStudy.entry.session]} ${formatStudyTimeRange(nextUpcomingStudy.entry)}`
                    : '',
                  nextUpcomingStudy.entry.room
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-2 w-full">
              <span className="text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {studyEntries.length > 0 ? 'Chưa có buổi sắp tới' : 'Chưa có lịch học'}
              </span>
              <span className="text-[12px] font-semibold text-light-primary dark:text-dark-primary shrink-0">
                Mở lịch học
              </span>
            </div>
          )}
        </button>

        {/* KPI 2: Việc cần làm */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tiến độ việc cần làm
            </span>
            <AnimatedCheckCircleIcon
              size={26}
              pulseKey={completedTasksCount}
              className="shrink-0"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {completedTasksCount}/{tasks.length}
              </span>
              <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {tasks.length === 0
                  ? 'Chưa có việc'
                  : pendingTasksCount === 0
                  ? 'Hoàn thành hết'
                  : `Còn ${pendingTasksCount} việc`}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-light-surface-variant dark:bg-dark-surface-variant overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                style={{ width: `${taskProgressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* KPI 3: Báo cáo hôm nay */}
        <button
          type="button"
          onClick={onOpenReports}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary rounded-[14px] p-3.5 flex flex-col justify-between gap-2 text-left transition-colors duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Báo cáo hôm nay
            </span>
            <AnimatedReportIcon
              size={26}
              className="group-hover:scale-105 transition-transform shrink-0"
            />
          </div>
          <div className="w-full">
            <div className="flex items-baseline justify-between gap-2 w-full">
              <span className="text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {completedSlotsToday.length}/{HOURLY_SLOTS.length} khung
              </span>
              <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Ca nhập cũ: {completedShiftsToday.length}/2
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-light-surface-variant dark:bg-dark-surface-variant overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((completedSlotsToday.length / HOURLY_SLOTS.length) * 100)
                  )}%`
                }}
              />
            </div>
          </div>
        </button>
      </section>

      {/* Main Workspace: 2 columns on lg/xl, panoramic 3 columns side-by-side on 2xl monitors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 2xl:contents flex flex-col gap-5">
          {/* QUICK HOURLY COUNTER WIDGET */}
          <section
            aria-labelledby="quick-hourly-heading"
            className="2xl:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[16px] overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AnimatedGaugeIcon
                  size={25}
                  pulseKey={
                    hourlyData.htktCount +
                    hourlyData.consultExtraCount +
                    hourlyData.tradeInVisitCount +
                    hourlyData.tradeInSuccessCount
                  }
                  className="shrink-0"
                />
                <h2
                  id="quick-hourly-heading"
                  className="text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  Đếm nhanh khung {hourlyData.slot}h
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  onCopyHourly(hourlyData.slot);
                  setCopiedHourly(true);
                  window.setTimeout(() => setCopiedHourly(false), 1400);
                }}
                className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[12px] font-semibold active:scale-[0.97] transition-all shrink-0 cursor-pointer"
              >
                <AnimatedCopyIcon size={17} copied={copiedHourly} onSolidBg={false} />
                <span>{copiedHourly ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>

            {/* Compact Slot Picker */}
            <div className="px-3.5 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/50 dark:bg-dark-background/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {HOURLY_SLOTS.map((slot) => {
                const isSelected = hourlyData.slot === slot;
                const isDone = completedSlotsToday.includes(slot);
                const hasData = hasHourlySlotActivity(hourlySlots[slot]);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      onHaptic();
                      onChangeHourly({ slot, ...hourlySlots[slot] });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    <span>{slot}h</span>
                    {isDone ? (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-light-on-primary dark:bg-dark-on-primary' : 'bg-sync-green'
                        }`}
                        aria-label="Đã báo cáo"
                      />
                    ) : hasData ? (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-light-on-primary dark:bg-dark-on-primary' : 'bg-light-primary dark:bg-dark-primary'
                        }`}
                        aria-label="Đã có số liệu"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* 4-Row Modern Stepper List (Synced with ReportsView) */}
            <div className="divide-y divide-light-outline-variant/80 dark:divide-dark-outline-variant/80">
              {(
                [
                  { key: 'htktCount', label: 'SL khách vào HTKT' },
                  { key: 'consultExtraCount', label: 'SL khách tư vấn thêm được' },
                  { key: 'tradeInVisitCount', label: 'SL khách vào nhập cũ' },
                  { key: 'tradeInSuccessCount', label: 'SL thành công nhập cũ' }
                ] as const
              ).map(({ key, label }) => {
                const value = hourlyData[key];
                return (
                  <div
                    key={key}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-light-background/50 dark:hover:bg-dark-background/40 transition-colors"
                  >
                    <span
                      className={`text-[13.5px] leading-snug transition-colors ${
                        value > 0
                          ? 'font-semibold text-light-on-surface dark:text-dark-on-surface'
                          : 'font-medium text-light-on-surface/90 dark:text-dark-on-surface/90'
                      }`}
                    >
                      {label}
                    </span>

                    <StepperControl
                      label={label}
                      value={value}
                      onChange={(nextVal) => onChangeHourly({ ...hourlyData, [key]: nextVal })}
                      onHaptic={onHaptic}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* VIỆC CẦN LÀM */}
          <section
            aria-labelledby="tasks-section-heading"
            className="2xl:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[16px] overflow-hidden flex flex-col"
          >
          {/* Card Header */}
          <div className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AnimatedChecklistIcon size={25} className="shrink-0" />
              <h2
                id="tasks-section-heading"
                className="text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
              >
                Việc cần làm
              </h2>
              {pendingTasksCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[11px] font-semibold tabular-nums">
                  {pendingTasksCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {(['pending', 'all', 'done'] as const).map((f) => {
                const labels = { pending: 'Chưa xong', all: 'Tất cả', done: 'Đã xong' };
                const active = taskFilter === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTaskFilter(f)}
                    className={`px-2.5 py-1 rounded-[8px] text-[12px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                    }`}
                  >
                    {labels[f]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick-Add Form */}
          <form
            onSubmit={handleSubmitQuickTask}
            className="p-3 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/60 dark:bg-dark-background/50 flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={200}
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Thêm việc cần làm trong ca..."
                aria-label="Nội dung công việc mới"
                className="flex-1 min-w-0 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newTaskTitle.trim()}
                aria-label="Thêm công việc"
                className="inline-flex items-center justify-center h-[36px] px-3.5 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold disabled:opacity-45 active:scale-[0.98] transition-all shrink-0 cursor-pointer gap-1"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
                <span className="hidden sm:inline">Thêm</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setNewTaskPriority((prev) => (prev === 'high' ? 'medium' : 'high'))
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11px] font-medium border transition-colors cursor-pointer ${
                    newTaskPriority === 'high'
                      ? 'bg-delete-red/10 text-delete-red border-delete-red/30'
                      : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    flag
                  </span>
                  <span>{newTaskPriority === 'high' ? 'Ưu tiên gấp' : 'Mức thường'}</span>
                </button>

                <div className="inline-flex items-center bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[8px] px-2 py-0.5">
                  <span
                    className="material-symbols-outlined text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1"
                    aria-hidden="true"
                  >
                    schedule
                  </span>
                  <input
                    type="text"
                    maxLength={40}
                    value={newTaskDueTime}
                    onChange={(e) => setNewTaskDueTime(e.target.value)}
                    placeholder="Giờ / Ca (VD: 15h)"
                    aria-label="Giờ hoặc ca thực hiện"
                    className="w-[116px] bg-transparent border-0 p-0 text-[11px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none"
                  />
                </div>
              </div>

              {completedTasksCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onHaptic();
                    onClearCompletedTasks();
                  }}
                  className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors cursor-pointer"
                >
                  Xóa đã xong ({completedTasksCount})
                </button>
              )}
            </div>
          </form>

          {/* Task Items List */}
          {visibleTasks.length > 0 ? (
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {visibleTasks.map((task) => (
                <li
                  key={task.id}
                  className="px-4 py-3 flex items-start gap-3 hover:bg-light-background/50 dark:hover:bg-dark-background/40 transition-colors group"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={task.completed}
                    aria-label={task.completed ? `Bỏ hoàn thành ${task.title}` : `Hoàn thành ${task.title}`}
                    onClick={() => {
                      onHaptic();
                      onToggleTask(task.id);
                    }}
                    className={`mt-0.5 w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      task.completed
                        ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline hover:border-light-primary dark:hover:border-dark-primary'
                    }`}
                  >
                    {task.completed && (
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        check
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[13.5px] leading-[19px] break-words ${
                          task.completed
                            ? 'line-through text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            : 'font-medium text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {task.title}
                      </span>
                      {task.priority === 'high' && !task.completed && (
                        <span
                          className={`inline-flex items-center px-1.5 py-0.2 rounded-[6px] text-[10px] font-semibold border ${PRIORITY_META.high.className}`}
                        >
                          Gấp
                        </span>
                      )}
                      {task.dueTime && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-variant dark:bg-dark-surface-variant px-1.5 py-0.5 rounded-[6px]">
                          {task.dueTime}
                        </span>
                      )}
                    </div>
                    {task.note && (
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 break-words">
                        {task.note}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 sm:opacity-70 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => openEditTaskModal(task)}
                      aria-label={`Sửa việc ${task.title}`}
                      className="w-7 h-7 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        edit
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic();
                        onDeleteTask(task.id);
                      }}
                      aria-label={`Xóa việc ${task.title}`}
                      className="w-7 h-7 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-10 px-6 text-center flex flex-col items-center gap-1.5">
              <span
                className="material-symbols-outlined text-[28px] text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-70"
                aria-hidden="true"
              >
                {taskFilter === 'done' ? 'check_circle' : 'assignment_turned_in'}
              </span>
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {taskFilter === 'done'
                  ? 'Chưa có việc nào hoàn thành'
                  : tasks.length > 0
                  ? 'Tuyệt vời! Bạn đã xong hết việc'
                  : 'Chưa có việc cần làm'}
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                Nhập nhanh ở ô phía trên để ghi chú kiểm máy, gọi khách hoặc bàn giao ca.
              </p>
            </div>
          )}
        </section>
        </div>

        {/* RIGHT COLUMN: LỊCH LÀM VIỆC */}
        <section
          aria-labelledby="schedule-section-heading"
          className="lg:col-span-6 2xl:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[16px] overflow-hidden flex flex-col"
        >
          {/* Card Header */}
          <div className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AnimatedCalendarIcon size={25} className="shrink-0" />
              <h2
                id="schedule-section-heading"
                className="text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
              >
                Lịch làm việc
              </h2>
              {sortedSchedules.length > 0 && (
                <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {sortedSchedules.length} ngày
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setClipboardError('');
                  setIsPasteModalOpen(true);
                }}
                className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[12px] font-semibold active:scale-[0.97] transition-all cursor-pointer"
              >
                <AnimatedPasteIcon size={17} onSolidBg={false} />
                <span>Dán lịch</span>
              </button>

              <button
                type="button"
                onClick={() => openNewEventModal()}
                title="Thêm sự kiện cá nhân (cưới hỏi, sinh nhật...)"
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[9px] bg-light-surface-variant dark:bg-dark-surface-variant hover:bg-light-outline-variant/40 dark:hover:bg-dark-outline-variant/60 text-light-on-surface dark:text-dark-on-surface text-[12px] font-medium transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-rose-500 dark:text-rose-400" aria-hidden="true">
                  celebration
                </span>
                <span className="hidden sm:inline">+ Sự kiện</span>
              </button>

              <button
                type="button"
                onClick={() => openManualShiftModal()}
                aria-label="Thêm ca thủ công"
                title="Thêm ca thủ công"
                className="group inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer"
              >
                <AnimatedPlusIcon size={15} onSolidBg={false} />
              </button>

              {sortedSchedules.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      onCopyText(formatScheduleForCopy(sortedSchedules), 'Đã sao chép lịch làm việc');
                    }}
                    aria-label="Sao chép lịch làm việc"
                    title="Sao chép lịch gửi Zalo"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      content_copy
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onRequestClearSchedule}
                    aria-label="Xóa toàn bộ lịch làm việc"
                    title="Xóa toàn bộ lịch"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      delete_sweep
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Schedule Rows */}
          {sortedSchedules.length > 0 ? (
            <div className="p-3 flex flex-col gap-2">
              {sortedSchedules.map((entry) => {
                const isToday = isScheduleEntryToday(entry);
                const dayEvents = findPersonalEventsOnWorkShiftDay(entry, personalEvents);
                const dayStudies = findStudyEntriesOnWorkShiftDay(entry, studyEntries);
                const hasOverlap =
                  dayEvents.some((item) => item.overlaps) ||
                  dayStudies.some((item) => item.overlaps);
                const hasSameDayExtras = dayEvents.length > 0 || dayStudies.length > 0;

                return (
                  <div
                    key={entry.id}
                    className={`rounded-[12px] border px-3.5 py-2.5 flex flex-col gap-1.5 transition-colors group ${
                      hasOverlap
                        ? 'border-delete-red/45 bg-delete-red/[0.04] dark:bg-delete-red/[0.08]'
                        : isToday
                        ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/35 dark:bg-dark-primary-container/25'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background/40 dark:bg-dark-background/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        {/* Day column */}
                        <div className="flex items-center gap-1.5 sm:w-[132px] shrink-0">
                          <span
                            className={`text-[13px] font-semibold truncate ${
                              isToday
                                ? 'text-light-primary dark:text-dark-primary'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {entry.dayLabel.replace(/Chủ nhật/gi, 'CN')}
                          </span>
                          {isToday && (
                            <span className="px-1.5 py-0.2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[10px] font-semibold shrink-0">
                              Nay
                            </span>
                          )}
                        </div>

                        {/* Shift & Time column */}
                        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[8px] text-[12px] font-semibold border ${SHIFT_BADGE_STYLES[entry.shiftType]}`}
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              {SHIFT_ICONS[entry.shiftType]}
                            </span>
                            <span>{entry.shiftName}</span>
                          </span>

                          {entry.timeRange && (
                            <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {entry.timeRange}
                            </span>
                          )}

                          {entry.note && (
                            <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              • {entry.note}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 sm:opacity-70 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => openManualShiftModal(entry)}
                          aria-label={`Sửa lịch ${entry.dayLabel}`}
                          className="w-7 h-7 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface dark:hover:bg-dark-surface cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onHaptic();
                            onDeleteSchedule(entry.id);
                          }}
                          aria-label={`Xóa lịch ${entry.dayLabel}`}
                          className="w-7 h-7 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-light-surface dark:hover:bg-dark-surface cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Same-day Study Classes & Personal Events (inline inside each day row) */}
                    {hasSameDayExtras && (
                      <div className="pt-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-1">
                        {dayStudies.map(({ study, overlaps }) => {
                          const timeStr = formatStudyTimeRange(study);
                          return (
                            <button
                              key={`st_${study.id}`}
                              type="button"
                              onClick={onOpenStudy}
                              className={`flex items-center gap-1.5 text-left text-[12px] leading-snug hover:underline cursor-pointer ${
                                overlaps
                                  ? 'font-semibold text-delete-red'
                                  : 'font-medium text-[#0B57D0] dark:text-[#8EC0FF]'
                              }`}
                            >
                              <span
                                className="material-symbols-outlined text-[14px] shrink-0"
                                aria-hidden="true"
                              >
                                {overlaps ? 'warning' : 'school'}
                              </span>
                              <span className="truncate">
                                {overlaps ? 'Trùng lịch học: ' : 'Lịch học: '}
                                {study.subject}
                                {timeStr
                                  ? ` (${STUDY_SESSION_SHORT[study.session]} ${timeStr})`
                                  : ''}
                              </span>
                            </button>
                          );
                        })}

                        {dayEvents.map(({ event, overlaps }) => {
                          const cat = EVENT_CATEGORY_MAP[event.category] || EVENT_CATEGORY_MAP.other;
                          return (
                            <button
                              key={`ev_${event.id}`}
                              type="button"
                              onClick={() => openEditEventModal(event)}
                              className={`flex items-center gap-1.5 text-left text-[12px] leading-snug hover:underline cursor-pointer ${
                                overlaps
                                  ? 'font-semibold text-delete-red'
                                  : 'font-medium text-light-on-surface dark:text-dark-on-surface'
                              }`}
                            >
                              {overlaps ? (
                                <span
                                  className="material-symbols-outlined text-[14px] shrink-0"
                                  aria-hidden="true"
                                >
                                  warning
                                </span>
                              ) : (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ml-0.5 ${cat.dot}`}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">
                                {overlaps ? `Trùng ${cat.shortLabel.toLowerCase()}: ` : `${cat.shortLabel}: `}
                                {event.title} ({formatEventTimeDisplay(event)})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 px-6 text-center flex flex-col items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-[12px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  content_paste_go
                </span>
              </span>
              <div className="max-w-xs">
                <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chưa có lịch làm việc tuần này
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                  Dán trực tiếp tin nhắn phân ca từ Zalo hoặc copy nguyên bảng Excel / Google Sheets — tự động tách thứ, ngày và ca làm.
                </p>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setClipboardError('');
                    setIsPasteModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    content_paste
                  </span>
                  <span>Dán lịch làm việc</span>
                </button>
                <button
                  type="button"
                  onClick={() => openManualShiftModal()}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <span>Nhập tay</span>
                </button>
              </div>
            </div>
          )}

          {/* Integrated Personal Events Section inside Lịch làm việc Card */}
          <div className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/40 px-4 py-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="material-symbols-outlined text-[17px] text-rose-500 dark:text-rose-400 shrink-0"
                  aria-hidden="true"
                >
                  celebration
                </span>
                <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                  Sự kiện cá nhân
                </span>
                <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {personalEvents.length}
                </span>
                {personalEventConflictCount > 0 && (
                  <span className="text-[11px] font-semibold text-delete-red tabular-nums">
                    · {personalEventConflictCount} trùng lịch
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {upcomingPersonalEvents.length > 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setShowAllDashboardEvents((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-0.5 h-7 px-2 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    title={
                      showAllDashboardEvents
                        ? 'Thu gọn chỉ hiển thị 3 sự kiện gần nhất'
                        : `Mở rộng xem tất cả ${upcomingPersonalEvents.length} sự kiện`
                    }
                  >
                    <span>{showAllDashboardEvents ? 'Thu gọn 3 gần nhất' : '3 gần nhất'}</span>
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {showAllDashboardEvents ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPasteEventModalOpen(true)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[8px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[11.5px] font-semibold transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    content_paste
                  </span>
                  <span>Dán sự kiện</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewEventModal()}
                  className="text-[12px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] hover:underline cursor-pointer"
                >
                  + Thêm
                </button>
                <button
                  type="button"
                  onClick={onOpenStudy}
                  className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
                >
                  Lịch tổng hợp
                </button>
              </div>
            </div>

            {upcomingPersonalEvents.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {(showAllDashboardEvents
                  ? upcomingPersonalEvents
                  : upcomingPersonalEvents.slice(0, 3)
                ).map((ev) => {
                  const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
                  const eff = getEffectiveEventDate(ev);
                  const badge = getEventCountdownBadge(ev);
                  const conflicts = findEventConflicts(ev, schedules, studyEntries);
                  const hasConflict = conflicts.total > 0;

                  return (
                    <div
                      key={ev.id}
                      className={`rounded-[10px] border px-3 py-2 flex items-center justify-between gap-2 transition-colors group ${
                        hasConflict
                          ? 'border-delete-red/40 bg-delete-red/[0.04] dark:bg-delete-red/[0.08]'
                          : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface dark:bg-dark-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openEditEventModal(ev)}
                        className="min-w-0 flex-1 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                              {ev.title}
                            </span>
                            {hasConflict && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-delete-red shrink-0">
                                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                  warning
                                </span>
                                <span>
                                  {conflicts.workShifts.length > 0 && conflicts.studyClasses.length > 0
                                    ? 'Trùng ca & học'
                                    : conflicts.workShifts.length > 0
                                    ? `Trùng ${conflicts.workShifts[0].shiftName}`
                                    : 'Trùng lịch học'}
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            <span className="font-mono">
                              {eff ? `${eff.weekdayKey} (${eff.shortDate})` : ev.dateStr}
                            </span>
                            <span>·</span>
                            <span>{formatEventTimeDisplay(ev)}</span>
                            {badge && (
                              <>
                                <span>·</span>
                                <span
                                  className={
                                    badge.tone === 'today'
                                      ? 'font-semibold text-[#0B57D0] dark:text-[#8EC0FF]'
                                      : badge.tone === 'soon'
                                      ? 'font-medium text-amber-600 dark:text-amber-400'
                                      : ''
                                  }
                                >
                                  {badge.label}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onHaptic();
                          onDeletePersonalEvent(ev.id);
                        }}
                        aria-label={`Xóa sự kiện ${ev.title}`}
                        className="w-6 h-6 rounded-[7px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant shrink-0 sm:opacity-60 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  );
                })}
                {upcomingPersonalEvents.length > 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setShowAllDashboardEvents((prev) => !prev);
                    }}
                    className="w-full py-1.5 rounded-[9px] border border-dashed border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 bg-light-surface/60 dark:bg-dark-surface/60 text-[12px] font-medium text-[#0B57D0] dark:text-[#8EC0FF] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {showAllDashboardEvents ? 'expand_less' : 'expand_more'}
                    </span>
                    <span>
                      {showAllDashboardEvents
                        ? 'Thu gọn còn 3 sự kiện gần nhất'
                        : `Xem thêm ${upcomingPersonalEvents.length - 3} sự kiện nữa`}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>Thêm cưới hỏi, sinh nhật... để tự động báo trùng ca làm và lịch học.</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* SMART PASTE WORK SCHEDULE MODAL */}
      {isPasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 animate-fade-in"
          onClick={() => setIsPasteModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="paste-schedule-title"
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-t-[20px] sm:rounded-[18px] p-5 shadow-xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-[20px]">
                  content_paste
                </span>
                <h3
                  id="paste-schedule-title"
                  className="font-semibold text-[15px] text-light-on-surface dark:text-dark-on-surface"
                >
                  Dán lịch làm việc nhanh
                </h3>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setIsPasteModalOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Hỗ trợ tin nhắn Zalo, danh sách ngắn hoặc bảng Excel / Google Sheets.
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
              value={pasteRawText}
              onChange={(e) => {
                setPasteRawText(e.target.value);
                setSelectedEmployeeIdx(0);
              }}
              placeholder={
                'Dán lịch vào đây, ví dụ:\nT2 (14/12): Ca sáng 8h-15h\nT3 (15/12): Ca chiều 14h-22h (679VX)\nT4 (16/12): OFF\nT5 (17/12): Full ca 8h-22h\n\nHoặc copy nguyên bảng có cột T2..CN từ Excel / Google Sheets'
              }
              aria-label="Nội dung lịch làm việc cần dán"
              className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] p-3 font-mono text-[12.5px] leading-relaxed text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/75 dark:placeholder:text-dark-on-surface-variant/75 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-y"
            />

            {/* Employee row picker when pasting a multi-person Excel/Google Sheets table */}
            {parseResult.employeeRows && parseResult.employeeRows.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Phát hiện bảng nhiều nhân viên — chọn dòng của bạn:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {parseResult.employeeRows.map((row, idx) => (
                    <button
                      key={`${row.employeeName}_${idx}`}
                      type="button"
                      onClick={() => setSelectedEmployeeIdx(idx)}
                      className={`px-2.5 py-1 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer ${
                        selectedEmployeeIdx === idx
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                          : 'bg-light-background dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                      }`}
                    >
                      {row.employeeName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Parsed Preview */}
            {pasteRawText.trim().length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Xem trước ({activeParsedEntries.length} ngày nhận diện được)
                  </span>
                  {parseResult.detectedFormat !== 'empty' && (
                    <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {parseResult.detectedFormat === 'tsv-table'
                        ? 'Định dạng bảng Excel/Sheets'
                        : parseResult.detectedFormat === 'blocks'
                        ? 'Định dạng lịch nhiều dòng (HRM)'
                        : parseResult.detectedFormat === 'inline'
                        ? 'Định dạng danh sách ngang'
                        : 'Định dạng dòng Zalo'}
                    </span>
                  )}
                </div>

                {activeParsedEntries.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant bg-light-background/50 dark:bg-dark-background/50">
                    {activeParsedEntries.map((item, idx) => (
                      <div
                        key={`${item.dayLabel}_${idx}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-[12.5px]"
                      >
                        <span className="font-semibold text-light-on-surface dark:text-dark-on-surface shrink-0">
                          {item.dayLabel}
                        </span>
                        <div className="flex items-center gap-1.5 min-w-0 justify-end flex-wrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-semibold border ${SHIFT_BADGE_STYLES[item.shiftType]}`}
                          >
                            {item.shiftName}
                          </span>
                          {item.timeRange && (
                            <span className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {item.timeRange}
                            </span>
                          )}
                          {item.note && (
                            <span className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[120px]">
                              ({item.note})
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2.5">
                    Chưa nhận diện được dòng lịch nào. Hãy thử định dạng có thứ hoặc ngày ở đầu dòng, ví dụ: <span className="font-mono">T2 (14/12): Ca sáng 8h-15h</span> hoặc <span className="font-mono">T2: S, T3: C, T4: OFF</span>.
                  </p>
                )}
              </div>
            )}

            {/* Replace vs Append option */}
            {schedules.length > 0 && activeParsedEntries.length > 0 && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setPasteSaveMode('replace')}
                  className={`flex-1 py-2 px-3 rounded-[10px] text-[12px] font-medium border transition-colors cursor-pointer ${
                    pasteSaveMode === 'replace'
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-light-primary/30 dark:border-dark-primary/30 font-semibold'
                      : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  Thay thế lịch cũ
                </button>
                <button
                  type="button"
                  onClick={() => setPasteSaveMode('append')}
                  className={`flex-1 py-2 px-3 rounded-[10px] text-[12px] font-medium border transition-colors cursor-pointer ${
                    pasteSaveMode === 'append'
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-light-primary/30 dark:border-dark-primary/30 font-semibold'
                      : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  Thêm vào lịch hiện tại
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={activeParsedEntries.length === 0}
                onClick={handleConfirmPasteSave}
                className="px-4 py-2 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium disabled:opacity-45 hover:opacity-95 cursor-pointer"
              >
                Lưu {activeParsedEntries.length > 0 ? `${activeParsedEntries.length} ngày` : 'lịch'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ADD / EDIT SHIFT MODAL */}
      {isShiftModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 animate-fade-in"
          onClick={() => setIsShiftModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitManualShift}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shift-modal-title"
            className="w-full sm:max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-t-[20px] sm:rounded-[18px] p-5 shadow-xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h3
                id="shift-modal-title"
                className="font-semibold text-[15px] text-light-on-surface dark:text-dark-on-surface"
              >
                {editingShiftId ? 'Sửa ca làm việc' : 'Thêm ca làm việc'}
              </h3>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setIsShiftModalOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Thứ trong tuần
                </span>
                <select
                  value={shiftWeekdayKey}
                  onChange={(e) => {
                    const wk = e.target.value;
                    setShiftWeekdayKey(wk);
                    if (wk) {
                      setShiftDayLabel(
                        shiftDateStr.trim()
                          ? `${WEEKDAY_DISPLAY[wk]} (${shiftDateStr.trim()})`
                          : WEEKDAY_DISPLAY[wk]
                      );
                    }
                  }}
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                >
                  <option value="T2">Thứ 2</option>
                  <option value="T3">Thứ 3</option>
                  <option value="T4">Thứ 4</option>
                  <option value="T5">Thứ 5</option>
                  <option value="T6">Thứ 6</option>
                  <option value="T7">Thứ 7</option>
                  <option value="CN">CN</option>
                  <option value="">Khác</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Ngày (DD/MM)
                </span>
                <input
                  type="text"
                  maxLength={20}
                  value={shiftDateStr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setShiftDateStr(val);
                    if (shiftWeekdayKey && WEEKDAY_DISPLAY[shiftWeekdayKey]) {
                      setShiftDayLabel(
                        val.trim()
                          ? `${WEEKDAY_DISPLAY[shiftWeekdayKey]} (${val.trim()})`
                          : WEEKDAY_DISPLAY[shiftWeekdayKey]
                      );
                    }
                  }}
                  placeholder="VD: 14/12"
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nhãn hiển thị
              </span>
              <input
                type="text"
                maxLength={60}
                required
                value={shiftDayLabel}
                onChange={(e) => setShiftDayLabel(e.target.value)}
                placeholder="VD: Thứ 2 (14/12)"
                className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Loại ca
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(['morning', 'afternoon', 'full', 'off', 'other'] as ShiftCategory[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setShiftType(st);
                      setShiftName(SHIFT_TYPE_LABELS[st]);
                    }}
                    className={`py-1.5 px-2 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer ${
                      shiftType === st
                        ? SHIFT_BADGE_STYLES[st] + ' font-semibold'
                        : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                  >
                    {st === 'morning'
                      ? 'Sáng'
                      : st === 'afternoon'
                      ? 'Chiều'
                      : st === 'full'
                      ? 'Full'
                      : st === 'off'
                      ? 'OFF'
                      : 'Khác'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tên ca
                </span>
                <input
                  type="text"
                  maxLength={80}
                  required
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  placeholder="Ca sáng"
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Khung giờ
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={shiftTimeRange}
                  onChange={(e) => setShiftTimeRange(e.target.value)}
                  placeholder="VD: 8h - 15h"
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ghi chú (tùy chọn)
              </span>
              <input
                type="text"
                maxLength={200}
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                placeholder="VD: 679VX, hỗ trợ trực quầy..."
                className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium hover:opacity-95 cursor-pointer"
              >
                Lưu ca
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT TASK MODAL */}
      {editingTask && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 animate-fade-in"
          onClick={() => setEditingTask(null)}
        >
          <form
            onSubmit={handleSaveEditTask}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-task-title"
            className="w-full sm:max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-t-[20px] sm:rounded-[18px] p-5 shadow-xl flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h3
                id="edit-task-title"
                className="font-semibold text-[15px] text-light-on-surface dark:text-dark-on-surface"
              >
                Chỉnh sửa công việc
              </h3>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setEditingTask(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nội dung công việc
              </span>
              <input
                type="text"
                maxLength={200}
                required
                value={editTaskTitle}
                onChange={(e) => setEditTaskTitle(e.target.value)}
                className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Mức ưu tiên
                </span>
                <select
                  value={editTaskPriority}
                  onChange={(e) => setEditTaskPriority(e.target.value as TaskPriority)}
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                >
                  <option value="high">Gấp</option>
                  <option value="medium">Thường</option>
                  <option value="low">Thấp</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Giờ / Ca
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={editTaskDueTime}
                  onChange={(e) => setEditTaskDueTime(e.target.value)}
                  placeholder="VD: 16h, Ca chiều"
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ghi chú
              </span>
              <textarea
                rows={2}
                maxLength={300}
                value={editTaskNote}
                onChange={(e) => setEditTaskNote(e.target.value)}
                placeholder="Chi tiết công việc..."
                className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] p-2.5 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!editTaskTitle.trim()}
                className="px-4 py-2 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium disabled:opacity-45 hover:opacity-95 cursor-pointer"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PERSONAL EVENT ADD / EDIT MODAL (EMBEDDED IN LỊCH LÀM VIỆC) */}
      <PersonalEventModal
        isOpen={isEventModalOpen}
        editingEvent={editingPersonalEvent}
        presetDateStr={eventPresetDateStr}
        workSchedules={schedules}
        studyEntries={studyEntries}
        onClose={() => {
          setIsEventModalOpen(false);
          setEditingPersonalEvent(null);
        }}
        onSave={onSavePersonalEvent}
        onHaptic={onHaptic}
      />

      {/* SMART PASTE PERSONAL EVENTS MODAL (EMBEDDED IN LỊCH LÀM VIỆC) */}
      <PastePersonalEventsModal
        isOpen={isPasteEventModalOpen}
        existingCount={personalEvents.length}
        workSchedules={schedules}
        studyEntries={studyEntries}
        onClose={() => setIsPasteEventModalOpen(false)}
        onSavePasted={onSavePastedPersonalEvents}
        onHaptic={onHaptic}
      />
    </div>
  );
};
