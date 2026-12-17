import React, { useEffect, useMemo, useState } from 'react';
import {
  PersonalEvent,
  PersonalEventCategory,
  ScheduleEntry,
  StudyEntry
} from '../types';
import { WEEKDAY_DISPLAY, formatCoveredShiftLabel } from '../utils/scheduleParser';
import { STUDY_SESSION_SHORT, formatStudyTimeRange } from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  EventConflictResult,
  PERSONAL_EVENT_CATEGORIES,
  ParsedPersonalEventItem,
  buildUnifiedAgenda,
  findEventConflicts,
  formatEventTimeDisplay,
  formatPersonalEventsForCopy,
  getEffectiveEventDate,
  getEventCountdownBadge,
  sortPersonalEvents
} from '../utils/eventHelpers';
import {
  AnimatedCalendarIcon,
  AnimatedCopyIcon,
  AnimatedPasteIcon,
  AnimatedPlusIcon
} from './AnimatedIcons';
import { PersonalEventModal } from './PersonalEventModal';
import { PastePersonalEventsModal } from './PastePersonalEventsModal';
import { CoveredShiftModal } from './CoveredShiftModal';
import { SwipeableRow } from './SwipeableRow';
import { MultiSelectBar } from './MultiSelectBar';
import { MonthlyCalendarGrid, CalendarViewMode } from './MonthlyCalendarGrid';
import { YearlyCalendarView } from './YearlyCalendarView';
import { WeekNavigatorBar } from './WeekNavigatorBar';
import { buildWeekData, findNextUpcomingWeekHint } from '../utils/weekHelpers';

