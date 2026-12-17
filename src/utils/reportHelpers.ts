import { ScheduleEntry } from '../types';
import { isScheduleEntryToday } from './scheduleParser';

export const HOURLY_SLOTS = [10, 12, 14, 16, 18, 20, 22] as const;
export type HourlySlot = (typeof HOURLY_SLOTS)[number];

export const MORNING_HOURLY_SLOTS: readonly HourlySlot[] = [10, 12, 14] as const;
export const AFTERNOON_HOURLY_SLOTS: readonly HourlySlot[] = [16, 18, 20, 22] as const;

export type ShiftType = 'morning' | 'afternoon';

export interface TodayReportScope {
  hasScheduleToday: boolean;
  isOffToday: boolean;
  todayEntries: ScheduleEntry[];
  slots: HourlySlot[];
  shifts: ShiftType[];
  summaryLabel: string;
}

export interface HourlySlotCounts {
  htktCount: number;
  consultExtraCount: number;
  tradeInVisitCount: number;
  tradeInSuccessCount: number;
}

export type HourlySlotsMap = Record<HourlySlot, HourlySlotCounts>;

export interface HourlyReportData extends HourlySlotCounts {
  slot: HourlySlot;
}

export interface ShiftCounters {
  valuationCount: number;
  successCount: number;
  missCount: number;
  returnCount: number;
  ggMapsCount: number;
  buyerCount: number;
  totalHtktCount: number;
}

export type ShiftReportsByShift = Record<ShiftType, ShiftCounters>;

export interface ShiftReportData extends ShiftCounters {
  shift: ShiftType;
  dateStr: string; // DD/MM
  storeCode: string; // e.g., 679VX
}

export interface ShiftHourlyAggregate {
  slots: readonly HourlySlot[];
  valuationCount: number;
  successCount: number;
  missCount: number;
  totalHtktCount: number;
  tradeInVisitTotal: number;
  consultExtraTotal: number;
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
  return date.getHours() <= 14 ? 'morning' : 'afternoon';
}

export function getShiftForHourlySlot(slot: HourlySlot): ShiftType {
  return (MORNING_HOURLY_SLOTS as readonly number[]).includes(slot) ? 'morning' : 'afternoon';
}

export function getSlotsForShift(shift: ShiftType): readonly HourlySlot[] {
  return shift === 'morning' ? MORNING_HOURLY_SLOTS : AFTERNOON_HOURLY_SLOTS;
}

function parseTimeTokenToHours(token: string): number | null {
  const m = token.trim().match(/^(\d{1,2})(?:[:hg](\d{1,2}))?$/i);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (!Number.isFinite(h) || h < 0 || h > 24 || min < 0 || min > 59) return null;
  return h + min / 60;
}

