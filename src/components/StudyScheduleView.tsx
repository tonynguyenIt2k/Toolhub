import React, { useMemo, useState } from 'react';
import {
  ScheduleEntry,
  StudyColor,
  StudyEntry,
  StudyMode,
  StudySession
} from '../types';
import { WEEKDAY_DISPLAY, getWeekdayKeyFromDate, normalizeDateStr } from '../utils/scheduleParser';
import {
  PERIOD_PRESETS,
  ParsedStudyItem,
  STUDY_COLORS,
  STUDY_MODE_LABELS,
  STUDY_SESSION_LABELS,
  STUDY_WEEKDAYS,
  computeStudySortOrder,
  findConflictingWorkShift,
  formatStudyScheduleForCopy,
  formatStudyTimeRange,
  inferSessionFromTime,
  isStudyEntryToday,
  parsePastedStudySchedule,
  sortStudyEntries
} from '../utils/studyParser';
import {
  AnimatedCopyIcon,
  AnimatedPasteIcon,
  AnimatedPlusIcon,
  AnimatedStudyIcon
} from './AnimatedIcons';

interface StudyScheduleViewProps {
  studyEntries: StudyEntry[];
  workSchedules: ScheduleEntry[];
  onSaveSingleStudy: (
    entry: Omit<StudyEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedStudy: (
    entries: ParsedStudyItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onDeleteStudy: (id: string) => Promise<void> | void;
  onRequestClearStudy: () => void;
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
  onSaveSingleStudy,
  onSavePastedStudy,
  onDeleteStudy,
  onRequestClearStudy,
  onCopyText,
  onHaptic
}) => {
  const now = new Date();
  const todayWeekday = getWeekdayKeyFromDate(now);
  const todayLabel = getTodayLabelVi(now);

  // View & Filter state
  const [viewMode, setViewMode] = useState<'week' | 'list'>('week');
  const [dayFilter, setDayFilter] = useState<'all' | string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | StudyMode>('all');
  const [copiedSchedule, setCopiedSchedule] = useState(false);

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [weekdayKey, setWeekdayKey] = useState<string>(todayWeekday);
  const [session, setSession] = useState<StudySession>('morning');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('09:30');
  const [periods, setPeriods] = useState('Tiết 1 - 3');
  const [room, setRoom] = useState('');
  const [instructor, setInstructor] = useState('');
  const [mode, setMode] = useState<StudyMode>('offline');
  const [dateStr, setDateStr] = useState('');
  const [note, setNote] = useState('');
  const [color, setColor] = useState<StudyColor>('cobalt');

  // Smart Paste Modal state
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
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

  const todayEntries = useMemo(
    () => sortedEntries.filter((e) => isStudyEntryToday(e)),
    [sortedEntries]
  );

  const uniqueSubjectsCount = useMemo(() => {
    const set = new Set(sortedEntries.map((e) => e.subject.trim().toLowerCase()));
    return set.size;
  }, [sortedEntries]);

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

  const entriesByDay = useMemo(() => {
    const map: Record<string, StudyEntry[]> = {};
    STUDY_WEEKDAYS.forEach((wk) => {
      map[wk] = [];
    });
    filteredEntries.forEach((entry) => {
      const wk = entry.weekdayKey in map ? entry.weekdayKey : 'T2';
      map[wk].push(entry);
    });
    return map;
  }, [filteredEntries]);

  const visibleDays = useMemo(() => {
    if (dayFilter !== 'all') return [dayFilter];
    return [...STUDY_WEEKDAYS];
  }, [dayFilter]);

  const parsedPasteItems = useMemo(() => parsePastedStudySchedule(pasteRawText), [pasteRawText]);

  // Modal helpers
  const openAddModal = (defaultDay?: string, existing?: StudyEntry) => {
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
      setStartTime('07:00');
      setEndTime('09:30');
      setPeriods('Tiết 1 - 3');
      setRoom('');
      setInstructor('');
      setMode('offline');
      setDateStr('');
      setNote('');
      setColor('cobalt');
    }
    setIsModalOpen(true);
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = PERIOD_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onHaptic();
    setPeriods(preset.periods);
    setStartTime(preset.startTime);
    setEndTime(preset.endTime);
    setSession(preset.session);
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = subject.trim().slice(0, 120);
    if (!cleanSubject) return;

    const cleanDate = dateStr.trim() ? normalizeDateStr(dateStr) || dateStr.trim().slice(0, 20) : '';
    const resolvedSession = startTime ? inferSessionFromTime(startTime, periods) : session;

    onHaptic();
    await onSaveSingleStudy({
      id: editingId || undefined,
      subject: cleanSubject,
      weekdayKey,
      session: resolvedSession,
      startTime: startTime.trim().slice(0, 10),
      endTime: endTime.trim().slice(0, 10),
      periods: periods.trim().slice(0, 30),
      room: room.trim().slice(0, 80),
      instructor: instructor.trim().slice(0, 80),
      mode,
      dateStr: cleanDate.slice(0, 20),
      note: note.trim().slice(0, 240),
      color,
      sortOrder: computeStudySortOrder(weekdayKey, resolvedSession, startTime)
    });
    setIsModalOpen(false);
  };

