import React, { useEffect, useMemo, useState } from 'react';
import { BottomSheetModal } from './BottomSheetModal';
import {
  PersonalEvent,
  ScheduleEntry,
  StudyColor,
  StudyEntry,
  StudyMode,
  StudySession
} from '../types';
import { findPersonalEventsForStudyEntry } from '../utils/eventHelpers';
import { WEEKDAY_DISPLAY, getWeekdayKeyFromDate } from '../utils/scheduleParser';
import {
  ParsedStudyItem,
  STUDY_COLORS,
  STUDY_MODE_LABELS,
  STUDY_SESSION_LABELS,
  STUDY_SESSION_SHORT,
  STUDY_WEEKDAYS,
  TIME_PRESETS,
  computeStudySortOrder,
  dateStrToIsoInput,
  findConflictingWorkShift,
  findNextUpcomingStudyEntry,
  formatStudyScheduleForCopy,
  formatStudyTimeRange,
  getRelativeDateLabel,
  inferSessionFromTime,
  isStudyEntryPast,
  isStudyEntryToday,
  isoInputToDateInfo,
  parseFlexibleStudyDate,
  parsePastedStudyScheduleDetailed,
  sortStudyEntries
} from '../utils/studyParser';
import {
  AnimatedCopyIcon,
  AnimatedPasteIcon,
  AnimatedPlusIcon,
  AnimatedStudyIcon
} from './AnimatedIcons';
import { PersonalEventsView } from './PersonalEventsView';
import { MonthlyCalendarGrid, CalendarViewMode } from './MonthlyCalendarGrid';
import { YearlyCalendarView } from './YearlyCalendarView';
import { CoveredShiftModal } from './CoveredShiftModal';
import { WeekNavigatorBar } from './WeekNavigatorBar';
import { SwipeableRow } from './SwipeableRow';
import { MultiSelectBar } from './MultiSelectBar';
import { ParsedPersonalEventItem, findEventConflicts } from '../utils/eventHelpers';
import { buildWeekData, findNextUpcomingWeekHint } from '../utils/weekHelpers';