function parseTimeRangeHours(timeRange: string): { start: number; end: number } | null {
  if (!timeRange) return null;
  const m = timeRange.match(
    /(\d{1,2}(?:[:hg]\d{0,2})?)\s*(?:-|–|—|~|đến|den|to)\s*(\d{1,2}(?:[:hg]\d{0,2})?)/i
  );
  if (!m) return null;
  const start = parseTimeTokenToHours(m[1]);
  const end = parseTimeTokenToHours(m[2]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

export function getSlotsForScheduleEntry(entry: ScheduleEntry): HourlySlot[] {
  if (entry.shiftType === 'off' || entry.isCoveredByOther) return [];

  const parsedRange = parseTimeRangeHours(entry.timeRange || '');
  if (parsedRange) {
    const matched = HOURLY_SLOTS.filter(
      (slot) => slot > parsedRange.start && slot <= parsedRange.end + 0.01
    );
    if (matched.length > 0) return matched;
  }

  if (entry.shiftType === 'morning') return [...MORNING_HOURLY_SLOTS];
  if (entry.shiftType === 'afternoon') return [...AFTERNOON_HOURLY_SLOTS];
  return [...HOURLY_SLOTS];
}

export function getSuggestedSlotFromList(
  slots: readonly HourlySlot[],
  date = new Date()
): HourlySlot {
  if (slots.length === 0) return getSuggestedHourlySlot(date);
  const hour = date.getHours();
  for (const slot of slots) {
    if (hour <= slot) return slot;
  }
  return slots[slots.length - 1];
}

/**
 * Computes which hourly report slots & shifts are active today based on the user's work schedule.
 * - If no schedule entry exists for today: returns all 7 slots & both shifts.
 * - If today is OFF: returns empty slots & shifts with isOffToday = true.
 * - If today has a morning/afternoon/custom shift: returns only the slots & shifts covered by today's work schedule.
 */
export function getTodayReportScope(
  schedules: ScheduleEntry[],
  now = new Date()
): TodayReportScope {
  const todayEntries = schedules.filter((entry) => isScheduleEntryToday(entry, now));

  if (todayEntries.length === 0) {
    return {
      hasScheduleToday: false,
      isOffToday: false,
      todayEntries: [],
      slots: [...HOURLY_SLOTS],
      shifts: ['morning', 'afternoon'],
      summaryLabel: ''
    };
  }

  const workingEntries = todayEntries.filter((e) => e.shiftType !== 'off' && !e.isCoveredByOther);
  if (workingEntries.length === 0) {
    const first = todayEntries[0];
    const coveredSummary = first.isCoveredByOther
      ? first.coveredBy?.trim()
        ? `${first.coveredBy.trim()} làm hộ`
        : 'Người khác làm hộ'
      : first.shiftName || 'Nghỉ (OFF)';
    return {
      hasScheduleToday: true,
      isOffToday: true,
      todayEntries,
      slots: [],
      shifts: [],
      summaryLabel: coveredSummary
    };
  }

  const slotSet = new Set<HourlySlot>();
  for (const entry of workingEntries) {
    for (const s of getSlotsForScheduleEntry(entry)) {
      slotSet.add(s);
    }
  }

  const slots = HOURLY_SLOTS.filter((s) => slotSet.has(s));
  const shifts: ShiftType[] = [];
  const hasMorningSlot = slots.some((s) => (MORNING_HOURLY_SLOTS as readonly number[]).includes(s));
  const hasAfternoonSlot = slots.some((s) =>
    (AFTERNOON_HOURLY_SLOTS as readonly number[]).includes(s)
  );
  if (hasMorningSlot) shifts.push('morning');
  if (hasAfternoonSlot) shifts.push('afternoon');

  const summaryLabel = workingEntries
    .map((e) => (e.timeRange ? `${e.shiftName} (${e.timeRange})` : e.shiftName))
    .join(' · ');

  return {
    hasScheduleToday: true,
    isOffToday: false,
    todayEntries,
    slots: slots.length > 0 ? slots : [...HOURLY_SLOTS],
    shifts: shifts.length > 0 ? shifts : ['morning', 'afternoon'],
    summaryLabel
  };
}

export function createEmptyHourlySlotCounts(): HourlySlotCounts {
  return {
    htktCount: 0,
    consultExtraCount: 0,
    tradeInVisitCount: 0,
    tradeInSuccessCount: 0
  };
}

export function createDefaultHourlySlots(): HourlySlotsMap {
  return {
    10: createEmptyHourlySlotCounts(),
    12: createEmptyHourlySlotCounts(),
    14: createEmptyHourlySlotCounts(),
    16: createEmptyHourlySlotCounts(),
    18: createEmptyHourlySlotCounts(),
    20: createEmptyHourlySlotCounts(),
    22: createEmptyHourlySlotCounts()
  };
}

export function createEmptyShiftCounters(): ShiftCounters {
  return {
    valuationCount: 0,
    successCount: 0,
    missCount: 0,
    returnCount: 0,
    ggMapsCount: 0,
    buyerCount: 0,
    totalHtktCount: 0
  };
}

export function createDefaultShiftReportsByShift(): ShiftReportsByShift {
  return {
    morning: createEmptyShiftCounters(),
    afternoon: createEmptyShiftCounters()
  };
}

export function clampReportCount(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(10000, Math.floor(n)));
}

export function sanitizeHourlySlotsMap(
  raw: unknown,
  legacySlot?: HourlySlot,
  legacyCounts?: Partial<HourlySlotCounts>
): HourlySlotsMap {
  const base = createDefaultHourlySlots();
  let hasAnyFromRaw = false;

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const slot of HOURLY_SLOTS) {
      const entry = obj[String(slot)] ?? (obj as Record<number, unknown>)[slot];
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        base[slot] = {
          htktCount: clampReportCount(rec.htktCount),
          consultExtraCount: clampReportCount(rec.consultExtraCount),
          tradeInVisitCount: clampReportCount(rec.tradeInVisitCount),
          tradeInSuccessCount: clampReportCount(rec.tradeInSuccessCount)
        };
        hasAnyFromRaw = true;
      }
    }
  }

  if (!hasAnyFromRaw && legacySlot && legacyCounts) {
    base[legacySlot] = {
      htktCount: clampReportCount(legacyCounts.htktCount),
      consultExtraCount: clampReportCount(legacyCounts.consultExtraCount),
      tradeInVisitCount: clampReportCount(legacyCounts.tradeInVisitCount),
      tradeInSuccessCount: clampReportCount(legacyCounts.tradeInSuccessCount)
    };
  }

  return base;
}

