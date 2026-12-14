export const HOURLY_SLOTS = [10, 12, 14, 16, 18, 20, 22] as const;
export type HourlySlot = (typeof HOURLY_SLOTS)[number];

export type ShiftType = 'morning' | 'afternoon';

export interface HourlyReportData {
  slot: HourlySlot;
  htktCount: number;
  consultExtraCount: number;
  tradeInVisitCount: number;
  tradeInSuccessCount: number;
}

export interface ShiftReportData {
  shift: ShiftType;
  dateStr: string; // DD/MM
  storeCode: string; // e.g., 679VX
  valuationCount: number;
  successCount: number;
  missCount: number;
  returnCount: number;
  ggMapsCount: number;
  buyerCount: number;
  totalHtktCount: number;
}

export interface ReportReminderConfig {
  hourlyEnabled: boolean;
  shiftEnabled: boolean;
  morningShiftTime: string; // HH:MM, default "13:50"
  afternoonShiftTime: string; // HH:MM, default "21:50"
  browserNotifyEnabled: boolean;
  soundEnabled: boolean;
}

export interface ActiveReminder {
  id: string; // unique per day & trigger, e.g., "2026-12-13_hourly_18"
  kind: 'hourly' | 'shift';
  title: string;
  subtitle: string;
  slot?: HourlySlot;
  shift?: ShiftType;
  reportText: string;
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayShortDate(date = new Date()): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

export function getSuggestedHourlySlot(date = new Date()): HourlySlot {
  const hour = date.getHours();
  for (const slot of HOURLY_SLOTS) {
    if (hour <= slot) return slot;
  }
  return 22;
}

export function getSuggestedShift(date = new Date()): ShiftType {
  return date.getHours() < 14 ? 'morning' : 'afternoon';
}

export function formatHourlyReport(data: HourlyReportData): string {
  return [
    `Em báo cáo khung giờ ${data.slot}h`,
    `SL khách vào HTKT : ${data.htktCount}`,
    `SL khách tư vấn thêm được: ${data.consultExtraCount}`,
    `SL khách vào nhập cũ : ${data.tradeInVisitCount}`,
    `SL thành công nhập cũ: ${data.tradeInSuccessCount}`
  ].join('\n');
}

export function formatShiftReport(data: ShiftReportData): string {
  const shiftLabel = data.shift === 'morning' ? 'ca sáng' : 'ca chiều';
  const storeSuffix = data.storeCode.trim() ? ` ${data.storeCode.trim()}` : '';
  return [
    `Nhập cũ ${shiftLabel} ngày ${data.dateStr.trim() || getTodayShortDate()}${storeSuffix}`,
    `1. Số lượt định giá: ${data.valuationCount}`,
    `- Thành công: ${data.successCount}`,
    `- Miss: ${data.missCount}`,
    `2. Nhập trả: ${data.returnCount}`,
    `3. GG maps : ${data.ggMapsCount}`,
    `4. SL khách mua / Tổng khách HTKT: ${data.buyerCount}/${data.totalHtktCount}`
  ].join('\n');
}

export const DEFAULT_REMINDER_CONFIG: ReportReminderConfig = {
  hourlyEnabled: true,
  shiftEnabled: true,
  morningShiftTime: '13:50',
  afternoonShiftTime: '21:50',
  browserNotifyEnabled: false,
  soundEnabled: true
};

export function createDefaultHourlyData(date = new Date()): HourlyReportData {
  return {
    slot: getSuggestedHourlySlot(date),
    htktCount: 0,
    consultExtraCount: 0,
    tradeInVisitCount: 0,
    tradeInSuccessCount: 0
  };
}

export function createDefaultShiftData(storeCode = '679VX', date = new Date()): ShiftReportData {
  return {
    shift: getSuggestedShift(date),
    dateStr: getTodayShortDate(date),
    storeCode,
    valuationCount: 0,
    successCount: 0,
    missCount: 0,
    returnCount: 0,
    ggMapsCount: 0,
    buyerCount: 0,
    totalHtktCount: 0
  };
}

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Checks if any scheduled report reminder should fire right now (within 0..25 minutes after slot time)
 * and hasn't been dismissed/completed yet today.
 */
export function findDueReminder(
  now: Date,
  config: ReportReminderConfig,
  hourlyData: HourlyReportData,
  shiftData: ShiftReportData,
  handledReminderIds: string[]
): ActiveReminder | null {
  const todayKey = getTodayDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Check shift reminders first (they have specific times like 13:50, 21:50)
  if (config.shiftEnabled) {
    const shiftChecks: { shift: ShiftType; timeStr: string; label: string }[] = [
      { shift: 'morning', timeStr: config.morningShiftTime, label: 'ca sáng' },
      { shift: 'afternoon', timeStr: config.afternoonShiftTime, label: 'ca chiều' }
    ];

    for (const item of shiftChecks) {
      const targetMin = parseTimeToMinutes(item.timeStr);
      if (targetMin === null) continue;
      if (nowMinutes >= targetMin && nowMinutes <= targetMin + 25) {
        const id = `${todayKey}_shift_${item.shift}`;
        if (!handledReminderIds.includes(id)) {
          const text = formatShiftReport({
            ...shiftData,
            shift: item.shift,
            dateStr: shiftData.dateStr || getTodayShortDate(now)
          });
          return {
            id,
            kind: 'shift',
            title: `Nhắc báo cáo nhập cũ ${item.label}`,
            subtitle: `Khung ${item.timeStr} • Bấm sao chép để gửi ngay`,
            shift: item.shift,
            reportText: text
          };
        }
      }
    }
  }

  // Check hourly slots: 10h, 12h, 14h, 16h, 18h, 20h, 22h
  if (config.hourlyEnabled) {
    for (const slot of HOURLY_SLOTS) {
      const targetMin = slot * 60;
      if (nowMinutes >= targetMin && nowMinutes <= targetMin + 25) {
        const id = `${todayKey}_hourly_${slot}`;
        if (!handledReminderIds.includes(id)) {
          const text = formatHourlyReport({
            ...hourlyData,
            slot
          });
          return {
            id,
            kind: 'hourly',
            title: `Đến giờ báo cáo khung ${slot}h`,
            subtitle: `HTKT: ${hourlyData.htktCount} • Nhập cũ: ${hourlyData.tradeInSuccessCount}/${hourlyData.tradeInVisitCount}`,
            slot,
            reportText: text
          };
        }
      }
    }
  }

  return null;
}
