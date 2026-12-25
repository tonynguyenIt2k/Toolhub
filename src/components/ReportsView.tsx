import React, { useState } from 'react';
import {
  HOURLY_SLOTS,
  HourlySlot,
  HourlySlotsMap,
  HourlyReportData,
  ShiftReportData,
  ReportReminderConfig,
  TodayReportScope,
  aggregateShiftFromHourlySlots,
  formatHourlyReport,
  formatShiftReport,
  getSuggestedSlotFromList,
  getTodayDateKey,
  getTodayShortDate,
  hasHourlySlotActivity
} from '../utils/reportHelpers';
import { StepperControl } from './StepperControl';
import {
  AnimatedClockIcon,
  AnimatedReportIcon,
  AnimatedCalendarIcon,
  AnimatedFilesIcon,
  AnimatedBellIcon,
  AnimatedCopyIcon
} from './AnimatedIcons';
import { WarrantyOrder, WarrantyStatus } from '../types';
import { WarrantyTrackerView } from './WarrantyTrackerView';
import { getWarrantyUrgency } from '../utils/warrantyHelpers';

export type ReportSubTab = 'hourly' | 'shift' | 'warranty';

interface ReportsViewProps {
  hourlyData: HourlyReportData;
  hourlySlots: HourlySlotsMap;
  onChangeHourly: (next: HourlyReportData) => void;
  shiftData: ShiftReportData;
  onChangeShift: (next: ShiftReportData) => void;
  onSyncShiftFromHourly: () => void;
  reminderConfig: ReportReminderConfig;
  onChangeReminderConfig: (next: ReportReminderConfig) => void;
  completedSlotsToday: number[];
  completedShiftsToday: string[];
  todayReportScope: TodayReportScope;
  onCopyHourly: (slot?: HourlySlot) => void;
  onCopyShift: () => void;
  onResetHourly: () => void;
  onResetShift: () => void;
  onResetAllToday?: () => void;
  onTestReminder: (kind: 'hourly' | 'shift') => void;
  onRequestBrowserNotify: () => void;
  initialSubTab?: ReportSubTab;
  warrantyOrders?: WarrantyOrder[];
  onSaveWarrantyOrder?: (
    data: Omit<WarrantyOrder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => void;
  onImportWarrantyOrders?: (
    items: Array<{
      soCode: string;
      receivedAt: string;
      dueAt: string;
      status: WarrantyStatus;
      deviceName?: string;
      customerInfo?: string;
      note?: string;
    }>,
    mode: 'merge' | 'replace'
  ) => void;
  onChangeWarrantyStatus?: (id: string, status: WarrantyStatus) => void;
  onToggleWarrantyContacted?: (id: string, contacted: boolean) => void;
  onDeleteWarrantyOrder?: (id: string) => void;
  onClearReturnedWarranties?: () => void;
  onCopyText?: (text: string, toastMsg: string) => void;
  onHaptic?: () => void;
}

interface CounterRowProps {
  label: string;
  hint?: string;
  value: number;
  onChange: (val: number) => void;
  onHaptic?: () => void;
}

const CounterRow: React.FC<CounterRowProps> = ({ label, hint, value, onChange, onHaptic }) => {
  return (
    <div className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-light-background/50 dark:hover:bg-dark-background/40 transition-colors">
      <div className="min-w-0 flex-1">
        <p
          className={`text-[13.5px] leading-snug transition-colors ${
            value > 0
              ? 'font-semibold text-light-on-surface dark:text-dark-on-surface'
              : 'font-medium text-light-on-surface/90 dark:text-dark-on-surface/90'
          }`}
        >
          {label}
        </p>
        {hint && (
          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {hint}
          </p>
        )}
      </div>

      <StepperControl
        label={label}
        value={value}
        onChange={onChange}
        onHaptic={onHaptic}
      />
    </div>
  );
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  hourlyData,
  hourlySlots,
  onChangeHourly,
  shiftData,
  onChangeShift,
  onSyncShiftFromHourly,
  reminderConfig,
  onChangeReminderConfig,
  completedSlotsToday,
  completedShiftsToday,
  todayReportScope,
  onCopyHourly,
  onCopyShift,
  onResetHourly,
  onResetShift,
  onResetAllToday,
  onTestReminder,
  onRequestBrowserNotify,
  initialSubTab = 'hourly',
  warrantyOrders = [],
  onSaveWarrantyOrder,
  onImportWarrantyOrders,
  onChangeWarrantyStatus,
  onToggleWarrantyContacted,
  onDeleteWarrantyOrder,
  onClearReturnedWarranties,
  onCopyText,
  onHaptic
}) => {
  const [subTab, setSubTab] = useState<ReportSubTab>(initialSubTab);
  const [copiedHourlyBtn, setCopiedHourlyBtn] = useState(false);
  const [copiedShiftBtn, setCopiedShiftBtn] = useState(false);
  const [showAllScheduleSlots, setShowAllScheduleSlots] = useState(false);

  // Sync subTab if parent explicitly switches it via reminder "Sửa số" or Dashboard quick card
  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const warrantyAttentionCount = React.useMemo(() => {
    const now = new Date();
    return warrantyOrders.filter((o) => {
      if (o.status === 'returned_to_customer') return false;
      if (o.status === 'at_shop' && !o.customerContacted) return true;
      const u = getWarrantyUrgency(o, now);
      return u.isOverdue || u.isDueSoon;
    }).length;
  }, [warrantyOrders]);

  const canFilterBySchedule =
    todayReportScope.hasScheduleToday &&
    (todayReportScope.isOffToday || todayReportScope.slots.length < HOURLY_SLOTS.length);
  const isFilteredBySchedule = canFilterBySchedule && !showAllScheduleSlots;
  const visibleSlots: readonly HourlySlot[] = isFilteredBySchedule
    ? todayReportScope.slots
    : HOURLY_SLOTS;
  const visibleShifts = isFilteredBySchedule
    ? todayReportScope.shifts
    : (['morning', 'afternoon'] as const);
  const effectiveHourlySlot: HourlySlot =
    isFilteredBySchedule && visibleSlots.length > 0 && !visibleSlots.includes(hourlyData.slot)
      ? getSuggestedSlotFromList(visibleSlots)
      : hourlyData.slot;
  const effectiveHourlyData: HourlyReportData =
    effectiveHourlySlot === hourlyData.slot
      ? hourlyData
      : { slot: effectiveHourlySlot, ...hourlySlots[effectiveHourlySlot] };

  React.useEffect(() => {
    if (isFilteredBySchedule && visibleSlots.length > 0 && !visibleSlots.includes(hourlyData.slot)) {
      const nextSlot = getSuggestedSlotFromList(visibleSlots);
      onChangeHourly({ slot: nextSlot, ...hourlySlots[nextSlot] });
    }
  }, [isFilteredBySchedule, visibleSlots, hourlyData.slot, hourlySlots, onChangeHourly]);

  const completedInVisibleCount = visibleSlots.filter((s) =>
    completedSlotsToday.includes(s)
  ).length;

  const hourlyPreview = formatHourlyReport(effectiveHourlyData);
  const shiftPreview = formatShiftReport(shiftData);

  const morningAgg = aggregateShiftFromHourlySlots(hourlySlots, 'morning');
  const afternoonAgg = aggregateShiftFromHourlySlots(hourlySlots, 'afternoon');
  const hasAnyTodayProgress =
    completedSlotsToday.length > 0 ||
    completedShiftsToday.length > 0 ||
    HOURLY_SLOTS.some((s) => hasHourlySlotActivity(hourlySlots[s])) ||
    morningAgg.totalHtktCount > 0 ||
    afternoonAgg.totalHtktCount > 0;
  const currentShiftAgg = shiftData.shift === 'morning' ? morningAgg : afternoonAgg;
  const isShiftSyncedWithHourly =
    shiftData.valuationCount === currentShiftAgg.valuationCount &&
    shiftData.successCount === currentShiftAgg.successCount &&
    shiftData.missCount === currentShiftAgg.missCount &&
    shiftData.totalHtktCount === currentShiftAgg.totalHtktCount;

  const notificationPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  return (
    <div className="w-full max-w-[1440px] flex flex-col gap-5">
      {/* Segmented Control: Báo cáo khung giờ / Nhập cũ ca / Bảo hành SO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Loại mẫu báo cáo và theo dõi"
          className="soft-glass-pill grid grid-cols-3 p-1 rounded-[14px] w-full sm:w-auto sm:min-w-[440px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'hourly'}
            onClick={() => {
              onHaptic?.();
              setSubTab('hourly');
            }}
            className={`px-2 sm:px-3 py-2 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-colors duration-150 truncate cursor-pointer ${
              subTab === 'hourly'
                ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary font-semibold shadow-2xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Khung giờ
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'shift'}
            onClick={() => {
              onHaptic?.();
              setSubTab('shift');
            }}
            className={`px-2 sm:px-3 py-2 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-colors duration-150 truncate cursor-pointer ${
              subTab === 'shift'
                ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary font-semibold shadow-2xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Nhập cũ ca
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'warranty'}
            onClick={() => {
              onHaptic?.();
              setSubTab('warranty');
            }}
            className={`px-2 sm:px-3 py-2 rounded-[9px] text-[12px] sm:text-[13px] font-medium transition-colors duration-150 flex items-center justify-center gap-1.5 min-w-0 cursor-pointer ${
              subTab === 'warranty'
                ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary font-semibold shadow-2xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            <span className="truncate">Bảo hành SO</span>
            {warrantyAttentionCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500/18 text-rose-700 dark:text-rose-300 text-[10px] font-bold tabular-nums shrink-0">
                {warrantyAttentionCount}
              </span>
            )}
          </button>
        </div>

        <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums hidden sm:inline">
          {subTab === 'warranty'
            ? `Ngày ${getTodayShortDate()} • Theo dõi 6 màu phiếu bảo hành SO`
            : `Ngày ${getTodayShortDate()} • Chỉnh số xong bấm sao chép`}
        </span>
      </div>

      {/* SECTION C: THEO DÕI PHIẾU BẢO HÀNH (SO) */}
      {subTab === 'warranty' &&
        onSaveWarrantyOrder &&
        onImportWarrantyOrders &&
        onChangeWarrantyStatus &&
        onDeleteWarrantyOrder &&
        onClearReturnedWarranties &&
        onCopyText && (
          <WarrantyTrackerView
            orders={warrantyOrders}
            onSaveOrder={onSaveWarrantyOrder}
            onImportOrders={onImportWarrantyOrders}
            onChangeStatus={onChangeWarrantyStatus}
            onToggleContacted={onToggleWarrantyContacted}
            onDeleteOrder={onDeleteWarrantyOrder}
            onClearReturned={onClearReturnedWarranties}
            onCopyText={onCopyText}
            onHaptic={onHaptic}
          />
        )}

      {/* SECTION A: BÁO CÁO KHUNG GIỜ */}
      {subTab === 'hourly' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Slot Picker & Counters */}
          <div className="lg:col-span-7 min-w-0 flex flex-col gap-4">
            {/* Slot selector chips */}
            <section className="soft-glass-card rounded-[18px] p-4 flex flex-col gap-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AnimatedClockIcon size={22} className="shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      Chọn khung giờ báo cáo
                    </h2>
                    {todayReportScope.hasScheduleToday && todayReportScope.summaryLabel && (
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        Lịch hôm nay: {todayReportScope.summaryLabel}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {visibleSlots.length > 0 && (
                    <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {completedInVisibleCount}/{visibleSlots.length} khung
                    </span>
                  )}
                  {onResetAllToday && hasAnyTodayProgress && (
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic?.();
                        onResetAllToday();
                      }}
                      className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Đặt lại ngày
                    </button>
                  )}
                  {canFilterBySchedule && (
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic?.();
                        setShowAllScheduleSlots((prev) => {
                          const next = !prev;
                          if (!next && todayReportScope.slots.length > 0 && !todayReportScope.slots.includes(hourlyData.slot)) {
                            const suggested = getSuggestedSlotFromList(todayReportScope.slots);
                            onChangeHourly({ slot: suggested, ...hourlySlots[suggested] });
                          }
                          return next;
                        });
                      }}
                      className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {showAllScheduleSlots ? 'Theo ca nay' : 'Tất cả'}
                    </button>
                  )}
                </div>
              </div>

              {visibleSlots.length === 0 ? (
                <div className="rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Hôm nay lịch <strong>{todayReportScope.summaryLabel}</strong> — không có khung giờ cần báo cáo.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic?.();
                      setShowAllScheduleSlots(true);
                    }}
                    className="text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0 cursor-pointer"
                  >
                    Xem đủ 7 khung
                  </button>
                </div>
              ) : (
                <div
                  className={
                    visibleSlots.length >= 6
                      ? 'grid grid-cols-7 gap-1 sm:flex sm:items-center sm:gap-2'
                      : visibleSlots.length === 4
                      ? 'grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:gap-2'
                      : visibleSlots.length === 3
                      ? 'grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-2'
                      : 'flex flex-wrap items-center gap-1.5 sm:gap-2'
                  }
                >
                  {visibleSlots.map((slot) => {
                    const active = effectiveHourlyData.slot === slot;
                    const done = completedSlotsToday.includes(slot);
                    const hasData = hasHourlySlotActivity(hourlySlots[slot]);
                    const isCompactGrid = visibleSlots.length >= 6;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          onHaptic?.();
                          onChangeHourly({ slot, ...hourlySlots[slot] });
                        }}
                        className={`relative inline-flex items-center justify-center min-w-0 tabular-nums transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                          isCompactGrid
                            ? 'sm:gap-1 h-9 sm:h-auto px-0.5 sm:px-3 sm:py-1.5 rounded-[10px] sm:rounded-full text-[11.5px] sm:text-[13px] font-semibold sm:font-medium'
                            : 'gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 rounded-full text-[12.5px] sm:text-[13px] font-medium'
                        } ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                        }`}
                      >
                        <span>{slot}h</span>
                        {done ? (
                          <span
                            className={`material-symbols-outlined leading-none shrink-0 ${
                              isCompactGrid
                                ? `text-[11px] sm:text-[14px] absolute -top-1.5 -right-1 sm:static rounded-full sm:rounded-none ${
                                    active
                                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary sm:bg-transparent'
                                      : 'bg-light-surface dark:bg-dark-surface text-sync-green sm:bg-transparent'
                                  }`
                                : `text-[14px] sm:text-[15px] ${
                                    active
                                      ? 'text-light-on-primary dark:text-dark-on-primary'
                                      : 'text-sync-green'
                                  }`
                            }`}
                            aria-label="Đã sao chép"
                          >
                            check_circle
                          </span>
                        ) : hasData ? (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isCompactGrid ? 'absolute top-1 right-1 sm:static' : ''
                            } ${
                              active
                                ? 'bg-light-on-primary dark:bg-dark-on-primary'
                                : 'bg-light-primary dark:bg-dark-primary'
                            }`}
                            aria-label="Đã có số liệu"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Live Morning vs Afternoon Auto-Sum Strip */}
              {visibleShifts.length > 0 && (
                <div
                  className={`pt-2 mt-0.5 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70 grid grid-cols-1 ${
                    visibleShifts.length > 1 ? 'sm:grid-cols-2' : ''
                  } gap-2`}
                >
                  {visibleShifts.includes('morning') && (
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic?.();
                        onChangeShift({ ...shiftData, shift: 'morning' });
                        setSubTab('shift');
                      }}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          Ca sáng <span className="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">(10h · 12h · 14h)</span>
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
                          Thu cũ: {morningAgg.successCount}/{morningAgg.valuationCount} · HTKT: {morningAgg.totalHtktCount}
                        </p>
                      </div>
                      <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                        chevron_right
                      </span>
                    </button>
                  )}

                  {visibleShifts.includes('afternoon') && (
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic?.();
                        onChangeShift({ ...shiftData, shift: 'afternoon' });
                        setSubTab('shift');
                      }}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60 dark:hover:border-dark-primary/60 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          Ca chiều <span className="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">(16h · 18h · 20h · 22h)</span>
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
                          Thu cũ: {afternoonAgg.successCount}/{afternoonAgg.valuationCount} · HTKT: {afternoonAgg.totalHtktCount}
                        </p>
                      </div>
                      <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                        chevron_right
                      </span>
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Numeric Steppers */}
            <section className="soft-glass-card rounded-[18px] overflow-hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <CounterRow
                label="SL khách vào HTKT"
                value={effectiveHourlyData.htktCount}
                onChange={(val) => onChangeHourly({ ...effectiveHourlyData, htktCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="SL khách tư vấn thêm được"
                value={effectiveHourlyData.consultExtraCount}
                onChange={(val) => onChangeHourly({ ...effectiveHourlyData, consultExtraCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="SL khách vào nhập cũ"
                value={effectiveHourlyData.tradeInVisitCount}
                onChange={(val) => onChangeHourly({ ...effectiveHourlyData, tradeInVisitCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="SL thành công nhập cũ"
                value={effectiveHourlyData.tradeInSuccessCount}
                onChange={(val) => onChangeHourly({ ...effectiveHourlyData, tradeInSuccessCount: val })}
                onHaptic={onHaptic}
              />
            </section>
          </div>

          {/* Right Column: Live Preview & Copy CTA */}
          <div className="lg:col-span-5 min-w-0 flex flex-col gap-3">
            <section className="soft-glass-card rounded-[18px] p-4 flex flex-col gap-3 min-w-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <AnimatedReportIcon size={22} className="shrink-0" />
                  <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    Mẫu tin nhắn khung {effectiveHourlyData.slot}h
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onResetHourly}
                  className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors shrink-0 cursor-pointer"
                >
                  Đặt lại 0
                </button>
              </div>

              <pre className="w-full rounded-[12px] bg-light-background/70 dark:bg-dark-background/60 border border-light-outline-variant dark:border-dark-outline-variant p-3.5 font-mono text-[12.5px] leading-[20px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words overflow-x-auto select-all">
                {hourlyPreview}
              </pre>

              <button
                type="button"
                onClick={() => {
                  onCopyHourly(effectiveHourlyData.slot);
                  setCopiedHourlyBtn(true);
                  window.setTimeout(() => setCopiedHourlyBtn(false), 1400);
                }}
                className="group w-full py-2.5 rounded-[11px] bg-[#E8F1FF]/90 hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E]/80 dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] flex items-center justify-center gap-2 text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
              >
                <AnimatedCopyIcon size={19} copied={copiedHourlyBtn} onSolidBg={false} />
                <span>{copiedHourlyBtn ? `Đã sao chép khung ${effectiveHourlyData.slot}h` : `Sao chép báo cáo ${effectiveHourlyData.slot}h`}</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* SECTION B: BÁO CÁO NHẬP CŨ CA SÁNG / CHIỀU */}
      {subTab === 'shift' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Shift Meta & Counters */}
          <div className="lg:col-span-7 min-w-0 flex flex-col gap-4">
            {/* Shift selector + date + store code */}
            <section className="soft-glass-card rounded-[18px] p-4 flex flex-col gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AnimatedCalendarIcon size={22} className="shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Thông tin ca làm việc
                    </h2>
                    {todayReportScope.hasScheduleToday && todayReportScope.summaryLabel && (
                      <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        Lịch hôm nay: {todayReportScope.summaryLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(visibleShifts.length > 0 ? visibleShifts : (['morning', 'afternoon'] as const)).map((shift) => {
                    const active = shiftData.shift === shift;
                    const done = completedShiftsToday.includes(`${getTodayDateKey()}_${shift}`);
                    return (
                      <button
                        key={shift}
                        type="button"
                        onClick={() => {
                          onHaptic?.();
                          onChangeShift({ ...shiftData, shift });
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] font-medium transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        <span>{shift === 'morning' ? 'Ca sáng' : 'Ca chiều'}</span>
                        {done && (
                          <span
                            className={`material-symbols-outlined text-[13px] ${
                              active ? 'text-light-on-primary dark:text-dark-on-primary' : 'text-sync-green'
                            }`}
                          >
                            check_circle
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {canFilterBySchedule && (
                    <button
                      type="button"
                      onClick={() => {
                        onHaptic?.();
                        setShowAllScheduleSlots((prev) => !prev);
                      }}
                      className="text-[11px] font-medium text-light-primary dark:text-dark-primary hover:underline px-1 cursor-pointer whitespace-nowrap"
                    >
                      {showAllScheduleSlots ? 'Theo ca nay' : 'Tất cả'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="shift-date-input"
                    className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Ngày (DD/MM)
                  </label>
                  <input
                    id="shift-date-input"
                    type="text"
                    value={shiftData.dateStr}
                    onChange={(e) => onChangeShift({ ...shiftData, dateStr: e.target.value })}
                    placeholder={getTodayShortDate()}
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-1.5 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="shift-store-input"
                    className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Mã cửa hàng
                  </label>
                  <input
                    id="shift-store-input"
                    type="text"
                    value={shiftData.storeCode}
                    onChange={(e) => onChangeShift({ ...shiftData, storeCode: e.target.value })}
                    placeholder="679VX"
                    className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] px-3 py-1.5 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Auto-aggregation Source Info */}
              <div className="pt-2.5 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                  <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Tự cộng từ khung {shiftData.shift === 'morning' ? '10h · 12h · 14h' : '16h · 18h · 20h · 22h'}:
                  </span>{' '}
                  <span className="font-mono tabular-nums">
                    Định giá {currentShiftAgg.valuationCount} (TC {currentShiftAgg.successCount} · Miss {currentShiftAgg.missCount}) · HTKT {currentShiftAgg.totalHtktCount}
                  </span>
                </div>
                {isShiftSyncedWithHourly ? (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-sync-green shrink-0">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      sync
                    </span>
                    <span>Đã tự cộng</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic?.();
                      onSyncShiftFromHourly();
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[8px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[11.5px] font-semibold transition-all shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      sync
                    </span>
                    <span>Lấy lại từ khung giờ</span>
                  </button>
                )}
              </div>
            </section>

            {/* Shift Numeric Counters */}
            <section className="soft-glass-card rounded-[18px] overflow-hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <CounterRow
                label="1. Số lượt định giá"
                hint={`Tự cộng thu cũ khung ${shiftData.shift === 'morning' ? '10h–14h' : '16h–22h'} · chỉnh tay được`}
                value={shiftData.valuationCount}
                onChange={(val) => onChangeShift({ ...shiftData, valuationCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="- Thành công"
                value={shiftData.successCount}
                onChange={(val) =>
                  onChangeShift({
                    ...shiftData,
                    successCount: val,
                    valuationCount: val + shiftData.missCount
                  })
                }
                onHaptic={onHaptic}
              />
              <CounterRow
                label="- Miss"
                value={shiftData.missCount}
                onChange={(val) =>
                  onChangeShift({
                    ...shiftData,
                    missCount: val,
                    valuationCount: shiftData.successCount + val
                  })
                }
                onHaptic={onHaptic}
              />
              <CounterRow
                label="2. Nhập trả"
                value={shiftData.returnCount}
                onChange={(val) => onChangeShift({ ...shiftData, returnCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="3. GG maps"
                value={shiftData.ggMapsCount}
                onChange={(val) => onChangeShift({ ...shiftData, ggMapsCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="4a. SL khách mua"
                value={shiftData.buyerCount}
                onChange={(val) => onChangeShift({ ...shiftData, buyerCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="4b. Tổng khách HTKT"
                hint={`Tự cộng HTKT khung ${shiftData.shift === 'morning' ? '10h, 12h, 14h' : '16h, 18h, 20h, 22h'}`}
                value={shiftData.totalHtktCount}
                onChange={(val) => onChangeShift({ ...shiftData, totalHtktCount: val })}
                onHaptic={onHaptic}
              />
            </section>
          </div>

          {/* Right Column: Live Preview & Copy CTA */}
          <div className="lg:col-span-5 min-w-0 flex flex-col gap-3">
            <section className="soft-glass-card rounded-[18px] p-4 flex flex-col gap-3 min-w-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <AnimatedFilesIcon size={22} className="shrink-0" />
                  <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    Mẫu nhập cũ {shiftData.shift === 'morning' ? 'ca sáng' : 'ca chiều'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onResetShift}
                  className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors shrink-0 cursor-pointer"
                >
                  Đặt lại 0
                </button>
              </div>

              <pre className="w-full rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant p-3.5 font-mono text-[12.5px] leading-[20px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words overflow-x-auto select-all">
                {shiftPreview}
              </pre>

              <button
                type="button"
                onClick={() => {
                  onCopyShift();
                  setCopiedShiftBtn(true);
                  window.setTimeout(() => setCopiedShiftBtn(false), 1400);
                }}
                className="group w-full py-2.5 rounded-[11px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:hover:bg-[#233B63] dark:text-[#8EC0FF] dark:border-[#2C4978] flex items-center justify-center gap-2 text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
              >
                <AnimatedCopyIcon size={19} copied={copiedShiftBtn} onSolidBg={false} />
                <span>{copiedShiftBtn ? 'Đã sao chép báo cáo ca' : 'Sao chép báo cáo ca'}</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* REMINDER SCHEDULE SECTION */}
      {subTab !== 'warranty' && (
      <section aria-labelledby="reminder-schedule-heading" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AnimatedBellIcon size={22} className="shrink-0" />
            <h2
              id="reminder-schedule-heading"
              className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
            >
              Nhắc nhở báo cáo tự động
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onTestReminder(subTab)}
            className="text-[12px] font-medium text-light-primary dark:text-dark-primary hover:opacity-80 cursor-pointer whitespace-nowrap"
          >
            Thử nhắc nhở
          </button>
        </div>

        <div className="soft-glass-card rounded-[18px] overflow-hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {/* Hourly Reminder Toggle */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Nhắc báo cáo khung giờ
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                10h, 12h, 14h, 16h, 18h, 20h, 22h
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reminderConfig.hourlyEnabled}
              aria-label="Bật nhắc báo cáo khung giờ"
              onClick={() =>
                onChangeReminderConfig({
                  ...reminderConfig,
                  hourlyEnabled: !reminderConfig.hourlyEnabled
                })
              }
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                reminderConfig.hourlyEnabled
                  ? 'bg-light-primary dark:bg-dark-primary justify-end'
                  : 'bg-light-outline dark:bg-dark-outline justify-start'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full shadow-sm ${
                  reminderConfig.hourlyEnabled
                    ? 'bg-light-on-primary dark:bg-dark-on-primary'
                    : 'bg-light-surface dark:bg-dark-surface'
                }`}
              />
            </button>
          </div>

          {/* Shift Reminder Toggle + Times */}
          <div className="p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Nhắc báo cáo nhập cũ ca sáng / chiều
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Hiện thanh nhắc để bấm sao chép gửi ngay
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminderConfig.shiftEnabled}
                aria-label="Bật nhắc báo cáo ca"
                onClick={() =>
                  onChangeReminderConfig({
                    ...reminderConfig,
                    shiftEnabled: !reminderConfig.shiftEnabled
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                  reminderConfig.shiftEnabled
                    ? 'bg-light-primary dark:bg-dark-primary justify-end'
                    : 'bg-light-outline dark:bg-dark-outline justify-start'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full shadow-sm ${
                    reminderConfig.shiftEnabled
                      ? 'bg-light-on-primary dark:bg-dark-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface'
                  }`}
                />
              </button>
            </div>

            {reminderConfig.shiftEnabled && (
              <div className="grid grid-cols-2 gap-3 pt-0.5">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <label
                    htmlFor="morning-time"
                    className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Ca sáng
                  </label>
                  <input
                    id="morning-time"
                    type="time"
                    value={reminderConfig.morningShiftTime}
                    onChange={(e) =>
                      onChangeReminderConfig({
                        ...reminderConfig,
                        morningShiftTime: e.target.value
                      })
                    }
                    className="bg-transparent border-0 p-0 font-mono text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant">
                  <label
                    htmlFor="afternoon-time"
                    className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Ca chiều
                  </label>
                  <input
                    id="afternoon-time"
                    type="time"
                    value={reminderConfig.afternoonShiftTime}
                    onChange={(e) =>
                      onChangeReminderConfig({
                        ...reminderConfig,
                        afternoonShiftTime: e.target.value
                      })
                    }
                    className="bg-transparent border-0 p-0 font-mono text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Notification Chime Sound Toggle */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Âm thanh thông báo
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Phát tiếng chuông nhẹ khi hiện thông báo nhắc
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reminderConfig.soundEnabled}
              aria-label="Bật âm thanh thông báo"
              onClick={() =>
                onChangeReminderConfig({
                  ...reminderConfig,
                  soundEnabled: !reminderConfig.soundEnabled
                })
              }
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                reminderConfig.soundEnabled
                  ? 'bg-light-primary dark:bg-dark-primary justify-end'
                  : 'bg-light-outline dark:bg-dark-outline justify-start'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full shadow-sm ${
                  reminderConfig.soundEnabled
                    ? 'bg-light-on-primary dark:bg-dark-on-primary'
                    : 'bg-light-surface dark:bg-dark-surface'
                }`}
              />
            </button>
          </div>

          {/* Browser Notification Permission Row */}
          {notificationPermission !== 'unsupported' && (
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Thông báo đẩy trình duyệt
                </p>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {notificationPermission === 'granted' && reminderConfig.browserNotifyEnabled
                    ? 'Đã bật thông báo hệ thống khi đến giờ'
                    : notificationPermission === 'denied'
                    ? 'Trình duyệt đang chặn quyền thông báo'
                    : 'Bật để nhận nhắc nhở ngay cả khi mở tab khác'}
                </p>
              </div>

              {notificationPermission === 'granted' ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminderConfig.browserNotifyEnabled}
                  aria-label="Bật thông báo đẩy trình duyệt"
                  onClick={() =>
                    onChangeReminderConfig({
                      ...reminderConfig,
                      browserNotifyEnabled: !reminderConfig.browserNotifyEnabled
                    })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                    reminderConfig.browserNotifyEnabled
                      ? 'bg-light-primary dark:bg-dark-primary justify-end'
                      : 'bg-light-outline dark:bg-dark-outline justify-start'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full shadow-sm ${
                      reminderConfig.browserNotifyEnabled
                        ? 'bg-light-on-primary dark:bg-dark-on-primary'
                        : 'bg-light-surface dark:bg-dark-surface'
                    }`}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestBrowserNotify}
                  disabled={notificationPermission === 'denied'}
                  className="px-3 py-1.5 rounded-[10px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[12px] font-medium hover:opacity-90 disabled:opacity-45 shrink-0 cursor-pointer"
                >
                  Cấp quyền
                </button>
              )}
            </div>
          )}
        </div>
      </section>
      )}
    </div>
  );
};
