import React, { useState } from 'react';
import {
  HOURLY_SLOTS,
  HourlySlot,
  HourlyReportData,
  ShiftReportData,
  ReportReminderConfig,
  formatHourlyReport,
  formatShiftReport,
  getTodayDateKey,
  getTodayShortDate
} from '../utils/reportHelpers';

interface ReportsViewProps {
  hourlyData: HourlyReportData;
  onChangeHourly: (next: HourlyReportData) => void;
  shiftData: ShiftReportData;
  onChangeShift: (next: ShiftReportData) => void;
  reminderConfig: ReportReminderConfig;
  onChangeReminderConfig: (next: ReportReminderConfig) => void;
  completedSlotsToday: number[];
  completedShiftsToday: string[];
  onCopyHourly: (slot?: HourlySlot) => void;
  onCopyShift: () => void;
  onResetHourly: () => void;
  onResetShift: () => void;
  onTestReminder: (kind: 'hourly' | 'shift') => void;
  onRequestBrowserNotify: () => void;
  initialSubTab?: 'hourly' | 'shift';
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
  const handleStep = (delta: number) => {
    const next = Math.max(0, value + delta);
    if (next !== value) {
      onHaptic?.();
      onChange(next);
    }
  };

  return (
    <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface leading-snug">
          {label}
        </p>
        {hint && (
          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {hint}
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          aria-label={`Giảm ${label}`}
          onClick={() => handleStep(-1)}
          disabled={value <= 0}
          className="w-8 h-8 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface flex items-center justify-center hover:opacity-85 active:scale-95 disabled:opacity-35 transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            remove
          </span>
        </button>

        <input
          type="number"
          min={0}
          inputMode="numeric"
          aria-label={label}
          value={value}
          onChange={(e) => {
            const parsed = parseInt(e.target.value, 10);
            onChange(Number.isNaN(parsed) || parsed < 0 ? 0 : parsed);
          }}
          className="w-12 h-8 text-center font-mono text-[14px] font-semibold tabular-nums bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[10px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
        />

        <button
          type="button"
          aria-label={`Tăng ${label}`}
          onClick={() => handleStep(1)}
          className="w-8 h-8 rounded-[10px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center hover:opacity-90 active:scale-95 transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
        </button>
      </div>
    </div>
  );
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  hourlyData,
  onChangeHourly,
  shiftData,
  onChangeShift,
  reminderConfig,
  onChangeReminderConfig,
  completedSlotsToday,
  completedShiftsToday,
  onCopyHourly,
  onCopyShift,
  onResetHourly,
  onResetShift,
  onTestReminder,
  onRequestBrowserNotify,
  initialSubTab = 'hourly',
  onHaptic
}) => {
  const [subTab, setSubTab] = useState<'hourly' | 'shift'>(initialSubTab);

  // Sync subTab if parent explicitly switches it via reminder "Sửa số"
  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const hourlyPreview = formatHourlyReport(hourlyData);
  const shiftPreview = formatShiftReport(shiftData);

  const notificationPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      {/* Segmented Control: Báo cáo khung giờ / Báo cáo nhập cũ ca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Loại mẫu báo cáo"
          className="grid grid-cols-2 p-1 rounded-[12px] bg-light-surface-variant dark:bg-dark-surface-variant border border-light-outline-variant dark:border-dark-outline-variant w-full sm:w-auto sm:min-w-[340px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'hourly'}
            onClick={() => {
              onHaptic?.();
              setSubTab('hourly');
            }}
            className={`px-3 py-2 rounded-[9px] text-[13px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
              subTab === 'hourly'
                ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary font-semibold shadow-2xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Báo cáo khung giờ
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'shift'}
            onClick={() => {
              onHaptic?.();
              setSubTab('shift');
            }}
            className={`px-3 py-2 rounded-[9px] text-[13px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
              subTab === 'shift'
                ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary font-semibold shadow-2xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Nhập cũ ca sáng/chiều
          </button>
        </div>

        <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums hidden sm:inline">
          Ngày {getTodayShortDate()} • Chỉnh số xong bấm sao chép
        </span>
      </div>

      {/* SECTION A: BÁO CÁO KHUNG GIỜ */}
      {subTab === 'hourly' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Slot Picker & Counters */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Slot selector chips */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Chọn khung giờ báo cáo
                </h2>
                <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  Đã gửi {completedSlotsToday.length}/{HOURLY_SLOTS.length} khung
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {HOURLY_SLOTS.map((slot) => {
                  const active = hourlyData.slot === slot;
                  const done = completedSlotsToday.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        onHaptic?.();
                        onChangeHourly({ ...hourlyData, slot });
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[13px] font-medium tabular-nums transition-colors duration-150 cursor-pointer ${
                        active
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      <span>{slot}h</span>
                      {done && (
                        <span
                          className={`material-symbols-outlined text-[14px] ${
                            active ? 'text-light-on-primary dark:text-dark-on-primary' : 'text-sync-green'
                          }`}
                          aria-label="Đã sao chép"
                        >
                          check_circle
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Numeric Steppers */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <CounterRow
                label="SL khách vào HTKT"
                value={hourlyData.htktCount}
                onChange={(val) => onChangeHourly({ ...hourlyData, htktCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="SL khách tư vấn thêm được"
                value={hourlyData.consultExtraCount}
                onChange={(val) => onChangeHourly({ ...hourlyData, consultExtraCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="SL khách vào nhập cũ"
                value={hourlyData.tradeInVisitCount}
                onChange={(val) => onChangeHourly({ ...hourlyData, tradeInVisitCount: val })}
                onHaptic={onHaptic}
              />
              <CounterRow
                label="SL thành công nhập cũ"
                value={hourlyData.tradeInSuccessCount}
                onChange={(val) => onChangeHourly({ ...hourlyData, tradeInSuccessCount: val })}
                onHaptic={onHaptic}
              />
            </section>
          </div>

          {/* Right Column: Live Preview & Copy CTA */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span
                    className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    description
                  </span>
                  <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Mẫu tin nhắn khung {hourlyData.slot}h
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onResetHourly}
                  className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors cursor-pointer"
                >
                  Đặt lại 0
                </button>
              </div>

              <pre className="w-full rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant p-3.5 font-mono text-[12.5px] leading-[20px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap select-all">
                {hourlyPreview}
              </pre>

              <button
                type="button"
                onClick={() => onCopyHourly(hourlyData.slot)}
                className="w-full py-2.5 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center gap-1.5 text-[13px] font-medium hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  content_copy
                </span>
                <span>Sao chép báo cáo {hourlyData.slot}h</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* SECTION B: BÁO CÁO NHẬP CŨ CA SÁNG / CHIỀU */}
      {subTab === 'shift' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Shift Meta & Counters */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Shift selector + date + store code */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Thông tin ca làm việc
                </h2>
                <div className="flex items-center gap-1.5">
                  {(['morning', 'afternoon'] as const).map((shift) => {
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
            </section>

            {/* Shift Numeric Counters */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <CounterRow
                label="1. Số lượt định giá"
                hint="Tự cộng khi chỉnh Thành công / Miss"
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
                value={shiftData.totalHtktCount}
                onChange={(val) => onChangeShift({ ...shiftData, totalHtktCount: val })}
                onHaptic={onHaptic}
              />
            </section>
          </div>

          {/* Right Column: Live Preview & Copy CTA */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span
                    className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    assignment_turned_in
                  </span>
                  <h2 className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Mẫu nhập cũ {shiftData.shift === 'morning' ? 'ca sáng' : 'ca chiều'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onResetShift}
                  className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors cursor-pointer"
                >
                  Đặt lại 0
                </button>
              </div>

              <pre className="w-full rounded-[12px] bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant p-3.5 font-mono text-[12.5px] leading-[20px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap select-all">
                {shiftPreview}
              </pre>

              <button
                type="button"
                onClick={onCopyShift}
                className="w-full py-2.5 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center gap-1.5 text-[13px] font-medium hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  content_copy
                </span>
                <span>Sao chép báo cáo ca</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* REMINDER SCHEDULE SECTION */}
      <section aria-labelledby="reminder-schedule-heading" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              notifications_active
            </span>
            <h2
              id="reminder-schedule-heading"
              className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
            >
              Nhắc nhở báo cáo tự động (1 chạm sao chép)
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

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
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
    </div>
  );
};
