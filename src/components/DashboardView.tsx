import React, { useEffect, useState, useMemo } from 'react';
import { BottomSheetModal } from './BottomSheetModal';
import {
  TaskItem,
  TaskPriority,
  ScheduleEntry,
  ShiftCategory,
  StudyEntry,
  PersonalEvent,
  QuickNote,
  QuickNoteColor,
  WarrantyOrder
} from '../types';
import {
  WARRANTY_STATUS_MAP,
  getWarrantyUrgency,
  sortWarrantyOrders
} from '../utils/warrantyHelpers';
import {
  ParsedScheduleItem,
  SHIFT_TYPE_LABELS,
  WEEKDAY_DISPLAY,
  WEEKDAY_ORDER,
  parsePastedSchedule,
  isScheduleEntryToday,
  resolveScheduleIsoDate,
  sortScheduleEntries,
  formatScheduleForCopy,
  formatCoveredShiftLabel,
  getWeekdayKeyFromDate,
  normalizeDateStr
} from '../utils/scheduleParser';
import {
  STUDY_SESSION_SHORT,
  findNextUpcomingStudyEntry,
  formatStudyTimeRange,
  isStudyEntryPast,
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
  formatPersonalEventsForCopy,
  getEffectiveEventDate,
  getEventCountdownBadge,
  sortPersonalEvents
} from '../utils/eventHelpers';
import {
  HOURLY_SLOTS,
  HourlySlot,
  HourlySlotsMap,
  HourlyReportData,
  getSuggestedSlotFromList,
  getTodayDateKey,
  getTodayReportScope,
  hasHourlySlotActivity
} from '../utils/reportHelpers';
import {
  buildTaskAckKey,
  formatTaskDateLabel,
  getEffectiveTaskDateKey,
  isTaskFuture,
  isTaskScheduledForToday,
  parseTaskDueTime
} from '../utils/taskReminderHelpers';
import { StepperControl } from './StepperControl';
import { PersonalEventModal } from './PersonalEventModal';
import { PastePersonalEventsModal } from './PastePersonalEventsModal';
import { CoveredShiftModal } from './CoveredShiftModal';
import { MonthlyCalendarGrid } from './MonthlyCalendarGrid';
import { YearlyCalendarView } from './YearlyCalendarView';
import { SwipeableRow } from './SwipeableRow';
import { MultiSelectBar } from './MultiSelectBar';
import { DailyGreetingCard } from './DailyGreetingCard';
import { QuickNotesSection } from './QuickNotesSection';
import { WeatherLocation, WeatherSnapshot } from '../utils/weatherService';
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
  currentDateKey?: string;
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
    dueDate?: string;
    dueTime?: string;
    note?: string;
  }) => Promise<void> | void;
  onToggleTask: (id: string) => Promise<void> | void;
  onUpdateTask: (
    id: string,
    data: { title: string; priority: TaskPriority; dueDate?: string; dueTime?: string; note?: string }
  ) => Promise<void> | void;
  onDeleteTask: (id: string) => Promise<void> | void;
  onBulkDeleteTasks: (ids: string[], onDone?: () => void) => void;
  onClearCompletedTasks: () => Promise<void> | void;
  onSavePastedSchedule: (
    entries: ParsedScheduleItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onSaveSingleSchedule: (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeleteSchedule: (id: string) => Promise<void> | void;
  onBulkDeleteSchedules: (ids: string[], onDone?: () => void) => void;
  onSavePersonalEvent: (
    event: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedPersonalEvents: (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onDeletePersonalEvent: (id: string) => Promise<void> | void;
  onBulkDeletePersonalEvents: (ids: string[], onDone?: () => void) => void;
  onOpenReports: () => void;
  onOpenStudy: () => void;
  warrantyOrders?: WarrantyOrder[];
  onOpenWarranty?: () => void;
  inProgressTaskKeys?: string[];
  dueTaskIds?: string[];
  onConfirmTaskInProgress?: (task: TaskItem) => void;
  userDisplayName?: string | null;
  preferredName?: string;
  onSavePreferredName?: (name: string) => void;
  weather?: WeatherSnapshot | null;
  weatherLoading?: boolean;
  weatherLocation?: WeatherLocation;
  onSelectWeatherLocation?: (loc: WeatherLocation) => void;
  onDetectGpsLocation?: () => Promise<void> | void;
  onRefreshWeather?: () => void;
  quickNotes: QuickNote[];
  onAddQuickNote: (data: {
    title?: string;
    content: string;
    color: QuickNoteColor;
    isPinned?: boolean;
  }) => Promise<void> | void;
  onUpdateQuickNote: (
    id: string,
    data: {
      title?: string;
      content: string;
      color: QuickNoteColor;
      isPinned: boolean;
    }
  ) => Promise<void> | void;
  onTogglePinQuickNote: (id: string) => Promise<void> | void;
  onDeleteQuickNote: (id: string) => Promise<void> | void;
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
  currentDateKey,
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
  onBulkDeleteTasks,
  onClearCompletedTasks,
  onSavePastedSchedule,
  onSaveSingleSchedule,
  onDeleteSchedule,
  onBulkDeleteSchedules,
  onSavePersonalEvent,
  onSavePastedPersonalEvents,
  onDeletePersonalEvent,
  onBulkDeletePersonalEvents,
  onOpenReports,
  onOpenStudy,
  warrantyOrders = [],
  onOpenWarranty,
  inProgressTaskKeys = [],
  dueTaskIds = [],
  onConfirmTaskInProgress,
  userDisplayName,
  preferredName,
  onSavePreferredName,
  weather,
  weatherLoading,
  weatherLocation,
  onSelectWeatherLocation,
  onDetectGpsLocation,
  onRefreshWeather,
  quickNotes,
  onAddQuickNote,
  onUpdateQuickNote,
  onTogglePinQuickNote,
  onDeleteQuickNote,
  onCopyText,
  onHaptic
}) => {
  const now = new Date();
  const effectiveDateKey = currentDateKey || getTodayDateKey(now);
  const todayLabel = getTodayLabelVi(now);

  // Task quick-add & filter state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState<string>(() => effectiveDateKey);
  const [newTaskDueTime, setNewTaskDueTime] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [taskFilter, setTaskFilter] = useState<'pending' | 'all' | 'done'>('pending');
  const [isFutureTasksModalOpen, setIsFutureTasksModalOpen] = useState(false);
  const [copiedHourly, setCopiedHourly] = useState(false);
  const [showAllQuickSlots, setShowAllQuickSlots] = useState(false);

  // Keep quick-add default date aligned if day rolls over past previously selected date
  useEffect(() => {
    setNewTaskDueDate((prev) => (!prev || prev < effectiveDateKey ? effectiveDateKey : prev));
  }, [effectiveDateKey]);

  // Edit Task modal state
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskPriority, setEditTaskPriority] = useState<TaskPriority>('medium');
  const [editTaskDueDate, setEditTaskDueDate] = useState<string>(() => effectiveDateKey);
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
  const [shiftIsCoveredByOther, setShiftIsCoveredByOther] = useState(false);
  const [shiftCoveredBy, setShiftCoveredBy] = useState('');

  // Schedule card view mode (Danh sách | Tháng | Năm) & Covered Shift modal state
  const [scheduleViewMode, setScheduleViewMode] = useState<'list' | 'month' | 'year'>('list');
  const [scheduleMonthJump, setScheduleMonthJump] = useState<{ year: number; month: number } | null>(null);
  const [isCoveredModalOpen, setIsCoveredModalOpen] = useState(false);
  const [editingCoveredShift, setEditingCoveredShift] = useState<ScheduleEntry | null>(null);
  const [coveredInitialIso, setCoveredInitialIso] = useState<string | undefined>(undefined);
  const [coveredDefaultOn, setCoveredDefaultOn] = useState<boolean>(true);

  const openAddCoveredShift = (isoDate?: string) => {
    setEditingCoveredShift(null);
    setCoveredInitialIso(isoDate);
    setCoveredDefaultOn(true);
    setIsCoveredModalOpen(true);
  };

  const openEditCoveredShift = (entry: ScheduleEntry, forceCoveredOn = false) => {
    setEditingCoveredShift(entry);
    setCoveredInitialIso(undefined);
    setCoveredDefaultOn(forceCoveredOn || Boolean(entry.isCoveredByOther));
    setIsCoveredModalOpen(true);
  };

  // Personal Event modal state (embedded in Lịch làm việc)
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isPasteEventModalOpen, setIsPasteEventModalOpen] = useState(false);
  const [editingPersonalEvent, setEditingPersonalEvent] = useState<PersonalEvent | null>(null);
  const [eventPresetDateStr, setEventPresetDateStr] = useState('');
  const [showAllDashboardSchedules, setShowAllDashboardSchedules] = useState(false);
  const [showAllDashboardEvents, setShowAllDashboardEvents] = useState(false);
  const [swipedRowId, setSwipedRowId] = useState<string | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectedScheduleIds, setSelectedScheduleIds] = useState<string[]>([]);
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);

  // Strictly split today's tasks vs future scheduled tasks (future tasks stay hidden until their date arrives)
  const todayTasks = useMemo(
    () => tasks.filter((t) => isTaskScheduledForToday(t, effectiveDateKey)),
    [tasks, effectiveDateKey]
  );

  const futureTasks = useMemo(() => {
    return tasks
      .filter((t) => isTaskFuture(t, effectiveDateKey))
      .sort((a, b) => {
        const dateDiff = getEffectiveTaskDateKey(a, effectiveDateKey).localeCompare(
          getEffectiveTaskDateKey(b, effectiveDateKey)
        );
        if (dateDiff !== 0) return dateDiff;
        return (a.dueTime || '').localeCompare(b.dueTime || '');
      });
  }, [tasks, effectiveDateKey]);

  // Derived Task metrics & sorted list (scoped strictly to today)
  const completedTasksCount = useMemo(
    () => todayTasks.filter((t) => t.completed).length,
    [todayTasks]
  );
  const pendingTasksCount = todayTasks.length - completedTasksCount;
  const taskProgressPct =
    todayTasks.length > 0 ? Math.round((completedTasksCount / todayTasks.length) * 100) : 0;

  const visibleTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
    const filtered = todayTasks.filter((t) => {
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
  }, [todayTasks, taskFilter]);

  // Derived Schedule sorted list & today's shift + today's study classes
  const sortedSchedules = useMemo(() => sortScheduleEntries(schedules), [schedules]);
  const coveredSchedulesCount = useMemo(
    () => schedules.filter((s) => s.isCoveredByOther).length,
    [schedules]
  );
  const todayReportScope = useMemo(() => getTodayReportScope(schedules), [schedules]);
  const canFilterQuickSlots =
    todayReportScope.hasScheduleToday &&
    (todayReportScope.isOffToday || todayReportScope.slots.length < HOURLY_SLOTS.length);
  const visibleQuickSlots: readonly HourlySlot[] =
    canFilterQuickSlots && !showAllQuickSlots ? todayReportScope.slots : HOURLY_SLOTS;
  const effectiveQuickSlot: HourlySlot =
    !showAllQuickSlots && visibleQuickSlots.length > 0 && !visibleQuickSlots.includes(hourlyData.slot)
      ? getSuggestedSlotFromList(visibleQuickSlots)
      : hourlyData.slot;
  const effectiveHourlyData: HourlyReportData =
    effectiveQuickSlot === hourlyData.slot
      ? hourlyData
      : { slot: effectiveQuickSlot, ...hourlySlots[effectiveQuickSlot] };

  useEffect(() => {
    if (
      !showAllQuickSlots &&
      visibleQuickSlots.length > 0 &&
      !visibleQuickSlots.includes(hourlyData.slot)
    ) {
      const nextSlot = getSuggestedSlotFromList(visibleQuickSlots);
      onChangeHourly({ slot: nextSlot, ...hourlySlots[nextSlot] });
    }
  }, [showAllQuickSlots, visibleQuickSlots, hourlyData.slot, hourlySlots, onChangeHourly]);

  const activeReportSlots = todayReportScope.slots;
  const completedActiveSlotsCount = activeReportSlots.filter((s) =>
    completedSlotsToday.includes(s)
  ).length;
  const todayKeyStr = getTodayDateKey(now);
  const completedActiveShiftsCount = todayReportScope.shifts.filter((sh) =>
    completedShiftsToday.includes(`${todayKeyStr}_${sh}`)
  ).length;
  const todaySchedule = useMemo(
    () => sortedSchedules.find((entry) => isScheduleEntryToday(entry)) || null,
    [sortedSchedules]
  );
  const sortedStudyEntries = useMemo(() => sortStudyEntries(studyEntries), [studyEntries]);
  const todayStudyEntries = useMemo(
    () => sortedStudyEntries.filter((entry) => isStudyEntryToday(entry) && !isStudyEntryPast(entry)),
    [sortedStudyEntries]
  );
  const nextUpcomingStudy = useMemo(() => {
    if (todayStudyEntries.length > 0) return null;
    const next = findNextUpcomingStudyEntry(sortedStudyEntries);
    if (!next || next.isToday) return null;
    return { entry: next.entry, rel: { label: next.label, tone: 'upcoming' as const } };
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

  const displayedDashboardSchedules = useMemo(() => {
    if (showAllDashboardSchedules || sortedSchedules.length <= 3) {
      return sortedSchedules;
    }

    const todayIdx = sortedSchedules.findIndex((entry) => isScheduleEntryToday(entry));
    let startIdx = todayIdx;

    if (startIdx === -1) {
      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;

      startIdx = sortedSchedules.findIndex((entry) => {
        const iso = resolveScheduleIsoDate(entry, undefined, now);
        return iso !== null && iso >= todayIso;
      });
    }

    if (startIdx === -1) {
      return sortedSchedules.slice(-3);
    }

    const clampedStart = Math.max(0, Math.min(startIdx, sortedSchedules.length - 3));
    return sortedSchedules.slice(clampedStart, clampedStart + 3);
  }, [showAllDashboardSchedules, sortedSchedules]);

  const dashboardEventSource = useMemo(() => {
    if (upcomingPersonalEvents.length > 0) return upcomingPersonalEvents;
    return sortPersonalEvents(personalEvents);
  }, [upcomingPersonalEvents, personalEvents]);

  const displayedDashboardEvents = useMemo(
    () => (showAllDashboardEvents ? dashboardEventSource : dashboardEventSource.slice(0, 3)),
    [showAllDashboardEvents, dashboardEventSource]
  );

  // Prune deleted or non-today IDs from multi-select state
  useEffect(() => {
    setSelectedTaskIds((prev) => {
      if (prev.length === 0) return prev;
      const set = new Set(todayTasks.map((t) => t.id));
      const next = prev.filter((id) => set.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [todayTasks]);

  useEffect(() => {
    setSelectedScheduleIds((prev) => {
      if (prev.length === 0) return prev;
      const set = new Set(schedules.map((s) => s.id));
      const next = prev.filter((id) => set.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [schedules]);

  useEffect(() => {
    setSelectedEventIds((prev) => {
      if (prev.length === 0) return prev;
      const set = new Set(personalEvents.map((e) => e.id));
      const next = prev.filter((id) => set.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [personalEvents]);

  const isSelectingTasks = selectedTaskIds.length > 0;
  const selectedTaskSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds]);
  const isSelectingSchedules = selectedScheduleIds.length > 0;
  const selectedScheduleSet = useMemo(() => new Set(selectedScheduleIds), [selectedScheduleIds]);
  const isSelectingEvents = selectedEventIds.length > 0;
  const selectedEventSet = useMemo(() => new Set(selectedEventIds), [selectedEventIds]);

  const toggleSelectTask = (id: string) =>
    setSelectedTaskIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectSchedule = (id: string) =>
    setSelectedScheduleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectEvent = (id: string) =>
    setSelectedEventIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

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
      dueDate: newTaskDueDate || effectiveDateKey,
      dueTime: newTaskDueTime.trim() || undefined
    });
    setNewTaskTitle('');
    setNewTaskDueDate(effectiveDateKey);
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
    setEditTaskDueDate(getEffectiveTaskDateKey(task, effectiveDateKey));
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
      dueDate: editTaskDueDate || effectiveDateKey,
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
      setShiftIsCoveredByOther(Boolean(entry.isCoveredByOther));
      setShiftCoveredBy(entry.coveredBy || '');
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
      setShiftIsCoveredByOther(false);
      setShiftCoveredBy('');
    }
    setIsShiftModalOpen(true);
  };

  const handleSubmitManualShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawDate = shiftDateStr.trim();
    const hasYear = /\b20\d{2}\b/.test(rawDate);
    const cleanedDate = rawDate
      ? hasYear
        ? rawDate
        : normalizeDateStr(rawDate) || rawDate
      : '';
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
      isCoveredByOther: shiftIsCoveredByOther,
      coveredBy: shiftIsCoveredByOther ? shiftCoveredBy.trim().slice(0, 60) : '',
      sortOrder: shiftWeekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[shiftWeekdayKey] : schedules.length
    });
    setIsShiftModalOpen(false);
  };

  return (
    <div className="w-full flex flex-col gap-5">
      {/* Daily Time-Aware Greeting & Inspirational Quote */}
      <DailyGreetingCard
        userDisplayName={userDisplayName}
        preferredName={preferredName}
        onSavePreferredName={onSavePreferredName}
        todayLabel={todayLabel}
        todayShiftSummary={
          todaySchedule
            ? `${todaySchedule.shiftName}${todaySchedule.timeRange ? ` (${todaySchedule.timeRange})` : ''}`
            : undefined
        }
        weather={weather}
        weatherLoading={weatherLoading}
        weatherLocation={weatherLocation}
        onSelectWeatherLocation={onSelectWeatherLocation}
        onDetectGpsLocation={onDetectGpsLocation}
        onRefreshWeather={onRefreshWeather}
        onCopyText={onCopyText}
        onHaptic={onHaptic}
      />

      {/* Top 4-Card Daily Overview Strip */}
      <section aria-label="Tổng quan hôm nay" className="grid grid-cols-2 xl:grid-cols-4 auto-rows-fr gap-2 sm:gap-2.5 md:gap-3">
        {/* KPI 1: Ca hôm nay */}
        <div className="soft-glass-card rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Ca hôm nay · {todayLabel}
            </span>
            <AnimatedCalendarIcon size={22} className="shrink-0 sm:scale-110" />
          </div>

          {todaySchedule ? (
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[15px] sm:text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                  {todaySchedule.shiftName}
                </p>
                {todaySchedule.isCoveredByOther ? (
                  <span className="inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200 shrink-0 max-w-[120px] truncate">
                    {formatCoveredShiftLabel(todaySchedule)}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-medium border shrink-0 ${SHIFT_BADGE_STYLES[todaySchedule.shiftType]}`}
                  >
                    Hôm nay
                  </span>
                )}
              </div>
              {todaySchedule.timeRange ? (
                <p className="font-mono text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums truncate">
                  {todaySchedule.timeRange}
                </p>
              ) : todaySchedule.note ? (
                <p className="text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">
                  {todaySchedule.note}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-[12px] sm:text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Chưa có lịch
              </span>
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(true)}
                className="text-[11px] sm:text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0 cursor-pointer"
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
          className="soft-glass-card hover:border-light-primary/60 dark:hover:border-dark-primary/50 rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 text-left transition-all duration-150 cursor-pointer group min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {todayStudyEntries.length > 0
                ? 'Lịch học hôm nay'
                : nextUpcomingStudy
                ? 'Lịch học sắp tới'
                : 'Lịch học'}
            </span>
            <AnimatedStudyIcon
              size={22}
              className="group-hover:scale-105 transition-transform shrink-0 sm:scale-110"
            />
          </div>

          {todayStudyEntries.length > 0 ? (
            <div className="w-full min-w-0">
              <div className="flex items-baseline justify-between gap-1.5">
                <p className="text-[14.5px] sm:text-[16px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                  {todayStudyEntries[0].subject}
                </p>
                <span className="text-[10.5px] sm:text-[11.5px] font-semibold text-light-primary dark:text-dark-primary shrink-0 tabular-nums">
                  {todayStudyEntries.length} buổi
                </span>
              </div>
              <p className="font-mono text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate tabular-nums">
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
              <div className="flex items-baseline justify-between gap-1.5">
                <p className="text-[14.5px] sm:text-[15.5px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                  {nextUpcomingStudy.entry.subject}
                </p>
                <span className="text-[10.5px] sm:text-[11.5px] font-semibold text-light-primary dark:text-dark-primary shrink-0 tabular-nums">
                  {nextUpcomingStudy.rel.label}
                </span>
              </div>
              <p className="font-mono text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate tabular-nums">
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
            <div className="flex items-baseline justify-between gap-1.5 w-full min-w-0">
              <span className="text-[12px] sm:text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {studyEntries.length > 0 ? 'Chưa có sắp tới' : 'Chưa có lịch'}
              </span>
              <span className="text-[11px] sm:text-[12px] font-semibold text-light-primary dark:text-dark-primary shrink-0">
                Mở lịch
              </span>
            </div>
          )}
        </button>

        {/* KPI 3: Việc cần làm */}
        <div className="soft-glass-card rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Tiến độ việc cần làm
            </span>
            <AnimatedCheckCircleIcon
              size={22}
              pulseKey={completedTasksCount}
              className="shrink-0 sm:scale-110"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-1.5">
              <span className="text-[15px] sm:text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
                {completedTasksCount}/{todayTasks.length}
              </span>
              <span className="text-[10.5px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                {todayTasks.length === 0
                  ? 'Chưa có việc'
                  : pendingTasksCount === 0
                  ? 'Xong hết'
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

        {/* KPI 4: Báo cáo hôm nay */}
        <button
          type="button"
          onClick={onOpenReports}
          className="soft-glass-card hover:border-light-primary/60 dark:hover:border-dark-primary/50 rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 text-left transition-all duration-150 cursor-pointer group min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Báo cáo hôm nay
            </span>
            <AnimatedReportIcon
              size={22}
              className="group-hover:scale-105 transition-transform shrink-0 sm:scale-110"
            />
          </div>
          <div className="w-full min-w-0">
            <div className="flex items-baseline justify-between gap-1.5 w-full">
              <span className="text-[15px] sm:text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
                {todayReportScope.isOffToday
                  ? 'Hôm nay OFF'
                  : `${completedActiveSlotsCount}/${activeReportSlots.length} khung`}
              </span>
              <span className="text-[10.5px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                {todayReportScope.isOffToday
                  ? 'Nghỉ'
                  : (
                    <>
                      <span className="hidden sm:inline">Ca nhập cũ: </span>
                      <span className="sm:hidden">Nhập cũ: </span>
                      {completedActiveShiftsCount}/{Math.max(1, todayReportScope.shifts.length)}
                    </>
                  )}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-light-surface-variant dark:bg-dark-surface-variant overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                style={{
                  width: `${
                    activeReportSlots.length > 0
                      ? Math.min(
                          100,
                          Math.round((completedActiveSlotsCount / activeReportSlots.length) * 100)
                        )
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </button>
      </section>

      {/* Main Workspace: 2 columns on lg/xl, panoramic 3 columns side-by-side on 2xl monitors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 2xl:contents flex flex-col gap-5">
          {/* QUICK HOURLY COUNTER WIDGET */}
          <section
            aria-labelledby="quick-hourly-heading"
            className="2xl:col-span-4 soft-glass-card rounded-[20px] overflow-hidden flex flex-col h-[350px] 2xl:h-[440px]"
          >
            <div className="shrink-0 px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AnimatedGaugeIcon
                  size={25}
                  pulseKey={
                    effectiveHourlyData.htktCount +
                    effectiveHourlyData.consultExtraCount +
                    effectiveHourlyData.tradeInVisitCount +
                    effectiveHourlyData.tradeInSuccessCount
                  }
                  className="shrink-0"
                />
                <h2
                  id="quick-hourly-heading"
                  className="text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  Đếm nhanh khung {effectiveHourlyData.slot}h
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  onCopyHourly(effectiveHourlyData.slot);
                  setCopiedHourly(true);
                  window.setTimeout(() => setCopiedHourly(false), 1400);
                }}
                className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-[#E8F1FF]/90 hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E]/80 dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[12px] font-semibold active:scale-[0.97] transition-all shrink-0 cursor-pointer"
              >
                <AnimatedCopyIcon size={17} copied={copiedHourly} onSolidBg={false} />
                <span>{copiedHourly ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>

            {/* Compact Slot Picker (filtered to today's work schedule) */}
            <div className="shrink-0 px-3.5 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant bg-white/30 dark:bg-white/[0.025] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {visibleQuickSlots.length === 0 ? (
                <div className="w-full flex items-center justify-between gap-2 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Hôm nay nghỉ ({todayReportScope.summaryLabel})</span>
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setShowAllQuickSlots(true);
                    }}
                    className="font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer shrink-0"
                  >
                    Hiện 7 khung
                  </button>
                </div>
              ) : (
                <>
                  {visibleQuickSlots.map((slot) => {
                    const isSelected = effectiveHourlyData.slot === slot;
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
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[9px] text-[12px] font-semibold tabular-nums transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-xs'
                            : 'bg-white/55 dark:bg-white/[0.06] border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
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
                  {canFilterQuickSlots && (
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic();
                        setShowAllQuickSlots((prev) => {
                          const next = !prev;
                          if (!next && todayReportScope.slots.length > 0 && !todayReportScope.slots.includes(hourlyData.slot)) {
                            const suggested = getSuggestedSlotFromList(todayReportScope.slots);
                            onChangeHourly({ slot: suggested, ...hourlySlots[suggested] });
                          }
                          return next;
                        });
                      }}
                      className="ml-auto px-2 py-1 text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showAllQuickSlots ? 'Ca nay' : 'Tất cả'}
                    </button>
                  )}
                </>
              )}
            </div>

            {/* 4-Row Modern Stepper List (Synced with ReportsView) */}
            <div className="flex-1 min-h-0 flex flex-col overflow-y-auto soft-glass-scroll overscroll-contain divide-y divide-light-outline-variant/80 dark:divide-dark-outline-variant/80">
              {(
                [
                  { key: 'htktCount', label: 'SL khách vào HTKT' },
                  { key: 'consultExtraCount', label: 'SL khách tư vấn thêm được' },
                  { key: 'tradeInVisitCount', label: 'SL khách vào nhập cũ' },
                  { key: 'tradeInSuccessCount', label: 'SL thành công nhập cũ' }
                ] as const
              ).map(({ key, label }) => {
                const value = effectiveHourlyData[key];
                return (
                  <div
                    key={key}
                    className="flex-1 min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white/35 dark:hover:bg-white/[0.03] transition-colors"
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
                      onChange={(nextVal) => onChangeHourly({ ...effectiveHourlyData, [key]: nextVal })}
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
            className="2xl:col-span-4 soft-glass-card rounded-[20px] overflow-hidden flex flex-col h-[410px] 2xl:h-[440px]"
          >
          {/* Card Header */}
          <div className="shrink-0 px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <AnimatedChecklistIcon size={23} className="shrink-0" />
              <h2
                id="tasks-section-heading"
                className="text-[13.5px] sm:text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
              >
                Việc cần làm
              </h2>
              {pendingTasksCount > 0 && (
                <span className="inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[10.5px] sm:text-[11px] font-semibold tabular-nums shrink-0">
                  {pendingTasksCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
              {(['pending', 'all', 'done'] as const).map((f) => {
                const labels = { pending: 'Chưa xong', all: 'Tất cả', done: 'Đã xong' };
                const active = taskFilter === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTaskFilter(f)}
                    className={`px-2 sm:px-2.5 py-1 rounded-[8px] text-[11px] sm:text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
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
            className="shrink-0 p-3 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/60 dark:bg-dark-background/50 flex flex-col gap-2"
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

            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    setNewTaskPriority((prev) => (prev === 'high' ? 'medium' : 'high'))
                  }
                  title={newTaskPriority === 'high' ? 'Đang chọn ưu tiên gấp' : 'Đang chọn mức thường'}
                  className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-[9px] text-[12px] font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    newTaskPriority === 'high'
                      ? 'bg-delete-red/12 text-delete-red border-delete-red/35'
                      : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                    flag
                  </span>
                  <span>{newTaskPriority === 'high' ? 'Gấp' : 'Thường'}</span>
                </button>

                <div className="inline-flex items-center gap-1.5 h-8 flex-1 min-w-[92px] sm:flex-none sm:w-[136px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[9px] px-2.5 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors">
                  <span
                    className="material-symbols-outlined text-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    aria-hidden="true"
                  >
                    schedule
                  </span>
                  <input
                    type="text"
                    maxLength={40}
                    value={newTaskDueTime}
                    onChange={(e) => setNewTaskDueTime(e.target.value)}
                    placeholder="Giờ (15h)"
                    aria-label="Giờ nhắc thực hiện (nhắc trước 2 phút)"
                    className="w-full min-w-0 bg-transparent border-0 p-0 text-[12px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none"
                  />
                </div>

                <label
                  title="Chọn ngày hiện việc (đến ngày mới hiện, hết ngày tự xoá)"
                  className={`relative inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-[9px] border text-[12px] font-medium whitespace-nowrap shrink-0 overflow-hidden transition-colors cursor-pointer ${
                    newTaskDueDate > effectiveDateKey
                      ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978] font-semibold'
                      : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
                    calendar_today
                  </span>
                  <span>{formatTaskDateLabel(newTaskDueDate, effectiveDateKey)}</span>
                  <input
                    type="date"
                    min={effectiveDateKey}
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value || effectiveDateKey)}
                    onClick={(e) => {
                      try {
                        (e.currentTarget as HTMLInputElement).showPicker?.();
                      } catch {
                        // ignore on browsers without showPicker
                      }
                    }}
                    aria-label="Ngày hiện công việc"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              </div>

              {completedTasksCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onHaptic();
                    onClearCompletedTasks();
                  }}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[9px] border border-delete-red/25 bg-delete-red/8 hover:bg-delete-red/14 text-delete-red text-[11.5px] font-semibold active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    delete_outline
                  </span>
                  <span>Xóa đã xong ({completedTasksCount})</span>
                </button>
              )}
            </div>
          </form>

          {/* Multi-Select Bulk Action Bar for Tasks */}
          {isSelectingTasks && (
            <MultiSelectBar
              selectedCount={selectedTaskIds.length}
              totalCount={visibleTasks.length}
              onToggleSelectAll={() => {
                onHaptic();
                const ids = visibleTasks.map((t) => t.id);
                setSelectedTaskIds(ids.every((id) => selectedTaskSet.has(id)) ? [] : ids);
              }}
              onDeleteSelected={() =>
                onBulkDeleteTasks(selectedTaskIds, () => setSelectedTaskIds([]))
              }
              onCancel={() => setSelectedTaskIds([])}
            />
          )}

          {/* Task Items List (Vertically Scrollable) */}
          <div className="flex-1 min-h-0 overflow-y-auto soft-glass-scroll overscroll-contain">
          {visibleTasks.length > 0 ? (
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {visibleTasks.map((task) => {
                const isDueAlert = !task.completed && dueTaskIds.includes(task.id);
                const isInProgress =
                  !task.completed && inProgressTaskKeys.includes(buildTaskAckKey(task));
                const hasReminderTime = !task.completed && !!parseTaskDueTime(task.dueTime);

                return (
                <SwipeableRow
                  key={task.id}
                  as="li"
                  rowId={`task_${task.id}`}
                  isSwipedOpen={swipedRowId === `task_${task.id}`}
                  onSwipeOpenChange={setSwipedRowId}
                  onEdit={() => openEditTaskModal(task)}
                  onDelete={() => onDeleteTask(task.id)}
                  menuTitle={task.title}
                  menuDeleteLabel="Xóa công việc"
                  extraMenuItems={[
                    {
                      label: task.completed ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành',
                      icon: task.completed ? 'undo' : 'check_circle',
                      iconClassName: task.completed
                        ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        : 'text-sync-green',
                      onClick: () => onToggleTask(task.id),
                      dividerAfter: true
                    }
                  ]}
                  onHaptic={onHaptic}
                  selectionMode={isSelectingTasks}
                  isSelected={selectedTaskSet.has(task.id)}
                  onLongPress={() => setSelectedTaskIds([task.id])}
                  onToggleSelect={() => toggleSelectTask(task.id)}
                  contentClassName={`px-4 py-3 flex items-start gap-3 transition-colors group ${
                    isDueAlert
                      ? 'bg-[#FFF9EB] dark:bg-[#262012]'
                      : 'bg-light-surface dark:bg-dark-surface hover:bg-light-background/50 dark:hover:bg-dark-background/40'
                  }`}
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
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                        className="block shrink-0"
                      >
                        <path
                          d="M3.2 8.4L6.4 11.6L12.8 4.8"
                          stroke="currentColor"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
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
                      {isInProgress && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-sync-green/12 text-sync-green text-[10.5px] font-semibold">
                          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                            play_arrow
                          </span>
                          <span>Đang làm</span>
                        </span>
                      )}
                      {task.dueTime && (
                        <span
                          title={hasReminderTime ? 'Tự động nhắc trước 2 phút' : undefined}
                          className={`inline-flex items-center gap-0.5 font-mono text-[11px] px-1.5 py-0.5 rounded-[6px] ${
                            isDueAlert
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-variant dark:bg-dark-surface-variant'
                          }`}
                        >
                          {hasReminderTime && (
                            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                              {isDueAlert ? 'notifications_active' : 'alarm'}
                            </span>
                          )}
                          <span>{task.dueTime}</span>
                        </span>
                      )}
                    </div>
                    {task.note && (
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 break-words">
                        {task.note}
                      </p>
                    )}
                    {isDueAlert && onConfirmTaskInProgress && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onConfirmTaskInProgress(task)}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[8px] bg-[#DCEAFF] hover:bg-[#CCE0FF] text-[#1D4ED8] border border-[#B8D4FF] dark:bg-[#243E6B] dark:hover:bg-[#2C4B80] dark:text-[#DBEAFE] dark:border-[#60A5FA]/35 text-[11.5px] font-semibold active:scale-[0.97] transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            play_arrow
                          </span>
                          <span>Xác nhận đang làm</span>
                        </button>
                      </div>
                    )}
                  </div>
                </SwipeableRow>
                );
              })}
            </ul>
          ) : (
            <div className="h-full py-10 px-6 text-center flex flex-col items-center justify-center gap-1.5">
              <span
                className="material-symbols-outlined text-[28px] text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-70"
                aria-hidden="true"
              >
                {taskFilter === 'done' ? 'check_circle' : 'assignment_turned_in'}
              </span>
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {taskFilter === 'done'
                  ? 'Chưa có việc nào hoàn thành hôm nay'
                  : todayTasks.length > 0
                  ? 'Tuyệt vời! Bạn đã xong hết việc hôm nay'
                  : 'Hôm nay chưa có việc cần làm'}
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                Việc trong ngày tự xoá khi hết ngày; việc hẹn ngày tới sẽ tự hiện khi đến ngày.
              </p>
            </div>
          )}
          </div>

          {futureTasks.length > 0 && (
            <div className="shrink-0 px-3.5 py-2 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-background/55 dark:bg-dark-background/45 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
                <span
                  className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary shrink-0"
                  aria-hidden="true"
                >
                  event_upcoming
                </span>
                <span className="truncate">
                  {futureTasks.length} việc hẹn ngày tới (đến ngày mới hiện)
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  setIsFutureTasksModalOpen(true);
                }}
                className="text-[11.5px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0 cursor-pointer"
              >
                Quản lý
              </button>
            </div>
          )}
        </section>
        </div>

        {/* RIGHT COLUMN: LỊCH LÀM VIỆC */}
        <section
          aria-labelledby="schedule-section-heading"
          className="lg:col-span-6 2xl:col-span-4 soft-glass-card rounded-[20px] overflow-hidden flex flex-col h-[440px] lg:h-[780px] 2xl:h-[440px]"
        >
          {/* Card Header */}
          <div className="shrink-0 px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <AnimatedCalendarIcon size={23} className="shrink-0" />
              <h2
                id="schedule-section-heading"
                className="text-[13.5px] sm:text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
              >
                Lịch làm việc
              </h2>
              {sortedSchedules.length > 0 && (
                <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap shrink-0">
                  {sortedSchedules.length} ngày
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  openAddCoveredShift();
                }}
                title="Thêm ca người khác làm hộ"
                className="inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-[9px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/35 text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  swap_horiz
                </span>
                <span>Làm hộ</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setClipboardError('');
                  setIsPasteModalOpen(true);
                }}
                className="group inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
              >
                <AnimatedPasteIcon size={16} onSolidBg={false} />
                <span>Dán lịch</span>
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
              )}
            </div>
          </div>

          {/* Compact View Mode Switcher: Danh sách | Tháng | Năm */}
          <div className="shrink-0 px-3.5 sm:px-4 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/35 flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Chế độ xem lịch làm việc"
              className="inline-flex items-center p-0.5 rounded-[10px] bg-light-surface-variant/75 dark:bg-dark-surface-variant/75 gap-0.5"
            >
              {(
                [
                  { id: 'list', label: 'Danh sách' },
                  { id: 'month', label: 'Tháng' },
                  { id: 'year', label: 'Năm' }
                ] as const
              ).map((tab) => {
                const active = scheduleViewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      onHaptic();
                      setScheduleViewMode(tab.id);
                    }}
                    className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {coveredSchedulesCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200 tabular-nums whitespace-nowrap">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  swap_horiz
                </span>
                <span>{coveredSchedulesCount} ca làm hộ</span>
              </span>
            )}
          </div>

          {/* Multi-Select Bulk Action Bar for Work Schedules */}
          {scheduleViewMode === 'list' && isSelectingSchedules && (
            <MultiSelectBar
              selectedCount={selectedScheduleIds.length}
              totalCount={displayedDashboardSchedules.length}
              onToggleSelectAll={() => {
                onHaptic();
                const ids = displayedDashboardSchedules.map((s) => s.id);
                setSelectedScheduleIds(ids.every((id) => selectedScheduleSet.has(id)) ? [] : ids);
              }}
              onDeleteSelected={() =>
                onBulkDeleteSchedules(selectedScheduleIds, () => setSelectedScheduleIds([]))
              }
              onCancel={() => setSelectedScheduleIds([])}
            />
          )}

          {/* Scrollable Body: Schedule Rows / Month / Year + Personal Events */}
          <div className="flex-1 min-h-0 overflow-y-auto soft-glass-scroll overscroll-contain flex flex-col">
          {scheduleViewMode === 'month' ? (
            <MonthlyCalendarGrid
              mode="work"
              compact
              workSchedules={schedules}
              initialYear={scheduleMonthJump?.year}
              initialMonth={scheduleMonthJump?.month}
              onAddCoveredShift={(iso) => openAddCoveredShift(iso)}
              onEditShift={(entry) => openEditCoveredShift(entry)}
              onHaptic={onHaptic}
            />
          ) : scheduleViewMode === 'year' ? (
            <YearlyCalendarView
              mode="work"
              compact
              workSchedules={schedules}
              onAddCoveredShift={(iso) => openAddCoveredShift(iso)}
              onEditShift={(entry) => openEditCoveredShift(entry)}
              onSelectMonthForMonthlyView={(year, month) => {
                setScheduleMonthJump({ year, month });
                setScheduleViewMode('month');
              }}
              onHaptic={onHaptic}
            />
          ) : sortedSchedules.length > 0 ? (
            <div className="p-3 flex flex-col gap-2">
              {displayedDashboardSchedules.map((entry) => {
                const isToday = isScheduleEntryToday(entry);
                const isCovered = Boolean(entry.isCoveredByOther);
                const coveredLabel = formatCoveredShiftLabel(entry);
                const dayEvents = findPersonalEventsOnWorkShiftDay(entry, personalEvents);
                const dayStudies = findStudyEntriesOnWorkShiftDay(entry, studyEntries);
                const hasOverlap =
                  dayEvents.some((item) => item.overlaps) ||
                  dayStudies.some((item) => item.overlaps);
                const hasSameDayExtras = dayEvents.length > 0 || dayStudies.length > 0;

                return (
                  <SwipeableRow
                    key={entry.id}
                    rowId={`sched_${entry.id}`}
                    isSwipedOpen={swipedRowId === `sched_${entry.id}`}
                    onSwipeOpenChange={setSwipedRowId}
                    onEdit={() => openManualShiftModal(entry)}
                    onDelete={() => onDeleteSchedule(entry.id)}
                    menuTitle={`${entry.dayLabel}${entry.dateStr ? ` (${entry.dateStr})` : ''} · ${entry.shiftName}`}
                    menuDeleteLabel="Xóa ca làm việc"
                    extraMenuItems={[
                      {
                        label: isCovered ? 'Sửa người làm hộ' : 'Đánh dấu người khác làm hộ',
                        icon: 'swap_horiz',
                        iconClassName: 'text-amber-600 dark:text-amber-300',
                        onClick: () => openEditCoveredShift(entry, true),
                        dividerAfter: !isCovered
                      },
                      ...(isCovered
                        ? [
                            {
                              label: 'Bỏ đánh dấu làm hộ',
                              icon: 'undo',
                              onClick: () => {
                                onHaptic();
                                onSaveSingleSchedule({
                                  ...entry,
                                  isCoveredByOther: false,
                                  coveredBy: ''
                                });
                              },
                              dividerAfter: true
                            }
                          ]
                        : [])
                    ]}
                    onHaptic={onHaptic}
                    selectionMode={isSelectingSchedules}
                    isSelected={selectedScheduleSet.has(entry.id)}
                    onLongPress={() => setSelectedScheduleIds([entry.id])}
                    onToggleSelect={() => toggleSelectSchedule(entry.id)}
                    containerClassName={`rounded-[12px] border transition-colors group ${
                      hasOverlap
                        ? 'border-delete-red/45'
                        : isCovered
                        ? 'border-amber-500/45'
                        : isToday
                        ? 'border-light-primary dark:border-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                    contentClassName={`px-3.5 py-2.5 flex flex-col gap-1.5 ${
                      hasOverlap
                        ? 'bg-[#FFF5F5] dark:bg-[#241519]'
                        : isCovered
                        ? 'bg-amber-500/[0.07] dark:bg-amber-400/[0.08]'
                        : isToday
                        ? 'bg-[#F0F6FF] dark:bg-[#131F36]'
                        : 'bg-light-surface dark:bg-dark-surface'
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

                          {isCovered && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] text-[11.5px] font-semibold border border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200">
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                swap_horiz
                              </span>
                              <span>{coveredLabel}</span>
                            </span>
                          )}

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
                  </SwipeableRow>
                );
              })}

              {sortedSchedules.length > 3 && (
                <button
                  type="button"
                  onClick={() => {
                    onHaptic();
                    setShowAllDashboardSchedules((prev) => !prev);
                  }}
                  className="w-full py-1.5 rounded-[9px] border border-dashed border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 bg-light-surface/60 dark:bg-dark-surface/60 text-[12px] font-medium text-light-primary dark:text-dark-primary flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {showAllDashboardSchedules ? 'expand_less' : 'expand_more'}
                  </span>
                  <span>
                    {showAllDashboardSchedules
                      ? 'Thu gọn còn 3 ngày gần nhất'
                      : `Xem tất cả (${sortedSchedules.length} ngày)`}
                  </span>
                </button>
              )}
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
                <button
                  type="button"
                  onClick={() => openAddCoveredShift()}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[10px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/35 text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    swap_horiz
                  </span>
                  <span>+ Ca làm hộ</span>
                </button>
              </div>
            </div>
          )}

          {/* Integrated Personal Events Section inside Lịch làm việc Card (list view) */}
          {scheduleViewMode === 'list' && (
          <div className="mt-auto border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/40 px-3.5 sm:px-4 py-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span
                  className="material-symbols-outlined text-[18px] text-rose-500 dark:text-rose-400 shrink-0"
                  aria-hidden="true"
                >
                  celebration
                </span>
                <span className="text-[13.5px] sm:text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                  Sự kiện cá nhân
                </span>
                {personalEvents.length > 0 && (
                  <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                    {personalEvents.length}
                  </span>
                )}
                {personalEventConflictCount > 0 && (
                  <span className="text-[11px] font-semibold text-delete-red tabular-nums whitespace-nowrap shrink-0">
                    · {personalEventConflictCount} trùng
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPasteEventModalOpen(true)}
                  className="group inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                >
                  <AnimatedPasteIcon size={16} onSolidBg={false} />
                  <span className="sm:hidden">Dán</span>
                  <span className="hidden sm:inline">Dán sự kiện</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewEventModal()}
                  aria-label="Thêm sự kiện cá nhân"
                  title="Thêm sự kiện cá nhân"
                  className="group inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer"
                >
                  <AnimatedPlusIcon size={15} onSolidBg={false} />
                </button>
                {personalEvents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      onCopyText(
                        formatPersonalEventsForCopy(
                          sortPersonalEvents(personalEvents),
                          schedules,
                          studyEntries
                        ),
                        'Đã sao chép danh sách sự kiện cá nhân'
                      );
                    }}
                    aria-label="Sao chép sự kiện cá nhân"
                    title="Sao chép sự kiện gửi Zalo"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      content_copy
                    </span>
                  </button>
                )}
              </div>
            </div>

            {isSelectingEvents && (
              <MultiSelectBar
                compact
                selectedCount={selectedEventIds.length}
                totalCount={displayedDashboardEvents.length}
                onToggleSelectAll={() => {
                  onHaptic();
                  const ids = displayedDashboardEvents.map((e) => e.id);
                  setSelectedEventIds(ids.every((id) => selectedEventSet.has(id)) ? [] : ids);
                }}
                onDeleteSelected={() =>
                  onBulkDeletePersonalEvents(selectedEventIds, () => setSelectedEventIds([]))
                }
                onCancel={() => setSelectedEventIds([])}
              />
            )}

            {dashboardEventSource.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {displayedDashboardEvents.map((ev) => {
                  const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
                  const eff = getEffectiveEventDate(ev);
                  const badge = getEventCountdownBadge(ev);
                  const conflicts = findEventConflicts(ev, schedules, studyEntries);
                  const hasConflict = conflicts.total > 0;

                  return (
                    <SwipeableRow
                      key={ev.id}
                      rowId={`ev_${ev.id}`}
                      isSwipedOpen={swipedRowId === `ev_${ev.id}`}
                      onSwipeOpenChange={setSwipedRowId}
                      onEdit={() => openEditEventModal(ev)}
                      onDelete={() => onDeletePersonalEvent(ev.id)}
                      menuTitle={ev.title}
                      menuDeleteLabel="Xóa sự kiện"
                      onHaptic={onHaptic}
                      selectionMode={isSelectingEvents}
                      isSelected={selectedEventSet.has(ev.id)}
                      onLongPress={() => setSelectedEventIds([ev.id])}
                      onToggleSelect={() => toggleSelectEvent(ev.id)}
                      containerClassName={`rounded-[10px] border transition-colors group ${
                        hasConflict
                          ? 'border-delete-red/40'
                          : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80'
                      }`}
                      contentClassName={`px-3 py-2 flex items-center justify-between gap-2 ${
                        hasConflict
                          ? 'bg-[#FFF5F5] dark:bg-[#241519]'
                          : 'bg-light-surface dark:bg-dark-surface'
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
                    </SwipeableRow>
                  );
                })}
                {dashboardEventSource.length > 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setShowAllDashboardEvents((prev) => !prev);
                    }}
                    className="w-full py-1.5 rounded-[9px] border border-dashed border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 bg-light-surface/60 dark:bg-dark-surface/60 text-[12px] font-medium text-light-primary dark:text-dark-primary flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {showAllDashboardEvents ? 'expand_less' : 'expand_more'}
                    </span>
                    <span>
                      {showAllDashboardEvents
                        ? 'Thu gọn còn 3 sự kiện gần nhất'
                        : `Xem tất cả (${dashboardEventSource.length} sự kiện)`}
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
          )}
          </div>
        </section>
      </div>

      {/* COMPACT WARRANTY SO QUICK SUMMARY CARD */}
      {onOpenWarranty && (
        <section className="soft-glass-card rounded-[20px] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  build_circle
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface leading-tight">
                  Theo dõi phiếu bảo hành (SO)
                </h2>
                <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {warrantyOrders.length > 0
                    ? `${warrantyOrders.filter((o) => o.status !== 'returned_to_customer').length} phiếu đang theo dõi`
                    : 'Dán nhanh bảng SO từ Excel hoặc ảnh chụp màn hình'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onHaptic();
                onOpenWarranty();
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-light-primary/12 dark:bg-dark-primary/18 text-light-primary dark:text-[#93C5FD] hover:bg-light-primary/20 text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              <span>{warrantyOrders.length > 0 ? 'Mở bảng SO' : 'Dán bảng SO'}</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>

          {warrantyOrders.length > 0 && (() => {
            const activeOrders = sortWarrantyOrders(
              warrantyOrders.filter((o) => o.status !== 'returned_to_customer'),
              now
            );
            const atShopOrders = activeOrders.filter((o) => o.status === 'at_shop');
            const atShopUncontacted = atShopOrders.filter((o) => !o.customerContacted).length;
            const overdueOrSoonCount = activeOrders.filter((o) => {
              const u = getWarrantyUrgency(o, now);
              return u.isOverdue || u.isDueSoon;
            }).length;

            return (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {atShopOrders.length > 0 && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {atShopOrders.length} tại shop
                      {atShopUncontacted > 0 ? ` (${atShopUncontacted} chưa LH)` : ' (đã LH)'}
                    </span>
                  )}
                  {overdueOrSoonCount > 0 && (
                    <span className="font-semibold text-rose-700 dark:text-rose-300">
                      {overdueOrSoonCount} quá hạn / sắp hạn
                    </span>
                  )}
                  <span>Tổng {warrantyOrders.length} phiếu</span>
                </div>

                {activeOrders.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {activeOrders.slice(0, 3).map((order) => {
                      const meta = WARRANTY_STATUS_MAP[order.status] || WARRANTY_STATUS_MAP.repairing;
                      const urg = getWarrantyUrgency(order, now);
                      return (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => {
                            onHaptic();
                            onOpenWarranty();
                          }}
                          className={`rounded-[12px] border px-3 py-2.5 text-left transition-colors hover:border-light-primary/50 cursor-pointer flex flex-col gap-1.5 ${meta.rowHighlightClass}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                              {order.soCode}
                            </span>
                            <span
                              className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                                urg.tone === 'overdue'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : urg.tone === 'soon'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              {urg.label}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span className="truncate flex items-center gap-1.5 min-w-0">
                              <span
                                className={`truncate font-medium ${
                                  order.status === 'at_shop'
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : ''
                                }`}
                              >
                                {meta.shortLabel}
                              </span>
                              {order.status === 'at_shop' && (
                                <span
                                  className={`font-semibold shrink-0 ${
                                    order.customerContacted
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  · {order.customerContacted ? 'Đã LH' : 'Chưa LH'}
                                </span>
                              )}
                            </span>
                            <span className="font-mono tabular-nums shrink-0">
                              {order.receivedAt.split(' ')[0]} - {order.dueAt.split(' ')[0]}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* QUICK NOTES SECTION */}
      <QuickNotesSection
        notes={quickNotes}
        onAddNote={onAddQuickNote}
        onUpdateNote={onUpdateQuickNote}
        onTogglePinNote={onTogglePinQuickNote}
        onDeleteNote={onDeleteQuickNote}
        onCopyText={onCopyText}
        onHaptic={onHaptic}
      />

      {/* SMART PASTE WORK SCHEDULE MODAL */}
      <BottomSheetModal
        isOpen={isPasteModalOpen}
        onClose={() => setIsPasteModalOpen(false)}
        ariaLabelledBy="paste-schedule-title"
        panelClassName="sm:max-w-xl md:max-w-[700px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4"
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
                className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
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
      </BottomSheetModal>

      {/* MANUAL ADD / EDIT SHIFT MODAL */}
      <BottomSheetModal
        isOpen={isShiftModalOpen}
        onClose={() => setIsShiftModalOpen(false)}
        asForm
        onSubmit={handleSubmitManualShift}
        ariaLabelledBy="shift-modal-title"
        panelClassName="sm:max-w-lg md:max-w-[600px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4"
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
                className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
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

            {/* Covered by someone else toggle + colleague name */}
            <div className="rounded-[12px] border border-amber-500/30 bg-amber-500/[0.06] dark:bg-amber-400/[0.07] p-3 flex flex-col gap-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="material-symbols-outlined text-[17px] text-amber-700 dark:text-amber-300 shrink-0"
                    aria-hidden="true"
                  >
                    swap_horiz
                  </span>
                  <span className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Người khác làm hộ ca này
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={shiftIsCoveredByOther}
                  onChange={(e) => setShiftIsCoveredByOther(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 cursor-pointer shrink-0"
                />
              </label>

              {shiftIsCoveredByOther && (
                <input
                  type="text"
                  maxLength={60}
                  value={shiftCoveredBy}
                  onChange={(e) => setShiftCoveredBy(e.target.value)}
                  placeholder="Tên người làm hộ (VD: A Thành, Hùng...)"
                  className="bg-light-surface dark:bg-dark-surface border border-amber-500/35 rounded-[9px] px-3 py-1.5 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-amber-500 focus:outline-none"
                />
              )}
            </div>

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
      </BottomSheetModal>

      {/* EDIT TASK MODAL */}
      <BottomSheetModal
        isOpen={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        asForm
        onSubmit={handleSaveEditTask}
        ariaLabelledBy="edit-task-title"
        panelClassName="sm:max-w-lg md:max-w-[600px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4"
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
                className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Ngày hiện việc
                </span>
                <input
                  type="date"
                  min={effectiveDateKey}
                  value={editTaskDueDate}
                  onChange={(e) => setEditTaskDueDate(e.target.value || effectiveDateKey)}
                  className="bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>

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
      </BottomSheetModal>

      {/* FUTURE SCHEDULED TASKS MANAGER MODAL */}
      <BottomSheetModal
        isOpen={isFutureTasksModalOpen}
        onClose={() => setIsFutureTasksModalOpen(false)}
        ariaLabelledBy="future-tasks-modal-title"
        panelClassName="sm:max-w-lg md:max-w-[560px] max-h-[85vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              event_upcoming
            </span>
            <div>
              <h3
                id="future-tasks-modal-title"
                className="font-semibold text-[15px] text-light-on-surface dark:text-dark-on-surface"
              >
                Việc hẹn ngày tới ({futureTasks.length})
              </h3>
              <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Các việc này đang ẩn và sẽ tự động hiện trong danh sách khi đến đúng ngày.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => setIsFutureTasksModalOpen(false)}
            className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {futureTasks.length > 0 ? (
          <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-[14px] border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
            {futureTasks.map((task) => {
              const targetDateKey = getEffectiveTaskDateKey(task, effectiveDateKey);
              return (
                <li
                  key={task.id}
                  className="px-3.5 py-2.5 bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] text-[10.5px] font-semibold">
                        {formatTaskDateLabel(targetDateKey, effectiveDateKey)}
                      </span>
                      {task.dueTime && (
                        <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-[6px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {task.dueTime}
                        </span>
                      )}
                      {task.priority === 'high' && (
                        <span className={`inline-flex items-center px-1.5 py-0.2 rounded-[6px] text-[10px] font-semibold border ${PRIORITY_META.high.className}`}>
                          Gấp
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface mt-1 break-words">
                      {task.title}
                    </p>
                    {task.note && (
                      <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 break-words">
                        {task.note}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Sửa ${task.title}`}
                      onClick={() => {
                        setIsFutureTasksModalOpen(false);
                        openEditTaskModal(task);
                      }}
                      className="w-8 h-8 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[17px]">edit</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa ${task.title}`}
                      onClick={() => onDeleteTask(task.id)}
                      className="w-8 h-8 rounded-[8px] flex items-center justify-center text-delete-red hover:bg-delete-red/10 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[17px]">delete_outline</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[13px] text-center py-6 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Không còn việc hẹn ngày tới nào.
          </p>
        )}
      </BottomSheetModal>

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

      {/* COVERED SHIFT MODAL (DIRECT ADD/EDIT FROM LIST, MONTH & YEAR) */}
      <CoveredShiftModal
        isOpen={isCoveredModalOpen}
        onClose={() => setIsCoveredModalOpen(false)}
        existingSchedules={schedules}
        editingShift={editingCoveredShift}
        initialIsoDate={coveredInitialIso}
        defaultCoveredOn={coveredDefaultOn}
        onSave={onSaveSingleSchedule}
        onDelete={onDeleteSchedule}
        onHaptic={onHaptic}
      />
    </div>
  );
};