  const handleReadClipboard = async () => {
    setClipboardError('');
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setPasteRawText(text);
        onHaptic();
      } else {
        setClipboardError('Bộ nhớ tạm đang trống. Hãy sao chép thời khóa biểu trước.');
      }
    } catch {
      setClipboardError('Trình duyệt chặn đọc bộ nhớ tạm tự động. Hãy bấm vào ô dưới và dán (Ctrl+V).');
    }
  };

  const handleConfirmPaste = async () => {
    if (parsedPasteItems.length === 0) return;
    onHaptic();
    await onSavePastedStudy(
      parsedPasteItems,
      studyEntries.length > 0 ? pasteSaveMode : 'replace'
    );
    setIsPasteModalOpen(false);
    setPasteRawText('');
    setClipboardError('');
  };

  const handleCopyAll = () => {
    onHaptic();
    onCopyText(formatStudyScheduleForCopy(sortedEntries), 'Đã sao chép thời khóa biểu');
    setCopiedSchedule(true);
    window.setTimeout(() => setCopiedSchedule(false), 1400);
  };

  return (
    <div className="w-full flex flex-col gap-5">
      {/* Top 4-Card Summary Strip */}
      <section
        aria-label="Tóm tắt lịch học"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 md:gap-3"
      >
        {/* KPI 1: Hôm nay */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Lịch học hôm nay · {todayLabel}
            </span>
            <AnimatedStudyIcon size={24} className="shrink-0" />
          </div>
          {todayEntries.length > 0 ? (
            <div className="min-w-0">
              <p className="text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {todayEntries.length} buổi học
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">
                {todayEntries[0].subject}
                {formatStudyTimeRange(todayEntries[0])
                  ? ` · ${formatStudyTimeRange(todayEntries[0])}`
                  : ''}
              </p>
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Không có lịch học
              </span>
              <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Hôm nay trống
              </span>
            </div>
          )}
        </div>

        {/* KPI 2: Tổng tuần */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tổng thời khóa biểu
            </span>
            <span
              className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              calendar_view_week
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {sortedEntries.length} buổi
            </span>
            <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {uniqueSubjectsCount} môn học
            </span>
          </div>
        </div>

        {/* KPI 3: Hình thức học & Lịch thi */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Online &amp; Lịch thi
            </span>
            <span
              className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              laptop_mac
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[17px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {examCount > 0 ? `${examCount} lịch thi` : `${onlineCount} online`}
            </span>
            <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {examCount > 0
                ? `${onlineCount} online`
                : `${Math.max(0, sortedEntries.length - onlineCount)} trực tiếp`}
            </span>
          </div>
        </div>

        {/* KPI 4: Đối chiếu trùng ca làm việc */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Đối chiếu lịch làm việc
            </span>
            <span
              className={`material-symbols-outlined text-[20px] ${
                conflictMap.size > 0
                  ? 'text-delete-red'
                  : 'text-sync-green'
              }`}
              aria-hidden="true"
            >
              {conflictMap.size > 0 ? 'warning' : 'verified'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-[17px] font-bold tracking-[-0.2px] tabular-nums ${
                conflictMap.size > 0
                  ? 'text-delete-red'
                  : 'text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {conflictMap.size > 0 ? `${conflictMap.size} buổi trùng ca` : 'Không trùng ca'}
            </span>
            <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {workSchedules.length > 0
                ? `Đã so ${workSchedules.length} ca`
                : 'Chưa có lịch làm'}
            </span>
          </div>
        </div>
      </section>

      {/* Main Timetable Container */}
      <section
        aria-labelledby="study-schedule-heading"
        className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[16px] overflow-hidden flex flex-col"
      >
        {/* Header Toolbar */}
        <div className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AnimatedStudyIcon size={24} className="shrink-0" />
            <div className="min-w-0">
              <h1
                id="study-schedule-heading"
                className="text-[15px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface leading-tight"
              >
                Lịch học &amp; Thời khóa biểu
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="inline-flex items-center p-0.5 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'week'
                    ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  view_week
                </span>
                <span>Lưới tuần</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  view_agenda
                </span>
                <span>Danh sách</span>
              </button>
            </div>

            {/* Smart Paste Button */}
            <button
              type="button"
              onClick={() => {
                setClipboardError('');
                setIsPasteModalOpen(true);
              }}
              className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
            >
              <AnimatedPasteIcon size={16} onSolidBg={false} />
              <span>Dán TKB</span>
            </button>

            {/* Manual Add Class Button */}
            <button
              type="button"
              onClick={() => openAddModal()}
              className="group inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
            >
              <AnimatedPlusIcon size={13} />
              <span>Thêm môn</span>
            </button>

            {sortedEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleCopyAll}
                  aria-label="Sao chép thời khóa biểu"
                  title="Sao chép thời khóa biểu gửi Zalo"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[9px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
                >
                  <AnimatedCopyIcon size={16} copied={copiedSchedule} onSolidBg={false} />
                </button>
                <button
                  type="button"
                  onClick={onRequestClearStudy}
                  aria-label="Xóa toàn bộ lịch học"
                  title="Xóa toàn bộ lịch học"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[9px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    delete_sweep
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Bar: Weekday Selector & Delivery Mode */}
        <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/50 dark:bg-dark-background/40 flex flex-wrap items-center justify-between gap-2.5">
          {/* Day Filter */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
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
              Cả tuần ({sortedEntries.length})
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
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'offline', label: 'Trực tiếp' },
                { id: 'online', label: 'Online' },
                { id: 'exam', label: 'Lịch thi' }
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
                Chưa có thời khóa biểu
              </h2>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                Thêm từng môn học hoặc dán nhanh thời khóa biểu từ cổng sinh viên, Excel hay Zalo. ToolHub sẽ tự động đối chiếu nếu có buổi học trùng với ca làm việc của bạn.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => openAddModal()}
                className="group inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold transition-all cursor-pointer"
              >
                <AnimatedPlusIcon size={14} />
                <span>Thêm môn học đầu tiên</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setClipboardError('');
                  setIsPasteModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  content_paste
                </span>
                <span>Dán thời khóa biểu</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'week' ? (
          /* WEEKLY GRID VIEW — Full Widescreen 7-Column Timetable */
          <div className="p-3.5 md:p-4">
            <div
              className={`grid gap-3 ${
                visibleDays.length === 1
                  ? 'grid-cols-1 max-w-2xl'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7'
              }`}
            >
              {visibleDays.map((wk) => {
                const dayItems = entriesByDay[wk] || [];
                const isToday = wk === todayWeekday;
                const dayWorkShift = workSchedules.find((s) => s.weekdayKey === wk);

                return (
                  <div
                    key={wk}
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
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[13px] font-bold ${
                              isToday
                                ? 'text-light-primary dark:text-dark-primary'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {WEEKDAY_DISPLAY[wk]}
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
                        onClick={() => openAddModal(wk)}
                        aria-label={`Thêm môn học vào ${WEEKDAY_DISPLAY[wk]}`}
                        title={`Thêm môn vào ${WEEKDAY_DISPLAY[wk]}`}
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
                          const conflict = conflictMap.get(item.id);
                          const timeRange = formatStudyTimeRange(item);

                          return (
                            <div
                              key={item.id}
                              onClick={() => openAddModal(wk, item)}
                              className="group relative rounded-[11px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60 p-2.5 flex flex-col gap-1.5 transition-colors cursor-pointer"
                            >
                              {/* Top line: Color dot + Time/Period + Delete button */}
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dot}`}
                                    aria-hidden="true"
                                  />
                                  <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                                    {timeRange || item.periods || STUDY_SESSION_LABELS[item.session]}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onHaptic();
                                    onDeleteStudy(item.id);
                                  }}
                                  aria-label={`Xóa môn ${item.subject}`}
                                  className="w-6 h-6 rounded-[6px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    delete
                                  </span>
                                </button>
                              </div>

                              {/* Subject Title */}
                              <h3 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug break-words">
                                {item.subject}
                              </h3>

                              {/* Unboxed quiet metadata */}
                              <div className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                {item.periods && timeRange && (
                                  <span>{item.periods}</span>
                                )}
                                {item.room && (
                                  <>
                                    {item.periods && timeRange && <span aria-hidden="true">·</span>}
                                    <span className="font-medium text-light-on-surface/85 dark:text-dark-on-surface/85">
                                      {item.room}
                                    </span>
                                  </>
                                )}
                                {item.dateStr && (
                                  <>
                                    {(item.room || (item.periods && timeRange)) && (
                                      <span aria-hidden="true">·</span>
                                    )}
                                    <span className="font-mono tabular-nums">{item.dateStr}</span>
                                  </>
                                )}
                              </div>

                              {item.instructor && (
                                <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                  GV: {item.instructor}
                                </p>
                              )}

                              {/* Mode / Conflict Status Footer */}
                              {(item.mode !== 'offline' || conflict) && (
                                <div className="pt-1 mt-0.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
                                  {item.mode === 'exam' && (
                                    <span className="text-delete-red">Lịch thi</span>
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
                                </div>
                              )}
                            </div>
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
        ) : (
          /* LIST VIEW — High-Density Chronological Rows */
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {filteredEntries.length > 0 ? (
              filteredEntries.map((item) => {
                const colorMeta = getColorMeta(item.color);
                const conflict = conflictMap.get(item.id);
                const timeRange = formatStudyTimeRange(item);
                const isToday = isStudyEntryToday(item);
                const linkInNote =
                  item.note && /^https?:\/\//i.test(item.note.trim()) ? item.note.trim() : null;

                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors group ${
                      isToday
                        ? 'bg-[#F7FAFF] dark:bg-[#131D30]/50'
                        : 'hover:bg-light-background/50 dark:hover:bg-dark-background/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                      {/* Weekday + Time */}
                      <div className="flex items-center gap-2 sm:w-[210px] shrink-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${colorMeta.dot}`}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-[13px] font-semibold w-[74px] shrink-0 ${
                            isToday
                              ? 'text-light-primary dark:text-dark-primary'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {WEEKDAY_DISPLAY[item.weekdayKey] || item.weekdayKey}
                        </span>
                        <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {timeRange || item.periods || STUDY_SESSION_LABELS[item.session]}
                        </span>
                      </div>

                      {/* Subject & Metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {item.subject}
                          </span>
                          {item.mode === 'exam' && (
                            <span className="text-[11px] font-semibold text-delete-red">
                              · Lịch thi
                            </span>
                          )}
                          {item.mode === 'online' && (
                            <span className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF]">
                              · Online
                            </span>
                          )}
                          {conflict && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-delete-red">
                              · Trùng {conflict.shiftName}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          {item.periods && timeRange && <span>{item.periods}</span>}
                          {item.room && (
                            <span>
                              {item.periods && timeRange ? '· ' : ''}Phòng: {item.room}
                            </span>
                          )}
                          {item.instructor && <span>· GV: {item.instructor}</span>}
                          {item.dateStr && <span className="font-mono">· Ngày {item.dateStr}</span>}
                          {linkInNote ? (
                            <a
                              href={linkInNote}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-light-primary dark:text-dark-primary hover:underline"
                            >
                              · Mở phòng học
                            </a>
                          ) : item.note ? (
                            <span className="truncate max-w-md">· {item.note}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-1 shrink-0 sm:opacity-75 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => openAddModal(item.weekdayKey, item)}
                        aria-label={`Sửa môn ${item.subject}`}
                        className="w-8 h-8 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onHaptic();
                          onDeleteStudy(item.id);
                        }}
                        aria-label={`Xóa môn ${item.subject}`}
                        className="w-8 h-8 rounded-[8px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-10 px-6 text-center text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Không có buổi học nào khớp với bộ lọc hiện tại.
              </div>
            )}
          </div>
        )}
      </section>

      {/* MODAL 1: ADD / EDIT STUDY ENTRY */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 animate-fade-in"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-modal-title"
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[18px] p-5 shadow-xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <AnimatedStudyIcon size={22} />
                <h2
                  id="study-modal-title"
                  className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  {editingId ? 'Chỉnh sửa buổi học' : 'Thêm môn học mới'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Đóng"
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="flex flex-col gap-3.5">
              {/* Subject Name */}
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Tên môn học <span className="text-delete-red">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="VD: Lập trình Web, Tiếng Anh chuyên ngành..."
                  className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </div>

              {/* Weekday & Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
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

                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Hình thức
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['offline', 'online', 'exam'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`h-8 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                          mode === m
                            ? m === 'exam'
                              ? 'bg-delete-red text-white'
                              : 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border border-[#C7DDFC] dark:border-[#2C4978]'
                            : 'bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {STUDY_MODE_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Period Presets */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chọn nhanh ca / tiết học
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PERIOD_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset.id)}
                      className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-medium border transition-colors cursor-pointer ${
                        startTime === preset.startTime && endTime === preset.endTime
                          ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] border-[#C7DDFC] dark:border-[#2C4978] font-semibold'
                          : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {preset.label} ({preset.startTime})
                    </button>
                  ))}
                </div>
              </div>

              {/* Time & Periods */}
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
                    Tiết học
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={periods}
                    onChange={(e) => setPeriods(e.target.value)}
                    placeholder="VD: Tiết 1 - 3"
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-2.5 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Room & Instructor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Phòng học / Nền tảng
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder={mode === 'online' ? 'VD: Google Meet, Zoom' : 'VD: A2-304, Lab 2'}
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Giảng viên
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    placeholder="VD: Thầy Nguyễn Văn A"
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Date & Color */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Ngày cụ thể (tùy chọn)
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    placeholder="VD: 20/12 (nếu thi / học bù)"
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Màu đánh dấu môn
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

              {/* Note / Link */}
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Ghi chú / Link học online
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: https://meet.google.com/... hoặc mang laptop thực hành"
                  className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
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
                  {editingId ? 'Lưu thay đổi' : 'Lưu môn học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: SMART PASTE STUDY TIMETABLE */}
      {isPasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 animate-fade-in"
          onClick={() => setIsPasteModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="paste-study-modal-title"
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[18px] p-5 shadow-xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <AnimatedPasteIcon size={20} onSolidBg={false} />
                <h2
                  id="paste-study-modal-title"
                  className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Dán thời khóa biểu nhanh
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                aria-label="Đóng"
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Hỗ trợ dán từ Excel, cổng sinh viên hoặc Zalo (VD: <span className="font-mono">T2: Lập trình Web 07:30-10:00 P.A201</span>).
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
              rows={5}
              value={pasteRawText}
              onChange={(e) => setPasteRawText(e.target.value)}
              placeholder={`Ví dụ:\nT2: Lập trình Web | 07:30 - 10:00 | P.A201 | GV Minh\nT4: Tiếng Anh chuyên ngành | Tiết 7-9 | Online Meet\nT6: Thi Cơ sở dữ liệu (20/12) | 13:30 - 15:00 | P.B105`}
              className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] p-3 text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />

            {parsedPasteItems.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Nhận diện được {parsedPasteItems.length} buổi học:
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

                <div className="max-h-48 overflow-y-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {parsedPasteItems.map((item, idx) => (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2 text-[12.5px]">
                      <div className="min-w-0">
                        <span className="font-semibold text-light-primary dark:text-dark-primary mr-2">
                          {WEEKDAY_DISPLAY[item.weekdayKey] || item.weekdayKey}
                        </span>
                        <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {item.subject}
                        </span>
                      </div>
                      <span className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        {[
                          formatStudyTimeRange(item) || item.periods,
                          item.room
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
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
                disabled={parsedPasteItems.length === 0}
                onClick={handleConfirmPaste}
                className="px-4 py-2 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold disabled:opacity-45 cursor-pointer"
              >
                Lưu {parsedPasteItems.length > 0 ? `${parsedPasteItems.length} buổi học` : 'thời khóa biểu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