export function sanitizeShiftReportsByShift(
  raw: unknown,
  legacyShift?: ShiftType,
  legacyCounters?: Partial<ShiftCounters>
): ShiftReportsByShift {
  const base = createDefaultShiftReportsByShift();
  let hasAnyFromRaw = false;

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const shift of ['morning', 'afternoon'] as const) {
      const entry = obj[shift];
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        base[shift] = {
          valuationCount: clampReportCount(rec.valuationCount),
          successCount: clampReportCount(rec.successCount),
          missCount: clampReportCount(rec.missCount),
          returnCount: clampReportCount(rec.returnCount),
          ggMapsCount: clampReportCount(rec.ggMapsCount),
          buyerCount: clampReportCount(rec.buyerCount),
          totalHtktCount: clampReportCount(rec.totalHtktCount)
        };
        hasAnyFromRaw = true;
      }
    }
  }

  if (!hasAnyFromRaw && legacyShift && legacyCounters) {
    base[legacyShift] = {
      valuationCount: clampReportCount(legacyCounters.valuationCount),
      successCount: clampReportCount(legacyCounters.successCount),
      missCount: clampReportCount(legacyCounters.missCount),
      returnCount: clampReportCount(legacyCounters.returnCount),
      ggMapsCount: clampReportCount(legacyCounters.ggMapsCount),
      buyerCount: clampReportCount(legacyCounters.buyerCount),
      totalHtktCount: clampReportCount(legacyCounters.totalHtktCount)
    };
  }

  return base;
}

/**
 * Sums HTKT and Trade-In (thu cũ) counts across the slots belonging to a shift:
 * - Ca sáng (morning): 10h, 12h, 14h
 * - Ca chiều (afternoon): 16h, 18h, 20h, 22h
 */
export function aggregateShiftFromHourlySlots(
  slotsMap: HourlySlotsMap,
  shift: ShiftType
): ShiftHourlyAggregate {
  const targetSlots = getSlotsForShift(shift);
  let totalHtktCount = 0;
  let tradeInVisitTotal = 0;
  let successCount = 0;
  let consultExtraTotal = 0;

  for (const slot of targetSlots) {
    const counts = slotsMap[slot] || createEmptyHourlySlotCounts();
    totalHtktCount += clampReportCount(counts.htktCount);
    tradeInVisitTotal += clampReportCount(counts.tradeInVisitCount);
    successCount += clampReportCount(counts.tradeInSuccessCount);
    consultExtraTotal += clampReportCount(counts.consultExtraCount);
  }

  const valuationCount = Math.max(tradeInVisitTotal, successCount);
  const missCount = Math.max(0, valuationCount - successCount);

  return {
    slots: targetSlots,
    valuationCount: clampReportCount(valuationCount),
    successCount: clampReportCount(successCount),
    missCount: clampReportCount(missCount),
    totalHtktCount: clampReportCount(totalHtktCount),
    tradeInVisitTotal: clampReportCount(tradeInVisitTotal),
    consultExtraTotal: clampReportCount(consultExtraTotal)
  };
}