interface StudyScheduleViewProps {
  studyEntries: StudyEntry[];
  workSchedules: ScheduleEntry[];
  personalEvents: PersonalEvent[];
  onSaveSingleStudy: (
    entry: Omit<StudyEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedStudy: (
    entries: ParsedStudyItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onDeleteStudy: (id: string) => Promise<void> | void;
  onBulkDeleteStudy: (ids: string[], onDone?: () => void) => void;
  onSavePersonalEvent: (
    event: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedPersonalEvents: (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onDeletePersonalEvent: (id: string) => Promise<void> | void;
  onBulkDeletePersonalEvents: (ids: string[], onDone?: () => void) => void;
  onSaveSingleSchedule?: (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeleteSchedule?: (id: string) => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}

const COLOR_MAP = Object.fromEntries(STUDY_COLORS.map((c) => [c.id, c])) as Record<
  StudyColor,
  (typeof STUDY_COLORS)[number]
>;

function getColorMeta(color?: StudyColor) {
  return (color && COLOR_MAP[color]) || COLOR_MAP.cobalt;
}

function getTodayLabelVi(now: Date): string {
  const wk = getWeekdayKeyFromDate(now);
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${WEEKDAY_DISPLAY[wk] || wk}, ${dd}/${mm}`;
}

export const StudyScheduleView: React.FC<StudyScheduleViewProps> = ({
  studyEntries,
  workSchedules,
  personalEvents,
  onSaveSingleStudy,
  onSavePastedStudy,
  onDeleteStudy,
  onBulkDeleteStudy,
  onSavePersonalEvent,
  onSavePastedPersonalEvents,
  onDeletePersonalEvent,
  onBulkDeletePersonalEvents,
  onSaveSingleSchedule,
  onDeleteSchedule,
  onCopyText,
  onHaptic
}) => {
  const now = useMemo(() => new Date(), []);
  const todayWeekday = getWeekdayKeyFromDate(now);
  const todayLabel = getTodayLabelVi(now);

  // Top-level section switcher inside Lịch học & Sự kiện
  const [activeSection, setActiveSection] = useState<'study' | 'events' | 'unified'>('study');

  // View & Filter state (default to chronological list for date-based training schedules)
  const [viewMode, setViewMode] = useState<CalendarViewMode>('list');
  const [jumpMonthTarget, setJumpMonthTarget] = useState<{ year: number; month: number } | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [dayFilter, setDayFilter] = useState<'all' | string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | StudyMode>('all');
  const [copiedSchedule, setCopiedSchedule] = useState(false);
  const [swipedStudyId, setSwipedStudyId] = useState<string | null>(null);
  const [selectedStudyIds, setSelectedStudyIds] = useState<string[]>([]);

  // Covered Shift modal state (for study tab's month/year views)
  const [isCoveredModalOpen, setIsCoveredModalOpen] = useState(false);
  const [editingCoveredShift, setEditingCoveredShift] = useState<ScheduleEntry | null>(null);
  const [coveredInitialIso, setCoveredInitialIso] = useState<string | undefined>(undefined);

  const openAddCoveredShift = (isoDate?: string) => {
    setEditingCoveredShift(null);
    setCoveredInitialIso(isoDate);
    setIsCoveredModalOpen(true);
  };

  const openEditCoveredShift = (entry: ScheduleEntry) => {
    setEditingCoveredShift(entry);
    setCoveredInitialIso(undefined);
    setIsCoveredModalOpen(true);
  };

  const handleJumpToMonth = (year: number, monthIndex: number) => {
    setJumpMonthTarget({ year, month: monthIndex });
    setViewMode('month');
  };

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [weekdayKey, setWeekdayKey] = useState<string>(todayWeekday);
  const [session, setSession] = useState<StudySession>('morning');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('');
  const [periods, setPeriods] = useState('100% tham gia');
  const [room, setRoom] = useState('Online');
  const [instructor, setInstructor] = useState('');
  const [mode, setMode] = useState<StudyMode>('online');
  const [dateStr, setDateStr] = useState('');
  const [note, setNote] = useState('');
  const [color, setColor] = useState<StudyColor>('cobalt');

  // Smart Paste Modal state
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState<string>('ALL');
  const [pasteSaveMode, setPasteSaveMode] = useState<'replace' | 'append'>('append');
  const [clipboardError, setClipboardError] = useState('');

  // Sorted & derived data
  const sortedEntries = useMemo(() => sortStudyEntries(studyEntries), [studyEntries]);

  const conflictMap = useMemo(() => {
    const map = new Map<string, ScheduleEntry>();
    for (const item of sortedEntries) {
      const conflict = findConflictingWorkShift(item, workSchedules);
      if (conflict) map.set(item.id, conflict);
    }
    return map;
  }, [sortedEntries, workSchedules]);

  const eventConflictMap = useMemo(() => {
    const map = new Map<string, PersonalEvent[]>();
    for (const item of sortedEntries) {
      const matched = findPersonalEventsForStudyEntry(item, personalEvents);
      if (matched.length > 0) map.set(item.id, matched);
    }
    return map;
  }, [sortedEntries, personalEvents]);

  const totalConflictedStudies = useMemo(() => {
    const ids = new Set<string>();
    conflictMap.forEach((_, id) => ids.add(id));
    eventConflictMap.forEach((_, id) => ids.add(id));
    return ids.size;
  }, [conflictMap, eventConflictMap]);

  const personalEventConflictsCount = useMemo(() => {
    let count = 0;
    for (const ev of personalEvents) {
      if (findEventConflicts(ev, workSchedules, studyEntries).total > 0) count++;
    }
    return count;
  }, [personalEvents, workSchedules, studyEntries]);

  const totalAllConflicts = totalConflictedStudies + personalEventConflictsCount;

  const todayEntries = useMemo(
    () => sortedEntries.filter((e) => isStudyEntryToday(e, now) && !isStudyEntryPast(e, now)),
    [sortedEntries, now]
  );

  const upcomingInfo = useMemo(
    () => findNextUpcomingStudyEntry(sortedEntries, now),
    [sortedEntries, now]
  );
  const upcomingEntry = upcomingInfo?.entry || null;

  const onlineCount = useMemo(
    () => sortedEntries.filter((e) => e.mode === 'online').length,
    [sortedEntries]
  );

  const examCount = useMemo(
    () => sortedEntries.filter((e) => e.mode === 'exam').length,
    [sortedEntries]
  );

  const filteredEntries = useMemo(() => {
    return sortedEntries.filter((entry) => {
      if (dayFilter !== 'all' && entry.weekdayKey !== dayFilter) return false;
      if (modeFilter !== 'all' && entry.mode !== modeFilter) return false;
      return true;
    });
  }, [sortedEntries, dayFilter, modeFilter]);

  const studyWeekData = useMemo(
    () => buildWeekData(weekOffset, workSchedules, filteredEntries, personalEvents, now),
    [weekOffset, workSchedules, filteredEntries, personalEvents, now]
  );

  const visibleWeekDays = useMemo(() => {
    if (dayFilter !== 'all') {
      return studyWeekData.days.filter((d) => d.weekdayKey === dayFilter);
    }
    return studyWeekData.days;
  }, [studyWeekData, dayFilter]);

  const nextStudyWeekHint = useMemo(
    () => findNextUpcomingWeekHint('study', weekOffset, filteredEntries, personalEvents, now),
    [weekOffset, filteredEntries, personalEvents, now]
  );

  // Prune deleted study IDs from selection
  useEffect(() => {
    setSelectedStudyIds((prev) => {
      if (prev.length === 0) return prev;
      const existing = new Set(studyEntries.map((item) => item.id));
      const next = prev.filter((id) => existing.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [studyEntries]);

  const isSelectingStudy = selectedStudyIds.length > 0;
  const selectedStudySet = useMemo(() => new Set(selectedStudyIds), [selectedStudyIds]);

  const toggleSelectStudy = (id: string) => {
    setSelectedStudyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllStudy = () => {
    onHaptic();
    const visibleIds = filteredEntries.map((item) => item.id);
    if (visibleIds.every((id) => selectedStudySet.has(id))) {
      setSelectedStudyIds([]);
    } else {
      setSelectedStudyIds(visibleIds);
    }
  };

  // Live paste parsing
  const pasteParseResult = useMemo(
    () => parsePastedStudyScheduleDetailed(pasteRawText),
    [pasteRawText]
  );

  const activeParsedItems = useMemo(() => {
    if (
      selectedEmployeeFilter !== 'ALL' &&
      pasteParseResult.employeeNames.includes(selectedEmployeeFilter)
    ) {
      return pasteParseResult.entries.filter((i) => i.employeeName === selectedEmployeeFilter);
    }
    return pasteParseResult.entries;
  }, [pasteParseResult, selectedEmployeeFilter]);

  // Modal helpers
  const openAddModal = (defaultDay?: string, existing?: StudyEntry, presetDate?: string) => {
    if (existing) {
      setEditingId(existing.id);
      setSubject(existing.subject);
      setWeekdayKey(existing.weekdayKey || todayWeekday);
      setSession(existing.session);
      setStartTime(existing.startTime || '');
      setEndTime(existing.endTime || '');
      setPeriods(existing.periods || '');
      setRoom(existing.room || '');
      setInstructor(existing.instructor || '');
      setMode(existing.mode);
      setDateStr(existing.dateStr || '');
      setNote(existing.note || '');
      setColor(existing.color || 'cobalt');
    } else {
      setEditingId(null);
      setSubject('');
      setWeekdayKey(defaultDay || (dayFilter !== 'all' ? dayFilter : todayWeekday));
      setSession('morning');
      setStartTime('09:00');
      setEndTime('');
      setPeriods('100% tham gia');
      setRoom('Online');
      setInstructor('');
      setMode('online');
      setDateStr(presetDate || '');
      setNote('');
      setColor('cobalt');
    }
    setIsModalOpen(true);
  };

  const handleApplyTimePreset = (presetId: string) => {
    const preset = TIME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onHaptic();
    setStartTime(preset.startTime);
    setEndTime(preset.endTime);
    setSession(preset.session);
  };

  const handleDatePickerChange = (isoVal: string) => {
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

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = subject.trim().slice(0, 120);
    if (!cleanSubject) return;

    const parsedDate = dateStr.trim() ? parseFlexibleStudyDate(dateStr) : null;
    const finalDateStr = parsedDate ? parsedDate.dateStr : dateStr.trim().slice(0, 20);
    const finalWeekday = parsedDate ? parsedDate.weekdayKey : weekdayKey;
    const resolvedSession = startTime ? inferSessionFromTime(startTime, periods) : session;

    onHaptic();
    await onSaveSingleStudy({
      id: editingId || undefined,
      subject: cleanSubject,
      weekdayKey: finalWeekday,
      session: resolvedSession,
      startTime: startTime.trim().slice(0, 10),
      endTime: endTime.trim().slice(0, 10),
      periods: periods.trim().slice(0, 30),
      room: room.trim().slice(0, 80),
      instructor: instructor.trim().slice(0, 80),
      mode,
      dateStr: finalDateStr.slice(0, 20),
      note: note.trim().slice(0, 240),
      color,
      sortOrder: computeStudySortOrder(finalWeekday, resolvedSession, startTime)
    });
    setIsModalOpen(false);
  };

  const handleReadClipboard = async () => {
    setClipboardError('');
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setPasteRawText(text);
        setSelectedEmployeeFilter('ALL');
        onHaptic();
      } else {
        setClipboardError('Bộ nhớ tạm đang trống. Hãy sao chép lịch học / đào tạo trước.');
      }
    } catch {
      setClipboardError('Trình duyệt chặn đọc bộ nhớ tạm tự động. Hãy bấm vào ô dưới và dán (Ctrl+V).');
    }
  };

  const handleConfirmPaste = async () => {
    if (activeParsedItems.length === 0) return;
    onHaptic();
    await onSavePastedStudy(
      activeParsedItems,
      studyEntries.length > 0 ? pasteSaveMode : 'replace'
    );
    setIsPasteModalOpen(false);
    setPasteRawText('');
    setSelectedEmployeeFilter('ALL');
    setClipboardError('');
  };

  const handleCopyAll = () => {
    onHaptic();
    onCopyText(formatStudyScheduleForCopy(sortedEntries), 'Đã sao chép lịch học');
    setCopiedSchedule(true);
    window.setTimeout(() => setCopiedSchedule(false), 1400);
  };

  return (
    <div className="w-full flex flex-col gap-5">
      {/* Top 4-Card Summary Strip */}
      <section
        aria-label="Tóm tắt lịch học"
        className="grid grid-cols-2 xl:grid-cols-4 auto-rows-fr gap-2 sm:gap-2.5 md:gap-3"
      >
        {/* KPI 1: Hôm nay / Buổi gần nhất */}
        <div className="soft-glass-card h-full rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {todayEntries.length > 0 ? `Học hôm nay · ${todayLabel}` : `Buổi sắp tới · ${todayLabel}`}
            </span>
            <AnimatedStudyIcon size={21} className="shrink-0 sm:scale-110" />
          </div>
          {upcomingEntry ? (
            <div className="min-w-0">
              <p className="text-[14.5px] sm:text-[16px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
                {upcomingEntry.subject}
              </p>
              <p className="font-mono text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate tabular-nums">
                {[
                  upcomingEntry.dateStr || WEEKDAY_DISPLAY[upcomingEntry.weekdayKey],
                  formatStudyTimeRange(upcomingEntry)
                    ? `${STUDY_SESSION_SHORT[upcomingEntry.session]} ${formatStudyTimeRange(upcomingEntry)}`
                    : STUDY_SESSION_LABELS[upcomingEntry.session],
                  upcomingEntry.mode === 'online' ? 'Online' : upcomingEntry.room
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-1.5 min-w-0">
              <span className="text-[12.5px] sm:text-[14px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {sortedEntries.length > 0 ? 'Không có buổi sắp tới' : 'Chưa có lịch'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setClipboardError('');
                  setIsPasteModalOpen(true);
                }}
                className="text-[11px] sm:text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0 cursor-pointer"
              >
                Dán lịch
              </button>
            </div>
          )}
        </div>

        {/* KPI 2: Tổng buổi */}
        <div className="soft-glass-card h-full rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Tổng lịch học
            </span>
            <span
              className="material-symbols-outlined text-[18px] sm:text-[20px] text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              event_note
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1.5 min-w-0">
            <span className="text-[15px] sm:text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
              {sortedEntries.length} buổi
            </span>
            <span className="text-[10.5px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
              {todayEntries.length > 0 ? `${todayEntries.length} hôm nay` : 'Hôm nay trống'}
            </span>
          </div>
        </div>

        {/* KPI 3: Sự kiện cá nhân */}
        <button
          type="button"
          onClick={() => setActiveSection('events')}
          className="soft-glass-card h-full hover:border-light-primary/60 dark:hover:border-dark-primary/50 rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 text-left transition-all cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Sự kiện cá nhân
            </span>
            <span
              className="material-symbols-outlined text-[18px] sm:text-[20px] text-rose-500 dark:text-rose-400 shrink-0"
              aria-hidden="true"
            >
              celebration
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1.5 w-full min-w-0">
            <span className="text-[15px] sm:text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
              {personalEvents.length} sự kiện
            </span>
            <span className="text-[10.5px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {personalEventConflictsCount > 0
                ? `${personalEventConflictsCount} bị trùng`
                : 'Cưới hỏi, sinh nhật...'}
            </span>
          </div>
        </button>

        {/* KPI 4: Đối chiếu trùng ca làm việc & sự kiện cá nhân */}
        <button
          type="button"
          onClick={() => setActiveSection('unified')}
          className="soft-glass-card h-full hover:border-light-primary/60 dark:hover:border-dark-primary/50 rounded-[18px] p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2 text-left transition-all cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
            <span className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Đối chiếu lịch
            </span>
            <span
              className={`material-symbols-outlined text-[18px] sm:text-[20px] shrink-0 ${
                totalAllConflicts > 0 ? 'text-delete-red' : 'text-sync-green'
              }`}
              aria-hidden="true"
            >
              {totalAllConflicts > 0 ? 'warning' : 'verified'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1.5 w-full min-w-0">
            <span
              className={`text-[14.5px] sm:text-[17px] font-bold tracking-[-0.2px] tabular-nums truncate ${
                totalAllConflicts > 0
                  ? 'text-delete-red'
                  : 'text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {totalAllConflicts > 0 ? `${totalAllConflicts} bị trùng` : 'Không trùng'}
            </span>
            <span className="text-[10.5px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate shrink-0">
              Tổng hợp
            </span>
          </div>
        </button>
      </section>

      {/* Top Segmented Section Switcher + Shared Danh sách / Theo tuần / Theo tháng Switcher */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
        {/* Mobile: 2 compact side-by-side select dropdowns */}
        <div className="grid grid-cols-2 gap-2 w-full sm:hidden">
          <div className="soft-glass-pill relative flex items-center rounded-[13px] min-w-0">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary pl-2.5 shrink-0 pointer-events-none"
              aria-hidden="true"
            >
              {activeSection === 'study'
                ? 'school'
                : activeSection === 'events'
                ? 'celebration'
                : 'calendar_month'}
            </span>
            <select
              aria-label="Chọn mục lịch"
              value={activeSection}
              onChange={(e) => {
                onHaptic();
                setActiveSection(e.target.value as 'study' | 'events' | 'unified');
              }}
              className="w-full min-w-0 appearance-none bg-transparent border-0 py-2.5 pl-1.5 pr-7 text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none truncate cursor-pointer"
            >
              <option value="study" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                {sortedEntries.length > 0 ? `Lịch học (${sortedEntries.length})` : 'Lịch học'}
              </option>
              <option value="events" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                {personalEvents.length > 0 ? `Sự kiện (${personalEvents.length})` : 'Sự kiện'}
              </option>
              <option value="unified" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                Lịch tổng hợp
              </option>
            </select>
            {((activeSection === 'events' && personalEventConflictsCount > 0) ||
              (activeSection === 'unified' && totalAllConflicts > 0)) && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-delete-red absolute right-6 pointer-events-none"
                aria-hidden="true"
              />
            )}
            <span
              className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute right-2 pointer-events-none"
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>

          <div className="soft-glass-pill relative flex items-center rounded-[13px] min-w-0">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary pl-2.5 shrink-0 pointer-events-none"
              aria-hidden="true"
            >
              {viewMode === 'list'
                ? 'view_agenda'
                : viewMode === 'week'
                ? 'view_week'
                : viewMode === 'month'
                ? 'calendar_view_month'
                : 'date_range'}
            </span>
            <select
              aria-label="Chế độ hiển thị lịch"
              value={viewMode}
              onChange={(e) => {
                onHaptic();
                setViewMode(e.target.value as CalendarViewMode);
              }}
              className="w-full min-w-0 appearance-none bg-transparent border-0 py-2.5 pl-1.5 pr-7 text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none truncate cursor-pointer"
            >
              <option value="list" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                Danh sách
              </option>
              <option value="week" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                Theo tuần
              </option>
              <option value="month" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                Theo tháng
              </option>
              <option value="year" className="bg-white dark:bg-[#161C2A] text-light-on-surface dark:text-dark-on-surface">
                Theo năm
              </option>
            </select>
            <span
              className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute right-2 pointer-events-none"
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>
        </div>

        {/* Tablet & Desktop: Segmented pill bars */}
        <div className="hidden sm:flex sm:flex-row sm:flex-wrap sm:items-center gap-2 min-w-0">
          <div
            role="tablist"
            aria-label="Chuyển mục lịch học và sự kiện"
            className="soft-glass-pill inline-flex items-center p-1 rounded-[14px] gap-1"
          >
            {(
              [
                {
                  id: 'study',
                  label: 'Lịch học',
                  count: sortedEntries.length,
                  icon: 'school'
                },
                {
                  id: 'events',
                  label: 'Sự kiện cá nhân',
                  count: personalEvents.length,
                  icon: 'celebration',
                  alert: personalEventConflictsCount > 0
                },
                {
                  id: 'unified',
                  label: 'Lịch tổng hợp',
                  icon: 'calendar_month',
                  alert: totalAllConflicts > 0
                }
              ] as const
            ).map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSection(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors whitespace-nowrap min-w-0 cursor-pointer ${
                    active
                      ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  {'count' in tab && tab.count > 0 && (
                    <span className="text-[11px] tabular-nums opacity-80 shrink-0">({tab.count})</span>
                  )}
                  {'alert' in tab && tab.alert && (
                    <span className="w-1.5 h-1.5 rounded-full bg-delete-red shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Shared View Mode Switcher: Danh sách | Theo tuần | Theo tháng (applies to all 3 sections) */}
          <div
            role="group"
            aria-label="Chế độ hiển thị lịch"
            className="soft-glass-pill inline-flex items-center p-1 rounded-[14px] gap-1 shrink-0"
          >
            <button
              type="button"
              onClick={() => {
                onHaptic();
                setViewMode('list');
              }}
              aria-pressed={viewMode === 'list'}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                view_agenda
              </span>
              <span>Danh sách</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onHaptic();
                setViewMode('week');
              }}
              aria-pressed={viewMode === 'week'}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                view_week
              </span>
              <span>Theo tuần</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onHaptic();
                setViewMode('month');
              }}
              aria-pressed={viewMode === 'month'}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'month'
                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                calendar_view_month
              </span>
              <span>Theo tháng</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onHaptic();
                setViewMode('year');
              }}
              aria-pressed={viewMode === 'year'}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'year'
                  ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                date_range
              </span>
              <span>Theo năm</span>
            </button>
          </div>
        </div>

        <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums px-0.5 sm:px-0">
          {onlineCount} Online · {examCount} kiểm tra · {workSchedules.length} ca làm
        </span>
      </div>

      {/* SECTION: SỰ KIỆN CÁ NHÂN OR LỊCH TỔNG HỢP */}
      {activeSection !== 'study' ? (
        <PersonalEventsView
          events={personalEvents}
          workSchedules={workSchedules}
          studyEntries={studyEntries}
          mode={activeSection}
          viewMode={viewMode}
          onSaveEvent={onSavePersonalEvent}
          onSavePastedEvents={onSavePastedPersonalEvents}
          onDeleteEvent={onDeletePersonalEvent}
          onBulkDeleteEvents={onBulkDeletePersonalEvents}
          onSaveSingleSchedule={onSaveSingleSchedule}
          onDeleteSchedule={onDeleteSchedule}
          onJumpToMonth={handleJumpToMonth}
          initialCalendarMonth={jumpMonthTarget}
          onCopyText={onCopyText}
          onHaptic={onHaptic}
        />
      ) : (
      /* Main Timetable Container */
      <section
        aria-labelledby="study-schedule-heading"
        className="soft-glass-card rounded-[20px] overflow-hidden flex flex-col"
      >
        {/* Header Toolbar */}
        <div className="px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AnimatedStudyIcon size={23} className="shrink-0" />
            <div className="min-w-0">
              <h1
                id="study-schedule-heading"
                className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface leading-tight truncate"
              >
                Lịch học &amp; Đào tạo
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
            {/* Smart Paste Button */}
            <button
              type="button"
              onClick={() => {
                setClipboardError('');
                setSelectedEmployeeFilter('ALL');
                setIsPasteModalOpen(true);
              }}
              className="group inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
            >
              <AnimatedPasteIcon size={16} onSolidBg={false} />
              <span className="sm:hidden">Dán</span>
              <span className="hidden sm:inline">Dán lịch học</span>
            </button>

            {/* Manual Add Button */}
            <button
              type="button"
              onClick={() => openAddModal()}
              aria-label="Thêm lịch học thủ công"
              title="Thêm lịch học thủ công"
              className="group inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer"
            >
              <AnimatedPlusIcon size={15} onSolidBg={false} />
            </button>

            {sortedEntries.length > 0 && (
              <button
                type="button"
                onClick={handleCopyAll}
                aria-label="Sao chép lịch học"
                title="Sao chép lịch học gửi Zalo"
                className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
              >
                <AnimatedCopyIcon size={16} copied={copiedSchedule} onSolidBg={false} />
              </button>
            )}
          </div>
        </div>

        {/* Multi-Select Bulk Action Bar */}
        {isSelectingStudy && (
          <MultiSelectBar
            selectedCount={selectedStudyIds.length}
            totalCount={filteredEntries.length}
            onToggleSelectAll={handleToggleSelectAllStudy}
            onDeleteSelected={() =>
              onBulkDeleteStudy(selectedStudyIds, () => setSelectedStudyIds([]))
            }
            onCancel={() => setSelectedStudyIds([])}
          />
        )}

        {/* Filter Bar */}
        <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/50 dark:bg-dark-background/40 flex flex-wrap items-center justify-between gap-2.5">
          {/* Weekday Filter */}
          <div
            className="w-full sm:w-auto max-w-full flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label="Lọc theo thứ trong tuần"
          >
            <button
              type="button"
              onClick={() => setDayFilter('all')}
              className={`px-2.5 py-1 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dayFilter === 'all'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Tất cả ({sortedEntries.length})
            </button>
            {STUDY_WEEKDAYS.map((wk) => {
              const count = sortedEntries.filter((e) => e.weekdayKey === wk).length;
              const isToday = wk === todayWeekday;
              const isSelected = dayFilter === wk;
              return (
                <button
                  key={wk}
                  type="button"
                  onClick={() => setDayFilter(wk)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : isToday
                      ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border border-[#C7DDFC] dark:border-[#2C4978]'
                      : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span>{wk}</span>
                  {count > 0 && <span className="opacity-75 text-[11px]">{count}</span>}
                </button>
              );
            })}
          </div>

          {/* Mode Filter */}
          <div className="w-full sm:w-auto max-w-full flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'online', label: 'Online' },
                { id: 'offline', label: 'Trực tiếp' },
                { id: 'exam', label: 'Kiểm tra / Thi' }
              ] as const
            ).map((opt) => {
              const active = modeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-[8px] text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#EBF3FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty State */}
        {sortedEntries.length === 0 ? (
          <div className="py-14 px-6 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-[14px] bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] flex items-center justify-center">
              <AnimatedStudyIcon size={28} />
            </div>
            <div className="max-w-md">
              <h2 className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Chưa có lịch học / đào tạo nào
              </h2>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                Copy trực tiếp lịch đào tạo từ Google Sheets, Excel hoặc Zalo rồi bấm <strong>Dán lịch học</strong>. Hệ thống tự tách khóa học, ngày, giờ, yêu cầu tham gia và cảnh báo nếu trùng ca làm việc.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => {
                  setClipboardError('');
                  setSelectedEmployeeFilter('ALL');
                  setIsPasteModalOpen(true);
                }}
                className="group inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold transition-all cursor-pointer"
              >
                <AnimatedPasteIcon size={17} onSolidBg={false} />
                <span>Dán lịch học ngay</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  add
                </span>
                <span>Thêm thủ công</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'list' ? (
          /* CHRONOLOGICAL LIST VIEW — Optimized for Corporate Training & Dated Classes */
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {filteredEntries.length > 0 ? (
              filteredEntries.map((item) => {
                const colorMeta = getColorMeta(item.color);
                const conflict = conflictMap.get(item.id);
                const eventConflicts = eventConflictMap.get(item.id) || [];
                const timeRange = formatStudyTimeRange(item);
                const isToday = isStudyEntryToday(item);
                const relDate = getRelativeDateLabel(item.dateStr);
                const parsedDate = item.dateStr ? parseFlexibleStudyDate(item.dateStr) : null;
                const linkInNote =
                  item.note && /^https?:\/\//i.test(item.note.trim()) ? item.note.trim() : null;

                return (
                  <SwipeableRow
                    key={item.id}
                    rowId={`study_list_${item.id}`}
                    isSwipedOpen={swipedStudyId === `study_list_${item.id}`}
                    onSwipeOpenChange={setSwipedStudyId}
                    onEdit={() => openAddModal(item.weekdayKey, item)}
                    onDelete={() => onDeleteStudy(item.id)}
                    menuTitle={item.subject}
                    menuDeleteLabel="Xóa buổi học"
                    onHaptic={onHaptic}
                    selectionMode={isSelectingStudy}
                    isSelected={selectedStudySet.has(item.id)}
                    onLongPress={() => setSelectedStudyIds([item.id])}
                    onToggleSelect={() => toggleSelectStudy(item.id)}
                    contentClassName={`px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors group ${
                      isToday
                        ? 'bg-[#F4F8FF] dark:bg-[#131D30]'
                        : 'bg-light-surface dark:bg-dark-surface hover:bg-light-background/50 dark:hover:bg-dark-background/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                      {/* Crisp Date & Time Column */}
                      <div className="flex items-center gap-3 sm:w-[230px] shrink-0">
                        <div
                          className={`w-[58px] h-[50px] rounded-[11px] border flex flex-col items-center justify-center shrink-0 ${
                            isToday
                              ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] border-[#C7DDFC] dark:border-[#2C4978] text-[#0B57D0] dark:text-[#8EC0FF]'
                              : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          <span className="text-[10.5px] font-semibold uppercase tracking-[0.03em] leading-none opacity-80 whitespace-nowrap">
                            {WEEKDAY_DISPLAY[item.weekdayKey] || item.weekdayKey}
                          </span>
                          <span className="font-mono text-[14px] font-bold tabular-nums leading-tight mt-1">
                            {parsedDate ? parsedDate.shortDate : item.weekdayKey}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dot}`}
                              aria-hidden="true"
                            />
                            <span className="font-mono text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                              {timeRange
                                ? `${STUDY_SESSION_SHORT[item.session]} ${timeRange}`
                                : STUDY_SESSION_LABELS[item.session]}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11.5px]">
                            {item.dateStr && (
                              <span className="font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {item.dateStr}
                              </span>
                            )}
                            {relDate && (
                              <span
                                className={`font-semibold ${
                                  relDate.tone === 'today'
                                    ? 'text-[#0B57D0] dark:text-[#8EC0FF]'
                                    : relDate.tone === 'upcoming'
                                    ? 'text-sync-green'
                                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                              >
                                {item.dateStr ? '· ' : ''}
                                {relDate.label}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Course / Subject Title & Quiet Metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-[14.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                            {item.subject}
                          </h3>
                          {item.mode === 'online' && (
                            <span className="text-[11.5px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF]">
                              · Online
                            </span>
                          )}
                          {item.mode === 'exam' && (
                            <span className="text-[11.5px] font-semibold text-delete-red">
                              · Kiểm tra / Thi
                            </span>
                          )}
                          {item.periods && (
                            <span className="text-[11.5px] font-semibold text-sync-green">
                              · {item.periods}
                            </span>
                          )}
                          {conflict && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-delete-red"
                              title={`Trùng ${conflict.shiftName}${
                                conflict.timeRange ? ` (${conflict.timeRange})` : ''
                              }`}
                            >
                              · Trùng {conflict.shiftName}
                              {conflict.timeRange ? ` (${conflict.timeRange})` : ''}
                            </span>
                          )}
                          {eventConflicts.map((ev) => (
                            <span
                              key={ev.id}
                              className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-delete-red"
                              title={`Trùng sự kiện cá nhân: ${ev.title}`}
                            >
                              · Trùng sự kiện: {ev.title}
                            </span>
                          ))}
                        </div>

                        <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1">
                          {item.room && item.room.toLowerCase() !== 'online' && (
                            <span>Địa điểm: {item.room}</span>
                          )}
                          {item.instructor && (
                            <span>
                              {item.room && item.room.toLowerCase() !== 'online' ? '· ' : ''}
                              {item.instructor}
                            </span>
                          )}
                          {linkInNote ? (
                            <a
                              href={linkInNote}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-light-primary dark:text-dark-primary font-medium hover:underline"
                            >
                              {(item.instructor || (item.room && item.room.toLowerCase() !== 'online'))
                                ? '· '
                                : ''}
                              Mở link phòng học
                            </a>
                          ) : item.note ? (
                            <span className="truncate max-w-lg">
                              {(item.instructor || (item.room && item.room.toLowerCase() !== 'online'))
                                ? '· '
                                : ''}
                              {item.note}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </SwipeableRow>
                );
              })
            ) : (
              <div className="py-10 px-6 text-center text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Không có buổi học nào khớp với bộ lọc hiện tại.
              </div>
            )}
          </div>
        ) : viewMode === 'year' ? (
          /* YEARLY CALENDAR VIEW — Study Schedule + Covered Shifts */
          <YearlyCalendarView
            mode="study"
            workSchedules={workSchedules}
            studyEntries={filteredEntries}
            events={personalEvents}
            onAddCoveredShift={onSaveSingleSchedule ? openAddCoveredShift : undefined}
            onEditShift={onSaveSingleSchedule ? openEditCoveredShift : undefined}
            onEditStudy={(item) => openAddModal(item.weekdayKey, item)}
            onSelectMonthForMonthlyView={handleJumpToMonth}
            onHaptic={onHaptic}
          />
        ) : viewMode === 'month' ? (
          /* MONTHLY CALENDAR VIEW — Study Schedule */
          <MonthlyCalendarGrid
            mode="study"
            workSchedules={workSchedules}
            studyEntries={filteredEntries}
            events={personalEvents}
            initialYear={jumpMonthTarget?.year}
            initialMonth={jumpMonthTarget?.month}
            onAddCoveredShift={onSaveSingleSchedule ? openAddCoveredShift : undefined}
            onEditShift={onSaveSingleSchedule ? openEditCoveredShift : undefined}
            onEditStudy={(item) => openAddModal(item.weekdayKey, item)}
            onHaptic={onHaptic}
          />
        ) : (
          /* WEEKLY GRID VIEW — Full Widescreen 7-Column Timetable */
          <div className="p-3.5 md:p-4">
            <WeekNavigatorBar
              weekLabel={studyWeekData.label}
              weekOffset={weekOffset}
              onPrevWeek={() => {
                onHaptic();
                setWeekOffset((w) => w - 1);
              }}
              onNextWeek={() => {
                onHaptic();
                setWeekOffset((w) => w + 1);
              }}
              onResetToday={() => {
                onHaptic();
                setWeekOffset(0);
              }}
              nextHint={nextStudyWeekHint}
              onJumpToWeek={(target) => {
                onHaptic();
                setWeekOffset(target);
              }}
            />

            <div
              className={`grid gap-3 ${
                visibleWeekDays.length === 1
                  ? 'grid-cols-1 max-w-2xl'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7'
              }`}
            >
              {visibleWeekDays.map((day) => {
                const wk = day.weekdayKey;
                const dayItems = day.studies;
                const isToday = day.isToday;
                const dayWorkShift = day.shifts[0];

                return (
                  <div
                    key={day.isoKey}
                    className={`rounded-[14px] border flex flex-col min-h-[210px] transition-colors ${
                      isToday
                        ? 'border-light-primary/60 dark:border-dark-primary/60 bg-[#F7FAFF] dark:bg-[#131D30]/60'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/35'
                    }`}
                  >
                    {/* Day Column Header */}
                    <div
                      className={`px-3 py-2.5 border-b flex items-center justify-between gap-1.5 ${
                        isToday
                          ? 'border-light-primary/25 dark:border-dark-primary/30'
                          : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[13px] font-bold ${
                              isToday
                                ? 'text-light-primary dark:text-dark-primary'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {WEEKDAY_DISPLAY[wk]}
                          </span>
                          <span className="font-mono text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {day.shortDate}
                          </span>
                          {isToday && (
                            <span className="text-[10.5px] font-semibold text-light-primary dark:text-dark-primary">
                              · Hôm nay
                            </span>
                          )}
                        </div>
                        {dayWorkShift && (
                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate mt-0.5">
                            Làm: {dayWorkShift.shiftName}
                            {dayWorkShift.timeRange ? ` (${dayWorkShift.timeRange})` : ''}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onHaptic();
                          openAddModal(wk, undefined, day.fullDate);
                        }}
                        aria-label={`Thêm lịch học vào ${WEEKDAY_DISPLAY[wk]} (${day.shortDate})`}
                        title={`Thêm lịch vào ${WEEKDAY_DISPLAY[wk]} (${day.shortDate})`}
                        className="w-6 h-6 rounded-[7px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-[#0B57D0] dark:hover:text-[#8EC0FF] hover:bg-[#E8F1FF] dark:hover:bg-[#1B2E4E] transition-colors shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          add
                        </span>
                      </button>
                    </div>

                    {/* Day Column Body */}
                    <div className="p-2.5 flex-1 flex flex-col gap-2">
                      {dayItems.length > 0 ? (
                        dayItems.map((item) => {
                          const colorMeta = getColorMeta(item.color);
                          const conflict = findConflictingWorkShift(item, day.shifts);
                          const eventConflicts = findPersonalEventsForStudyEntry(item, day.events);
                          const timeRange = formatStudyTimeRange(item);

                          return (
                            <SwipeableRow
                              key={item.id}
                              rowId={`study_wk_${item.id}`}
                              isSwipedOpen={swipedStudyId === `study_wk_${item.id}`}
                              onSwipeOpenChange={setSwipedStudyId}
                              onEdit={() => openAddModal(wk, item)}
                              onDelete={() => onDeleteStudy(item.id)}
                              menuTitle={item.subject}
                              menuDeleteLabel="Xóa buổi học"
                              onHaptic={onHaptic}
                              selectionMode={isSelectingStudy}
                              isSelected={selectedStudySet.has(item.id)}
                              onLongPress={() => setSelectedStudyIds([item.id])}
                              onToggleSelect={() => toggleSelectStudy(item.id)}
                              onContentClick={() => openAddModal(wk, item)}
                              containerClassName="group rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60 transition-colors"
                              contentClassName="bg-light-surface dark:bg-dark-surface p-2.5 flex flex-col gap-1.5 cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dot}`}
                                    aria-hidden="true"
                                  />
                                  <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                                    {timeRange
                                      ? `${STUDY_SESSION_SHORT[item.session]} ${timeRange}`
                                      : STUDY_SESSION_LABELS[item.session]}
                                  </span>
                                </div>
                              </div>

                              <h3 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug break-words">
                                {item.subject}
                              </h3>

                              <div className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                {item.dateStr && (
                                  <span className="font-mono tabular-nums">{item.dateStr}</span>
                                )}
                                {item.periods && (
                                  <>
                                    {item.dateStr && <span aria-hidden="true">·</span>}
                                    <span className="text-sync-green font-medium">
                                      {item.periods}
                                    </span>
                                  </>
                                )}
                              </div>

                              {item.instructor && (
                                <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                  {item.instructor}
                                </p>
                              )}

                              {(item.mode !== 'offline' || conflict || eventConflicts.length > 0) && (
                                <div className="pt-1 mt-0.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
                                  {item.mode === 'exam' && (
                                    <span className="text-delete-red">Kiểm tra / Thi</span>
                                  )}
                                  {item.mode === 'online' && (
                                    <span className="text-[#0B57D0] dark:text-[#8EC0FF]">Online</span>
                                  )}
                                  {conflict && (
                                    <span
                                      className="text-delete-red inline-flex items-center gap-0.5"
                                      title={`Trùng ${conflict.shiftName}${
                                        conflict.timeRange ? ` (${conflict.timeRange})` : ''
                                      }`}
                                    >
                                      <span
                                        className="material-symbols-outlined text-[13px]"
                                        aria-hidden="true"
                                      >
                                        error
                                      </span>
                                      <span>Trùng {conflict.shiftName}</span>
                                    </span>
                                  )}
                                  {eventConflicts.map((ev) => (
                                    <span
                                      key={ev.id}
                                      className="text-delete-red inline-flex items-center gap-0.5 truncate max-w-full"
                                      title={`Trùng sự kiện: ${ev.title}`}
                                    >
                                      <span
                                        className="material-symbols-outlined text-[13px] shrink-0"
                                        aria-hidden="true"
                                      >
                                        celebration
                                      </span>
                                      <span className="truncate">Trùng: {ev.title}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </SwipeableRow>
                          );
                        })
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center py-6 text-center">
                          <span className="text-[11.5px] text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/70">
                            Trống
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
      )}

      {/* MODAL 1: ADD / EDIT STUDY ENTRY */}
      <BottomSheetModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        ariaLabelledBy="study-modal-title"
        panelClassName="sm:max-w-xl md:max-w-[680px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4"
      >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <AnimatedStudyIcon size={22} />
                <h2
                  id="study-modal-title"
                  className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  {editingId ? 'Chỉnh sửa buổi học' : 'Thêm lịch học / đào tạo'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Đóng"
                className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="flex flex-col gap-3.5">
              {/* Course / Subject Name */}
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Tên khóa học / Nội dung đào tạo <span className="text-delete-red">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="VD: Đào tạo nghiệp vụ AIO (Online)..."
                  className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </div>

              {/* Date Picker + Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Ngày học (tự chọn Thứ)
                  </label>
                  <input
                    type="date"
                    value={dateStrToIsoInput(dateStr)}
                    onChange={(e) => handleDatePickerChange(e.target.value)}
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-1.5 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Hình thức
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['online', 'offline', 'exam'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMode(m);
                          if (m === 'online' && !room) setRoom('Online');
                        }}
                        className={`h-[34px] rounded-[8px] text-[11.5px] font-semibold transition-colors cursor-pointer ${
                          mode === m
                            ? m === 'exam'
                              ? 'bg-delete-red text-white'
                              : 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border border-[#C7DDFC] dark:border-[#2C4978]'
                            : 'bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {m === 'exam' ? 'Kiểm tra' : STUDY_MODE_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Weekday quick selector */}
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Thứ trong tuần
                </label>
                <div className="grid grid-cols-7 gap-1">
                  {STUDY_WEEKDAYS.map((wk) => (
                    <button
                      key={wk}
                      type="button"
                      onClick={() => setWeekdayKey(wk)}
                      className={`h-8 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                        weekdayKey === wk
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {wk}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Time Presets */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chọn nhanh giờ học
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyTimePreset(preset.id)}
                      className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-medium border transition-colors cursor-pointer ${
                        startTime === preset.startTime
                          ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978] font-semibold'
                          : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Start / End Time & Attendance Requirement */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Giờ bắt đầu
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      if (e.target.value) setSession(inferSessionFromTime(e.target.value, periods));
                    }}
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-2.5 py-2 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Giờ kết thúc
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-2.5 py-2 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Yêu cầu
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={periods}
                    onChange={(e) => setPeriods(e.target.value)}
                    placeholder="100% tham gia"
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-2.5 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Room / Location & Store / Staff Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Kênh học / Địa điểm
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="VD: Online, Google Meet, VP HCM..."
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Mã CH / Nhân viên / Giảng viên
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    placeholder="VD: S749 · NGUYỄN VĂN ĐẠI"
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Color & Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Link phòng học / Ghi chú
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: https://meet.google.com/..."
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Màu đánh dấu
                  </label>
                  <div className="flex items-center gap-2 py-1">
                    {STUDY_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setColor(c.id)}
                        aria-label={c.label}
                        title={c.label}
                        className={`w-6 h-6 rounded-full ${c.dot} flex items-center justify-center transition-transform cursor-pointer ${
                          color === c.id
                            ? 'ring-2 ring-offset-2 ring-light-primary dark:ring-dark-primary ring-offset-light-surface dark:ring-offset-dark-surface scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:opacity-90 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={!subject.trim()}
                  className="px-4 py-2 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold disabled:opacity-45 cursor-pointer"
                >
                  {editingId ? 'Lưu thay đổi' : 'Lưu lịch học'}
                </button>
              </div>
            </form>
      </BottomSheetModal>

      {/* MODAL 2: SMART PASTE TRAINING / STUDY SCHEDULE */}
      <BottomSheetModal
        isOpen={isPasteModalOpen}
        onClose={() => setIsPasteModalOpen(false)}
        ariaLabelledBy="paste-study-modal-title"
        panelClassName="sm:max-w-2xl md:max-w-[760px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4"
      >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <AnimatedPasteIcon size={20} onSolidBg={false} />
                <h2
                  id="paste-study-modal-title"
                  className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Dán lịch học / đào tạo nhanh
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                aria-label="Đóng"
                className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Dán trực tiếp từ Google Sheets, Excel hoặc tin nhắn Zalo — tự tách khóa học, ngày, giờ và lọc theo tên nhân viên.
              </p>
              <button
                type="button"
                onClick={handleReadClipboard}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  content_paste_go
                </span>
                <span>Lấy từ bộ nhớ tạm</span>
              </button>
            </div>

            {clipboardError && (
              <p className="text-[12px] text-delete-red bg-delete-red/10 rounded-[10px] px-3 py-2">
                {clipboardError}
              </p>
            )}

            <textarea
              rows={7}
              value={pasteRawText}
              onChange={(e) => {
                setPasteRawText(e.target.value);
                setSelectedEmployeeFilter('ALL');
              }}
              placeholder={`Ví dụ dán trực tiếp:\nS16991\nNGUYỄN VĂN ĐẠI\nS749\nĐào tạo nghiệp vụ AIO (Online)\n2026/12/16\n100% tham gia\nSáng 9h - Online`}
              className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] p-3 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />

            {/* Multi-Employee Filter Chips if pasted from a full store sheet */}
            {pasteParseResult.employeeNames.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Lọc theo nhân viên ({pasteParseResult.employeeNames.length} người):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedEmployeeFilter('ALL')}
                    className={`px-2.5 py-1 rounded-[8px] text-[12px] font-semibold cursor-pointer ${
                      selectedEmployeeFilter === 'ALL'
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Tất cả ({pasteParseResult.entries.length})
                  </button>
                  {pasteParseResult.employeeNames.map((name) => {
                    const cnt = pasteParseResult.entries.filter((i) => i.employeeName === name).length;
                    const active = selectedEmployeeFilter === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setSelectedEmployeeFilter(name)}
                        className={`px-2.5 py-1 rounded-[8px] text-[12px] font-semibold cursor-pointer ${
                          active
                            ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border border-[#C7DDFC] dark:border-[#2C4978]'
                            : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {name} ({cnt})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeParsedItems.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Nhận diện được {activeParsedItems.length} buổi học:
                  </span>
                  {studyEntries.length > 0 && (
                    <div className="inline-flex items-center gap-1 text-[12px]">
                      <button
                        type="button"
                        onClick={() => setPasteSaveMode('append')}
                        className={`px-2 py-0.5 rounded-[6px] font-medium cursor-pointer ${
                          pasteSaveMode === 'append'
                            ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        Thêm vào lịch cũ
                      </button>
                      <button
                        type="button"
                        onClick={() => setPasteSaveMode('replace')}
                        className={`px-2 py-0.5 rounded-[6px] font-medium cursor-pointer ${
                          pasteSaveMode === 'replace'
                            ? 'bg-delete-red/12 text-delete-red'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        Thay toàn bộ
                      </button>
                    </div>
                  )}
                </div>

                <div className="max-h-52 overflow-y-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {activeParsedItems.map((item, idx) => (
                    <div key={idx} className="px-3 py-2.5 flex flex-col gap-0.5 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {item.subject}
                        </span>
                        <span className="font-mono text-[11.5px] font-semibold text-light-primary dark:text-dark-primary shrink-0">
                          {WEEKDAY_DISPLAY[item.weekdayKey]}
                          {item.dateStr ? `, ${item.dateStr}` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-mono">
                          {formatStudyTimeRange(item)
                            ? `${STUDY_SESSION_SHORT[item.session]} ${formatStudyTimeRange(item)}`
                            : STUDY_SESSION_LABELS[item.session]}
                        </span>
                        {item.mode === 'online' && (
                          <span className="text-[#0B57D0] dark:text-[#8EC0FF] font-semibold">
                            · Online
                          </span>
                        )}
                        {item.periods && (
                          <span className="text-sync-green font-medium">· {item.periods}</span>
                        )}
                        {item.instructor && <span>· {item.instructor}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={activeParsedItems.length === 0}
                onClick={handleConfirmPaste}
                className="px-4 py-2 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold disabled:opacity-45 cursor-pointer"
              >
                Lưu {activeParsedItems.length > 0 ? `${activeParsedItems.length} buổi học` : 'lịch học'}
              </button>
            </div>
      </BottomSheetModal>

      {onSaveSingleSchedule && (
        <CoveredShiftModal
          isOpen={isCoveredModalOpen}
          onClose={() => setIsCoveredModalOpen(false)}
          existingSchedules={workSchedules}
          editingShift={editingCoveredShift}
          initialIsoDate={coveredInitialIso}
          defaultCoveredOn={editingCoveredShift ? Boolean(editingCoveredShift.isCoveredByOther) : true}
          onSave={onSaveSingleSchedule}
          onDelete={onDeleteSchedule}
          onHaptic={onHaptic}
        />
      )}
    </div>
  );
};