interface PersonalEventsViewProps {
  events: PersonalEvent[];
  workSchedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  mode: 'events' | 'unified';
  viewMode?: CalendarViewMode;
  onSaveEvent: (
    event: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onSavePastedEvents: (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => Promise<void> | void;
  onDeleteEvent: (id: string) => Promise<void> | void;
  onBulkDeleteEvents: (ids: string[], onDone?: () => void) => void;
  onSaveSingleSchedule?: (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeleteSchedule?: (id: string) => void;
  onJumpToMonth?: (year: number, monthIndex: number) => void;
  initialCalendarMonth?: { year: number; month: number } | null;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}


export const PersonalEventsView: React.FC<PersonalEventsViewProps> = ({
  events,
  workSchedules,
  studyEntries,
  mode,
  viewMode = 'list',
  onSaveEvent,
  onSavePastedEvents,
  onDeleteEvent,
  onBulkDeleteEvents,
  onSaveSingleSchedule,
  onDeleteSchedule,
  onJumpToMonth,
  initialCalendarMonth,
  onCopyText,
  onHaptic
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'conflicts' | PersonalEventCategory>('all');
  const [copiedEvents, setCopiedEvents] = useState(false);
  const [collapseToNearestThree, setCollapseToNearestThree] = useState(true);
  const [swipedEventId, setSwipedEventId] = useState<string | null>(null);
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<PersonalEvent | null>(null);
  const [presetCategory, setPresetCategory] = useState<PersonalEventCategory>('wedding');
  const [presetDateStr, setPresetDateStr] = useState<string>('');

  // Covered Shift Modal state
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

  const sortedEvents = useMemo(() => sortPersonalEvents(events), [events]);

  const conflictMap = useMemo(() => {
    const map = new Map<string, EventConflictResult>();
    for (const ev of sortedEvents) {
      const res = findEventConflicts(ev, workSchedules, studyEntries);
      if (res.total > 0) map.set(ev.id, res);
    }
    return map;
  }, [sortedEvents, workSchedules, studyEntries]);

  const filteredEvents = useMemo(() => {
    return sortedEvents.filter((ev) => {
      if (categoryFilter === 'all') return true;
      if (categoryFilter === 'conflicts') return conflictMap.has(ev.id);
      return ev.category === categoryFilter;
    });
  }, [sortedEvents, categoryFilter, conflictMap]);

  const displayedEvents = useMemo(() => {
    if (collapseToNearestThree && filteredEvents.length > 3) {
      return filteredEvents.slice(0, 3);
    }
    return filteredEvents;
  }, [filteredEvents, collapseToNearestThree]);

  const unifiedAgenda = useMemo(
    () => buildUnifiedAgenda(events, studyEntries, workSchedules),
    [events, studyEntries, workSchedules]
  );

  const [weekOffset, setWeekOffset] = useState(0);
  const now = useMemo(() => new Date(), []);

  const eventsWeekData = useMemo(
    () => buildWeekData(weekOffset, workSchedules, studyEntries, filteredEvents, now),
    [weekOffset, workSchedules, studyEntries, filteredEvents, now]
  );

  const unifiedWeekData = useMemo(
    () => buildWeekData(weekOffset, workSchedules, studyEntries, sortedEvents, now),
    [weekOffset, workSchedules, studyEntries, sortedEvents, now]
  );

  const nextWeekHint = useMemo(
    () =>
      findNextUpcomingWeekHint(
        mode,
        weekOffset,
        studyEntries,
        mode === 'events' ? filteredEvents : sortedEvents,
        now
      ),
    [mode, weekOffset, studyEntries, filteredEvents, sortedEvents, now]
  );

  // Prune deleted event IDs from selection
  useEffect(() => {
    setSelectedEventIds((prev) => {
      if (prev.length === 0) return prev;
      const existing = new Set(events.map((e) => e.id));
      const next = prev.filter((id) => existing.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [events]);

  const isSelectingEvents = selectedEventIds.length > 0;
  const selectedEventSet = useMemo(() => new Set(selectedEventIds), [selectedEventIds]);

  const toggleSelectEvent = (id: string) => {
    setSelectedEventIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllEvents = () => {
    onHaptic();
    const visibleIds = displayedEvents.map((e) => e.id);
    if (visibleIds.every((id) => selectedEventSet.has(id))) {
      setSelectedEventIds([]);
    } else {
      setSelectedEventIds(visibleIds);
    }
  };

  const openAddModal = (cat: PersonalEventCategory = 'wedding', targetDateStr = '') => {
    setEditingEvent(null);
    setPresetCategory(cat);
    setPresetDateStr(targetDateStr);
    setIsModalOpen(true);
  };

  const openEditModal = (ev: PersonalEvent) => {
    setEditingEvent(ev);
    setPresetCategory(ev.category);
    setPresetDateStr('');
    setIsModalOpen(true);
  };

  const handleCopyAll = () => {
    onHaptic();
    onCopyText(
      formatPersonalEventsForCopy(sortedEvents, workSchedules, studyEntries),
      'Đã sao chép danh sách sự kiện cá nhân'
    );
    setCopiedEvents(true);
    window.setTimeout(() => setCopiedEvents(false), 1400);
  };

  return (
    <section
      aria-labelledby="personal-events-heading"
      className="soft-glass-card rounded-[20px] overflow-hidden flex flex-col"
    >
      {/* Header Toolbar */}
      <div className="px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AnimatedCalendarIcon size={23} className="shrink-0" />
          <div className="min-w-0">
            <h2
              id="personal-events-heading"
              className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface leading-tight truncate"
            >
              {mode === 'events' ? 'Sự kiện cá nhân' : 'Lịch tổng hợp'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
          {onSaveSingleSchedule && (
            <button
              type="button"
              onClick={() => {
                onHaptic();
                openAddCoveredShift();
              }}
              className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-[9px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/35 text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                swap_horiz
              </span>
              <span className="sm:hidden">Làm hộ</span>
              <span className="hidden sm:inline">+ Ca làm hộ</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsPasteModalOpen(true)}
            className="group inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[9px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[11.5px] sm:text-[12px] font-semibold active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
          >
            <AnimatedPasteIcon size={16} onSolidBg={false} />
            <span className="sm:hidden">Dán</span>
            <span className="hidden sm:inline">Dán sự kiện</span>
          </button>

          <button
            type="button"
            onClick={() => openAddModal('wedding')}
            aria-label="Thêm sự kiện cá nhân"
            title="Thêm sự kiện cá nhân"
            className="group inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer"
          >
            <AnimatedPlusIcon size={15} onSolidBg={false} />
          </button>

          {sortedEvents.length > 0 && (
            <button
              type="button"
              onClick={handleCopyAll}
              aria-label="Sao chép sự kiện cá nhân"
              title="Sao chép danh sách sự kiện"
              className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
            >
              <AnimatedCopyIcon size={16} copied={copiedEvents} onSolidBg={false} />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Select Bulk Action Bar */}
      {mode === 'events' && isSelectingEvents && (
        <MultiSelectBar
          selectedCount={selectedEventIds.length}
          totalCount={displayedEvents.length}
          onToggleSelectAll={handleToggleSelectAllEvents}
          onDeleteSelected={() =>
            onBulkDeleteEvents(selectedEventIds, () => setSelectedEventIds([]))
          }
          onCancel={() => setSelectedEventIds([])}
        />
      )}

      {/* Filter Bar (Events View) */}
      {mode === 'events' && (
        <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-background/50 dark:bg-dark-background/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Tất cả ({sortedEvents.length})
          </button>

          {conflictMap.size > 0 && (
            <button
              type="button"
              onClick={() => setCategoryFilter('conflicts')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'conflicts'
                  ? 'bg-delete-red text-white'
                  : 'bg-delete-red/10 text-delete-red border border-delete-red/25 hover:bg-delete-red/15'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                warning
              </span>
              <span>Bị trùng ({conflictMap.size})</span>
            </button>
          )}

          {PERSONAL_EVENT_CATEGORIES.map((cat) => {
            const count = sortedEvents.filter((e) => e.category === cat.id).length;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#EBF3FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] font-semibold'
                    : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cat.dot}`} aria-hidden="true" />
                <span>{cat.shortLabel}</span>
                {count > 0 && <span className="opacity-70 tabular-nums">{count}</span>}
              </button>
            );
          })}

          {filteredEvents.length > 3 && (
            <button
              type="button"
              onClick={() => {
                onHaptic();
                setCollapseToNearestThree((prev) => !prev);
              }}
              className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                collapseToNearestThree
                  ? 'bg-[#EBF3FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF]'
                  : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {collapseToNearestThree ? 'expand_more' : 'expand_less'}
              </span>
              <span>
                {collapseToNearestThree
                  ? `3 gần nhất (${filteredEvents.length})`
                  : 'Thu gọn 3 gần nhất'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* CONTENT: EVENTS LIST */}
      {mode === 'events' ? (
        sortedEvents.length === 0 ? (
          <div className="py-14 px-6 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-[14px] bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] flex items-center justify-center">
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                celebration
              </span>
            </div>
            <div className="max-w-md">
              <h3 className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Chưa có sự kiện cá nhân nào
              </h3>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                Lưu lịch cưới hỏi, sinh nhật, họp mặt gia đình hoặc nghỉ phép để tự động cảnh báo ngay nếu bị trùng với lịch làm việc hay lịch học.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(true)}
                className="group inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold transition-all cursor-pointer"
              >
                <AnimatedPasteIcon size={17} onSolidBg={false} />
                <span>Dán sự kiện ngay</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('wedding')}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  favorite
                </span>
                <span>Thêm cưới hỏi</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('birthday')}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  cake
                </span>
                <span>Thêm sinh nhật</span>
              </button>
            </div>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="py-10 px-6 text-center text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Không có sự kiện nào trong mục lọc này.
          </div>
        ) : viewMode === 'year' ? (
          /* EVENTS YEARLY CALENDAR VIEW */
          <YearlyCalendarView
            mode="events"
            workSchedules={workSchedules}
            studyEntries={studyEntries}
            events={filteredEvents}
            onAddCoveredShift={onSaveSingleSchedule ? openAddCoveredShift : undefined}
            onEditShift={onSaveSingleSchedule ? openEditCoveredShift : undefined}
            onEditEvent={openEditModal}
            onSelectMonthForMonthlyView={onJumpToMonth}
            onHaptic={onHaptic}
          />
        ) : viewMode === 'month' ? (
          /* EVENTS MONTHLY CALENDAR VIEW */
          <MonthlyCalendarGrid
            mode="events"
            workSchedules={workSchedules}
            studyEntries={studyEntries}
            events={filteredEvents}
            initialYear={initialCalendarMonth?.year}
            initialMonth={initialCalendarMonth?.month}
            onAddCoveredShift={onSaveSingleSchedule ? openAddCoveredShift : undefined}
            onEditShift={onSaveSingleSchedule ? openEditCoveredShift : undefined}
            onEditEvent={openEditModal}
            onHaptic={onHaptic}
          />
        ) : viewMode === 'week' ? (
          /* EVENTS WEEKLY GRID VIEW */
          <div className="p-3.5 md:p-4">
            <WeekNavigatorBar
              weekLabel={eventsWeekData.label}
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
              nextHint={nextWeekHint}
              onJumpToWeek={(target) => {
                onHaptic();
                setWeekOffset(target);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              {eventsWeekData.days.map((day) => {
                const dayEvents = day.events;
                const isToday = day.isToday;
                const dayHasEventConflict = dayEvents.some(
                  (ev) => findEventConflicts(ev, day.shifts, day.studies).total > 0
                );

                return (
                  <div
                    key={day.isoKey}
                    className={`rounded-[14px] border flex flex-col min-h-[190px] transition-colors ${
                      dayHasEventConflict
                        ? 'border-delete-red/45 bg-delete-red/[0.025] dark:bg-delete-red/[0.05]'
                        : isToday
                        ? 'border-light-primary/60 dark:border-dark-primary/60 bg-[#F7FAFF] dark:bg-[#131D30]/60'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/35'
                    }`}
                  >
                    <div
                      className={`px-3 py-2.5 border-b flex items-center justify-between gap-1.5 ${
                        dayHasEventConflict
                          ? 'border-delete-red/25'
                          : isToday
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
                            {WEEKDAY_DISPLAY[day.weekdayKey]}
                          </span>
                          <span className="font-mono text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {day.shortDate}
                          </span>
                        </div>
                        {isToday && (
                          <span className="block text-[10.5px] font-semibold text-light-primary dark:text-dark-primary mt-0.5">
                            Hôm nay
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {dayEvents.length > 0 && (
                          <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {dayEvents.length}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onHaptic();
                            openAddModal('wedding', day.fullDate);
                          }}
                          aria-label={`Thêm sự kiện vào ${WEEKDAY_DISPLAY[day.weekdayKey]} (${day.shortDate})`}
                          title={`Thêm sự kiện vào ${WEEKDAY_DISPLAY[day.weekdayKey]} (${day.shortDate})`}
                          className="w-6 h-6 rounded-[7px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-[#0B57D0] dark:hover:text-[#8EC0FF] hover:bg-[#E8F1FF] dark:hover:bg-[#1B2E4E] transition-colors shrink-0 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            add
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 flex-1 flex flex-col gap-2">
                      {dayEvents.length > 0 ? (
                        dayEvents.map((ev) => {
                          const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
                          const badge = getEventCountdownBadge(ev);
                          const evConflicts = findEventConflicts(ev, day.shifts, day.studies);
                          const hasConflicts = evConflicts.total > 0;
                          return (
                            <SwipeableRow
                              key={ev.id}
                              rowId={`event_wk_${ev.id}`}
                              isSwipedOpen={swipedEventId === `event_wk_${ev.id}`}
                              onSwipeOpenChange={setSwipedEventId}
                              onEdit={() => openEditModal(ev)}
                              onDelete={() => onDeleteEvent(ev.id)}
                              menuTitle={ev.title}
                              menuDeleteLabel="Xóa sự kiện"
                              onHaptic={onHaptic}
                              selectionMode={isSelectingEvents}
                              isSelected={selectedEventSet.has(ev.id)}
                              onLongPress={() => setSelectedEventIds([ev.id])}
                              onToggleSelect={() => toggleSelectEvent(ev.id)}
                              onContentClick={() => openEditModal(ev)}
                              containerClassName={`group rounded-[11px] border transition-colors ${
                                hasConflicts
                                  ? 'border-delete-red/45'
                                  : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60'
                              }`}
                              contentClassName={`p-2.5 flex flex-col gap-1.5 cursor-pointer ${
                                hasConflicts
                                  ? 'bg-[#FFF5F5] dark:bg-[#241519]'
                                  : 'bg-light-surface dark:bg-dark-surface'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                                  <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                                    {formatEventTimeDisplay(ev)}
                                  </span>
                                </div>
                              </div>

                              <h3 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug break-words">
                                {ev.title}
                              </h3>

                              <div className="text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                <span className={`font-semibold ${cat.text}`}>{cat.shortLabel}</span>
                                {badge && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        badge.tone === 'today'
                                          ? 'font-semibold text-[#0B57D0] dark:text-[#8EC0FF]'
                                          : badge.tone === 'soon'
                                          ? 'font-semibold text-amber-600 dark:text-amber-400'
                                          : ''
                                      }
                                    >
                                      {badge.label}
                                    </span>
                                  </>
                                )}
                              </div>

                              {hasConflicts && (
                                <div className="pt-1 mt-0.5 border-t border-delete-red/20 text-[11px] font-semibold text-delete-red flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px] shrink-0" aria-hidden="true">
                                    warning
                                  </span>
                                  <span className="truncate">
                                    {evConflicts.workShifts.length > 0
                                      ? `Trùng ${evConflicts.workShifts[0].shiftName}`
                                      : 'Trùng lịch học'}
                                  </span>
                                </div>
                              )}
                            </SwipeableRow>
                          );
                        })
                      ) : (
                        <div className="flex-1 flex items-center justify-center text-[11.5px] text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60">
                          Trống
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {displayedEvents.map((ev) => {
              const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
              const eff = getEffectiveEventDate(ev);
              const badge = getEventCountdownBadge(ev);
              const conflicts = conflictMap.get(ev.id);
              const isToday = badge?.tone === 'today';
              const isPast = badge?.tone === 'past';

              return (
                <SwipeableRow
                  key={ev.id}
                  rowId={`event_${ev.id}`}
                  isSwipedOpen={swipedEventId === `event_${ev.id}`}
                  onSwipeOpenChange={setSwipedEventId}
                  onEdit={() => openEditModal(ev)}
                  onDelete={() => onDeleteEvent(ev.id)}
                  menuTitle={ev.title}
                  menuDeleteLabel="Xóa sự kiện"
                  onHaptic={onHaptic}
                  selectionMode={isSelectingEvents}
                  isSelected={selectedEventSet.has(ev.id)}
                  onLongPress={() => setSelectedEventIds([ev.id])}
                  onToggleSelect={() => toggleSelectEvent(ev.id)}
                  contentClassName={`px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors group ${
                    conflicts
                      ? 'bg-[#FFF5F5] dark:bg-[#241519]'
                      : isToday
                      ? 'bg-[#F4F8FF] dark:bg-[#131D30]'
                      : 'bg-light-surface dark:bg-dark-surface hover:bg-light-background/50 dark:hover:bg-dark-background/40'
                  }`}
                >
                  <div className={`min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 ${isPast ? 'opacity-65' : ''}`}>
                    <div className="flex items-center gap-3 sm:w-[230px] shrink-0">
                      <div
                        className={`w-[58px] h-[50px] rounded-[11px] border flex flex-col items-center justify-center shrink-0 ${
                          conflicts
                            ? 'bg-delete-red/10 border-delete-red/30 text-delete-red'
                            : isToday
                            ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] border-[#C7DDFC] dark:border-[#2C4978] text-[#0B57D0] dark:text-[#8EC0FF]'
                            : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.03em] leading-none opacity-80 whitespace-nowrap">
                          {eff
                            ? WEEKDAY_DISPLAY[eff.weekdayKey]
                            : WEEKDAY_DISPLAY[ev.weekdayKey] || ev.weekdayKey}
                        </span>
                        <span className="font-mono text-[14px] font-bold tabular-nums leading-tight mt-1">
                          {eff ? eff.shortDate : ev.dateStr.slice(0, 5)}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                          <span className="font-mono text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {formatEventTimeDisplay(ev)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11.5px]">
                          <span className="font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {eff ? eff.dateStr : ev.dateStr}
                          </span>
                          {badge && (
                            <span
                              className={`font-semibold ${
                                badge.tone === 'today'
                                  ? 'text-[#0B57D0] dark:text-[#8EC0FF]'
                                  : badge.tone === 'soon'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : badge.tone === 'upcoming'
                                  ? 'text-sync-green'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              · {badge.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[14.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                          {ev.title}
                        </h3>
                        <span className={`text-[11.5px] font-semibold ${cat.text}`}>
                          · {cat.shortLabel}
                        </span>
                        {ev.repeatYearly && (
                          <span className="text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            · Hàng năm
                          </span>
                        )}
                      </div>

                      {(ev.location || ev.note) && (
                        <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1">
                          {ev.location && <span>Địa điểm: {ev.location}</span>}
                          {ev.note && (
                            <span className="truncate max-w-lg">
                              {ev.location ? '· ' : ''}
                              {ev.note}
                            </span>
                          )}
                        </div>
                      )}

                      {conflicts && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-delete-red">
                          {conflicts.workShifts.map((sh) => (
                            <span key={sh.id} className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                warning
                              </span>
                              <span>
                                Trùng lịch làm: {sh.shiftName}
                                {sh.timeRange ? ` (${sh.timeRange})` : ''}
                              </span>
                            </span>
                          ))}
                          {conflicts.studyClasses.map((st) => (
                            <span key={st.id} className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                school
                              </span>
                              <span>
                                Trùng lịch học: {st.subject}
                                {formatStudyTimeRange(st)
                                  ? ` (${STUDY_SESSION_SHORT[st.session]} ${formatStudyTimeRange(st)})`
                                  : ''}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </SwipeableRow>
              );
            })}

            {filteredEvents.length > 3 && (
              <div className="px-4 py-2.5 bg-light-background/40 dark:bg-dark-background/30 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onHaptic();
                    setCollapseToNearestThree((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF] hover:underline cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    {collapseToNearestThree ? 'expand_more' : 'expand_less'}
                  </span>
                  <span>
                    {collapseToNearestThree
                      ? `Xem thêm ${filteredEvents.length - 3} sự kiện nữa`
                      : 'Thu gọn còn 3 sự kiện gần nhất'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )
      ) : viewMode === 'year' ? (
        /* 3-IN-1 UNIFIED YEARLY CALENDAR VIEW */
        <YearlyCalendarView
          mode="unified"
          workSchedules={workSchedules}
          studyEntries={studyEntries}
          events={sortedEvents}
          onAddCoveredShift={onSaveSingleSchedule ? openAddCoveredShift : undefined}
          onEditShift={onSaveSingleSchedule ? openEditCoveredShift : undefined}
          onEditEvent={openEditModal}
          onSelectMonthForMonthlyView={onJumpToMonth}
          onHaptic={onHaptic}
        />
      ) : viewMode === 'month' ? (
        /* 3-IN-1 UNIFIED MONTHLY CALENDAR VIEW */
        <MonthlyCalendarGrid
          mode="unified"
          workSchedules={workSchedules}
          studyEntries={studyEntries}
          events={sortedEvents}
          initialYear={initialCalendarMonth?.year}
          initialMonth={initialCalendarMonth?.month}
          onAddCoveredShift={onSaveSingleSchedule ? openAddCoveredShift : undefined}
          onEditShift={onSaveSingleSchedule ? openEditCoveredShift : undefined}
          onEditEvent={openEditModal}
          onHaptic={onHaptic}
        />
      ) : viewMode === 'week' ? (
        /* 3-IN-1 UNIFIED WEEKLY GRID VIEW */
        <div className="p-3.5 md:p-4">
          <WeekNavigatorBar
            weekLabel={unifiedWeekData.label}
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
            nextHint={nextWeekHint}
            onJumpToWeek={(target) => {
              onHaptic();
              setWeekOffset(target);
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {unifiedWeekData.days.map((day) => {
              const isToday = day.isToday;
              const totalItems =
                day.shifts.length + day.studies.length + day.events.length;
              return (
                <div
                  key={day.isoKey}
                  className={`rounded-[14px] border flex flex-col min-h-[210px] transition-colors ${
                    day.hasConflict
                      ? 'border-delete-red/45 bg-delete-red/[0.025] dark:bg-delete-red/[0.05]'
                      : isToday
                      ? 'border-light-primary/60 dark:border-dark-primary/60 bg-[#F7FAFF] dark:bg-[#131D30]/60'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background/45 dark:bg-dark-background/35'
                  }`}
                >
                  <div
                    className={`px-3 py-2.5 border-b flex items-center justify-between gap-1.5 ${
                      day.hasConflict
                        ? 'border-delete-red/25'
                        : isToday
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
                          {WEEKDAY_DISPLAY[day.weekdayKey]}
                        </span>
                        <span className="font-mono text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {day.shortDate}
                        </span>
                      </div>
                      {isToday && (
                        <span className="block text-[10.5px] font-semibold text-light-primary dark:text-dark-primary mt-0.5">
                          Hôm nay
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {day.hasConflict && (
                        <span
                          className="material-symbols-outlined text-[15px] text-delete-red shrink-0"
                          title="Có lịch bị trùng"
                          aria-label="Có lịch bị trùng"
                        >
                          warning
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onHaptic();
                          openAddModal('wedding', day.fullDate);
                        }}
                        aria-label={`Thêm sự kiện vào ${WEEKDAY_DISPLAY[day.weekdayKey]} (${day.shortDate})`}
                        title={`Thêm sự kiện vào ${WEEKDAY_DISPLAY[day.weekdayKey]} (${day.shortDate})`}
                        className="w-6 h-6 rounded-[7px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-[#0B57D0] dark:hover:text-[#8EC0FF] hover:bg-[#E8F1FF] dark:hover:bg-[#1B2E4E] transition-colors shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          add
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="p-2.5 flex-1 flex flex-col gap-2">
                    {totalItems === 0 ? (
                      <div className="flex-1 flex items-center justify-center text-[11.5px] text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60">
                        Trống
                      </div>
                    ) : (
                      <>
                        {day.shifts.map((sh) => {
                          const isCovered = Boolean(sh.isCoveredByOther);
                          const coveredLabel = formatCoveredShiftLabel(sh);
                          return (
                            <button
                              key={`wk-sh-${sh.id}`}
                              type="button"
                              onClick={() => {
                                if (!onSaveSingleSchedule) return;
                                onHaptic();
                                openEditCoveredShift(sh);
                              }}
                              className={`text-left rounded-[10px] border p-2 flex flex-col gap-0.5 transition-colors ${
                                isCovered
                                  ? 'border-amber-500/40 bg-amber-500/[0.08] dark:bg-amber-400/[0.09] hover:border-amber-500/65'
                                  : 'border-emerald-500/25 bg-light-surface dark:bg-dark-surface hover:border-light-primary/60'
                              } ${onSaveSingleSchedule ? 'cursor-pointer' : ''}`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isCovered
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-600 dark:bg-emerald-400'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span
                                  className={`text-[10.5px] font-semibold truncate ${
                                    isCovered
                                      ? 'text-amber-800 dark:text-amber-200'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {isCovered ? coveredLabel : 'Lịch làm'}
                                </span>
                              </div>
                              <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                                {sh.shiftName}
                              </p>
                              <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {sh.timeRange || (sh.shiftType === 'off' ? 'Nghỉ OFF' : 'Theo ca')}
                              </p>
                            </button>
                          );
                        })}

                        {day.studies.map((st) => (
                          <div
                            key={`wk-st-${st.id}`}
                            className="rounded-[10px] border border-[#0B57D0]/25 dark:border-[#7AB3FF]/25 bg-light-surface dark:bg-dark-surface p-2 flex flex-col gap-0.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full shrink-0 bg-[#0B57D0] dark:bg-[#7AB3FF]" aria-hidden="true" />
                              <span className="text-[10.5px] font-semibold text-[#0B57D0] dark:text-[#8EC0FF]">
                                Lịch học
                              </span>
                            </div>
                            <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug break-words">
                              {st.subject}
                            </p>
                            <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {formatStudyTimeRange(st)
                                ? `${STUDY_SESSION_SHORT[st.session]} ${formatStudyTimeRange(st)}`
                                : STUDY_SESSION_SHORT[st.session]}
                              {st.mode === 'online' ? ' · Online' : st.room ? ` · ${st.room}` : ''}
                            </p>
                          </div>
                        ))}

                        {day.events.map((ev) => {
                          const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
                          const hasEvConflict =
                            findEventConflicts(ev, day.shifts, day.studies).total > 0;
                          return (
                            <button
                              key={`wk-ev-${ev.id}`}
                              type="button"
                              onClick={() => openEditModal(ev)}
                              className={`text-left rounded-[10px] border p-2 flex flex-col gap-0.5 transition-colors cursor-pointer ${
                                hasEvConflict
                                  ? 'border-delete-red/45 bg-[#FFF5F5] dark:bg-[#241519]'
                                  : 'border-rose-500/25 bg-light-surface dark:bg-dark-surface hover:border-light-primary/60'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                                <span className={`text-[10.5px] font-semibold truncate ${cat.text}`}>
                                  {cat.shortLabel}
                                </span>
                              </div>
                              <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug break-words">
                                {ev.title}
                              </p>
                              <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {formatEventTimeDisplay(ev)}
                              </p>
                            </button>
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* 3-IN-1 UNIFIED AGENDA TIMELINE */
        <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {unifiedAgenda.length === 0 ? (
            <div className="py-12 px-6 text-center text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Chưa có lịch theo ngày cụ thể nào từ Lịch làm việc, Lịch học hoặc Sự kiện cá nhân.
            </div>
          ) : (
            unifiedAgenda.map((day) => {
              const isToday = day.diffDays === 0;
              const isPast = day.diffDays < 0;
              return (
                <div
                  key={day.dateKey}
                  className={`px-4 py-3.5 flex flex-col lg:flex-row lg:items-start gap-3.5 ${
                    day.hasConflict
                      ? 'bg-delete-red/[0.035] dark:bg-delete-red/[0.07]'
                      : isToday
                      ? 'bg-[#F7FAFF] dark:bg-[#131D30]/55'
                      : ''
                  } ${isPast ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center gap-3 lg:w-[210px] shrink-0">
                    <div
                      className={`w-[58px] h-[50px] rounded-[11px] border flex flex-col items-center justify-center shrink-0 ${
                        day.hasConflict
                          ? 'bg-delete-red/10 border-delete-red/30 text-delete-red'
                          : isToday
                          ? 'bg-[#E8F1FF] dark:bg-[#1B2E4E] border-[#C7DDFC] dark:border-[#2C4978] text-[#0B57D0] dark:text-[#8EC0FF]'
                          : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      <span className="text-[10.5px] font-semibold uppercase leading-none opacity-80 whitespace-nowrap">
                        {WEEKDAY_DISPLAY[day.weekdayKey] || day.weekdayKey}
                      </span>
                      <span className="font-mono text-[14px] font-bold tabular-nums leading-tight mt-1">
                        {day.shortDate}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {day.dateStr}
                      </p>
                      <p
                        className={`text-[11.5px] font-semibold mt-0.5 ${
                          day.hasConflict
                            ? 'text-delete-red'
                            : isToday
                            ? 'text-[#0B57D0] dark:text-[#8EC0FF]'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {day.hasConflict
                          ? 'Có lịch bị trùng'
                          : isToday
                          ? 'Hôm nay'
                          : day.diffDays === 1
                          ? 'Ngày mai'
                          : day.diffDays > 1
                          ? `Còn ${day.diffDays} ngày`
                          : 'Đã qua'}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    {day.shifts.map((sh) => {
                      const isCovered = Boolean(sh.isCoveredByOther);
                      const coveredLabel = formatCoveredShiftLabel(sh);
                      return (
                        <div
                          key={`sh-${sh.id}`}
                          onClick={() => {
                            if (!onSaveSingleSchedule) return;
                            onHaptic();
                            openEditCoveredShift(sh);
                          }}
                          className={`flex flex-wrap items-center justify-between gap-2 text-[13px] py-0.5 rounded-[7px] transition-colors ${
                            onSaveSingleSchedule
                              ? 'cursor-pointer hover:bg-light-surface-variant/60 dark:hover:bg-dark-surface-variant/60 px-1.5 -mx-1.5'
                              : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isCovered
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600 dark:bg-emerald-400'
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={`text-[11.5px] font-semibold shrink-0 ${
                                isCovered
                                  ? 'text-amber-800 dark:text-amber-300'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {isCovered ? coveredLabel : 'Lịch làm'}
                            </span>
                            <span className="font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                              {sh.shiftName}
                            </span>
                          </div>
                          <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                            {sh.timeRange || (sh.shiftType === 'off' ? 'Nghỉ OFF' : 'Theo ca')}
                          </span>
                        </div>
                      );
                    })}

                    {day.studies.map((st) => (
                      <div
                        key={`st-${st.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 text-[13px] py-0.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full shrink-0 bg-[#0B57D0] dark:bg-[#7AB3FF]" aria-hidden="true" />
                          <span className="text-[11.5px] font-semibold shrink-0 text-[#0B57D0] dark:text-[#8EC0FF]">
                            Lịch học
                          </span>
                          <span className="font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                            {st.subject}
                          </span>
                        </div>
                        <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                          {formatStudyTimeRange(st)
                            ? `${STUDY_SESSION_SHORT[st.session]} ${formatStudyTimeRange(st)}`
                            : STUDY_SESSION_SHORT[st.session]}
                          {st.mode === 'online' ? ' · Online' : st.room ? ` · ${st.room}` : ''}
                        </span>
                      </div>
                    ))}

                    {day.events.map((ev) => {
                      const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
                      return (
                        <div
                          key={`ev-${ev.id}`}
                          onClick={() => openEditModal(ev)}
                          className="flex flex-wrap items-center justify-between gap-2 text-[13px] py-0.5 cursor-pointer hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dot}`} aria-hidden="true" />
                            <span className={`text-[11.5px] font-semibold shrink-0 ${cat.text}`}>
                              {cat.shortLabel}
                            </span>
                            <span className="font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                              {ev.title}
                            </span>
                          </div>
                          <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                            {formatEventTimeDisplay(ev)}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <PersonalEventModal
        isOpen={isModalOpen}
        editingEvent={editingEvent}
        presetCategory={presetCategory}
        presetDateStr={presetDateStr}
        workSchedules={workSchedules}
        studyEntries={studyEntries}
        onClose={() => setIsModalOpen(false)}
        onSave={onSaveEvent}
        onHaptic={onHaptic}
      />

      <PastePersonalEventsModal
        isOpen={isPasteModalOpen}
        existingCount={events.length}
        workSchedules={workSchedules}
        studyEntries={studyEntries}
        onClose={() => setIsPasteModalOpen(false)}
        onSavePasted={onSavePastedEvents}
        onHaptic={onHaptic}
      />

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
    </section>
  );
};