export function applyHourlyAggregateToShiftCounters(
  existing: ShiftCounters,
  agg: ShiftHourlyAggregate
): ShiftCounters {
  return {
    ...existing,
    valuationCount: agg.valuationCount,
    successCount: agg.successCount,
    missCount: agg.missCount,
    totalHtktCount: agg.totalHtktCount
  };
}

export function hasHourlySlotActivity(counts: HourlySlotCounts): boolean {
  return (
    counts.htktCount > 0 ||
    counts.consultExtraCount > 0 ||
    counts.tradeInVisitCount > 0 ||
    counts.tradeInSuccessCount > 0
  );
}

export function hasShiftCountersActivity(counters: ShiftCounters): boolean {
  return (
    counters.valuationCount > 0 ||
    counters.successCount > 0 ||
    counters.missCount > 0 ||
    counters.returnCount > 0 ||
    counters.ggMapsCount > 0 ||
    counters.buyerCount > 0 ||
    counters.totalHtktCount > 0
  );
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
  hourlySlots: HourlySlotsMap,
  shiftReports: ShiftReportsByShift,
  shiftMeta: { dateStr: string; storeCode: string },
  handledReminderIds: string[],
  allowedScope?: { slots: readonly HourlySlot[]; shifts: readonly ShiftType[] }
): ActiveReminder | null {
  const todayKey = getTodayDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const activeSlots = allowedScope ? allowedScope.slots : HOURLY_SLOTS;
  const activeShifts = allowedScope ? allowedScope.shifts : (['morning', 'afternoon'] as const);

  // Check shift reminders first (they have specific times like 13:50, 21:50)
  if (config.shiftEnabled && activeShifts.length > 0) {
    const allShiftChecks: { shift: ShiftType; timeStr: string; label: string }[] = [
      { shift: 'morning', timeStr: config.morningShiftTime, label: 'ca sáng' },
      { shift: 'afternoon', timeStr: config.afternoonShiftTime, label: 'ca chiều' }
    ];
    const shiftChecks = allShiftChecks.filter((item) => activeShifts.includes(item.shift));

    for (const item of shiftChecks) {
      const targetMin = parseTimeToMinutes(item.timeStr);
      if (targetMin === null) continue;
      if (nowMinutes >= targetMin && nowMinutes <= targetMin + 25) {
        const id = `${todayKey}_shift_${item.shift}`;
        if (!handledReminderIds.includes(id)) {
          const shiftCounts = shiftReports[item.shift] || createEmptyShiftCounters();
          const text = formatShiftReport({
            ...shiftCounts,
            shift: item.shift,
            dateStr: shiftMeta.dateStr || getTodayShortDate(now),
            storeCode: shiftMeta.storeCode
          });
          return {
            id,
            kind: 'shift',
            title: `Bạn ơi báo cáo giao ca ${item.label} đi!`,
            subtitle: `Khung ${item.timeStr} • Bấm sao chép để gửi báo cáo giao ca ngay`,
            shift: item.shift,
            reportText: text
          };
        }
      }
    }
  }

  // Check hourly slots active for today's shift
  if (config.hourlyEnabled && activeSlots.length > 0) {
    for (const slot of activeSlots) {
      const targetMin = slot * 60;
      if (nowMinutes >= targetMin && nowMinutes <= targetMin + 25) {
        const id = `${todayKey}_hourly_${slot}`;
        if (!handledReminderIds.includes(id)) {
          const slotCounts = hourlySlots[slot] || createEmptyHourlySlotCounts();
          const text = formatHourlyReport({
            slot,
            ...slotCounts
          });
          return {
            id,
            kind: 'hourly',
            title: `Bạn ơi báo cáo khung giờ ${slot}h đi!`,
            subtitle: `HTKT: ${slotCounts.htktCount} • Nhập cũ: ${slotCounts.tradeInSuccessCount}/${slotCounts.tradeInVisitCount}`,
            slot,
            reportText: text
          };
        }
      }
    }
  }

  return null;
}
