/**
 * Astronomically accurate Vietnamese Lunar Calendar (UTC+7) & Vietnamese Solar/Lunar Holidays.
 * Based on the standard Ho Ngoc Duc / Jean Meeus algorithm for Vietnam timezone (+7).
 */

export interface LunarDateInfo {
  day: number;
  month: number;
  year: number;
  isLeap: boolean;
  canChiYear: string;
  /** Compact cell label: "1/12" (or "1/6N" for leap) on day 1, otherwise lunar day number "15" */
  shortLabel: string;
  /** Standard short date e.g. "14/11 ÂL" or "01/06N ÂL" */
  compactDateLabel: string;
  /** Full readable Vietnamese lunar string e.g. "Mùng 1 tháng 12 ÂL (Bính Ngọ)" */
  fullLabel: string;
  isSpecialMoonDay: boolean; // Mùng 1 or Rằm (15)
}

export interface VietnameseHoliday {
  id: string;
  name: string;
  shortName: string;
  calendar: 'solar' | 'lunar';
  isPublicHoliday: boolean;
  dateObj: Date;
  isoKey: string;
  lunar: LunarDateInfo;
}

const PI = Math.PI;

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'] as const;
const CHI = [
  'Tý',
  'Sửu',
  'Dần',
  'Mão',
  'Thìn',
  'Tỵ',
  'Ngọ',
  'Mùi',
  'Thân',
  'Dậu',
  'Tuất',
  'Hợi'
] as const;

export function getCanChiYear(lunarYear: number): string {
  const canIdx = (((lunarYear + 6) % 10) + 10) % 10;
  const chiIdx = (((lunarYear + 8) % 12) + 12) % 12;
  return `${CAN[canIdx]} ${CHI[chiIdx]}`;
}

function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}

function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 =
    (0.1734 - 0.000393 * T) * Math.sin(M * dr) +
    0.0021 * Math.sin(2 * dr * M) -
    0.4068 * Math.sin(Mpr * dr) +
    0.0161 * Math.sin(dr * 2 * Mpr) -
    0.0004 * Math.sin(dr * 3 * Mpr) +
    0.0104 * Math.sin(dr * 2 * F) -
    0.0051 * Math.sin(dr * (M + Mpr)) -
    0.0074 * Math.sin(dr * (M - Mpr)) +
    0.0004 * Math.sin(dr * (2 * F + M)) -
    0.0004 * Math.sin(dr * (2 * F - M)) -
    0.0006 * Math.sin(dr * (2 * F + Mpr)) +
    0.001 * Math.sin(dr * (2 * F - Mpr)) +
    0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L = L - PI * 2 * Math.floor(L / (PI * 2));
  return Math.floor((L / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

const lunarCache = new Map<string, LunarDateInfo>();

/**
 * Converts a solar calendar date to Vietnamese Lunar date (UTC+7).
 */
export function solarToLunar(
  dd: number,
  mm: number,
  yy: number,
  timeZone = 7
): LunarDateInfo {
  const cacheKey = `${yy}-${mm}-${dd}-${timeZone}`;
  const cached = lunarCache.get(cacheKey);
  if (cached) return cached;

  const dayNumber = jdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }

  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }

  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;

  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }

  const canChiYear = getCanChiYear(lunarYear);
  const leapSuffix = lunarLeap ? 'N' : '';
  const shortLabel =
    lunarDay === 1 ? `1/${lunarMonth}${leapSuffix}` : String(lunarDay);
  const compactDateLabel = `${String(lunarDay).padStart(2, '0')}/${String(lunarMonth).padStart(
    2,
    '0'
  )}${leapSuffix} ÂL`;
  const dayPrefix = lunarDay <= 10 ? `Mùng ${lunarDay}` : `Ngày ${lunarDay}`;
  const monthText = lunarLeap ? `tháng ${lunarMonth} nhuận` : `tháng ${lunarMonth}`;
  const fullLabel = `${dayPrefix} ${monthText} ÂL (${canChiYear})`;

  const info: LunarDateInfo = {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    isLeap: lunarLeap,
    canChiYear,
    shortLabel,
    compactDateLabel,
    fullLabel,
    isSpecialMoonDay: lunarDay === 1 || lunarDay === 15
  };

  if (lunarCache.size > 1500) {
    lunarCache.clear();
  }
  lunarCache.set(cacheKey, info);
  return info;
}

export function getLunarDateFromDate(dateObj: Date): LunarDateInfo {
  return solarToLunar(dateObj.getDate(), dateObj.getMonth() + 1, dateObj.getFullYear(), 7);
}

interface HolidayRule {
  day: number;
  month: number;
  name: string;
  shortName: string;
  isPublicHoliday: boolean;
}

const SOLAR_HOLIDAY_RULES: HolidayRule[] = [
  { day: 1, month: 1, name: 'Tết Dương lịch', shortName: 'Tết DL', isPublicHoliday: true },
  { day: 14, month: 2, name: 'Lễ Tình nhân (Valentine)', shortName: 'Valentine', isPublicHoliday: false },
  { day: 27, month: 2, name: 'Ngày Thầy thuốc Việt Nam', shortName: 'Thầy thuốc VN', isPublicHoliday: false },
  { day: 8, month: 3, name: 'Quốc tế Phụ nữ 8/3', shortName: 'Q.tế Phụ nữ', isPublicHoliday: false },
  { day: 26, month: 3, name: 'Ngày thành lập Đoàn TNCS HCM', shortName: 'Thành lập Đoàn', isPublicHoliday: false },
  { day: 30, month: 4, name: 'Ngày Giải phóng miền Nam', shortName: '30/4', isPublicHoliday: true },
  { day: 1, month: 5, name: 'Quốc tế Lao động 1/5', shortName: '1/5', isPublicHoliday: true },
  { day: 1, month: 6, name: 'Quốc tế Thiếu nhi 1/6', shortName: 'Thiếu nhi', isPublicHoliday: false },
  { day: 28, month: 6, name: 'Ngày Gia đình Việt Nam', shortName: 'Gia đình VN', isPublicHoliday: false },
  { day: 27, month: 7, name: 'Ngày Thương binh Liệt sĩ', shortName: '27/7', isPublicHoliday: false },
  { day: 19, month: 8, name: 'Cách mạng Tháng Tám', shortName: 'CM Tháng 8', isPublicHoliday: false },
  { day: 2, month: 9, name: 'Quốc khánh Việt Nam 2/9', shortName: 'Quốc khánh', isPublicHoliday: true },
  { day: 10, month: 10, name: 'Ngày Giải phóng Thủ đô', shortName: 'GP Thủ đô', isPublicHoliday: false },
  { day: 13, month: 10, name: 'Ngày Doanh nhân Việt Nam', shortName: 'Doanh nhân', isPublicHoliday: false },
  { day: 20, month: 10, name: 'Ngày Phụ nữ Việt Nam 20/10', shortName: 'Phụ nữ VN', isPublicHoliday: false },
  { day: 31, month: 10, name: 'Lễ hội Halloween', shortName: 'Halloween', isPublicHoliday: false },
  { day: 20, month: 11, name: 'Ngày Nhà giáo Việt Nam 20/11', shortName: 'Nhà giáo VN', isPublicHoliday: false },
  { day: 22, month: 12, name: 'Ngày thành lập QĐND Việt Nam', shortName: 'QĐND VN', isPublicHoliday: false },
  { day: 24, month: 12, name: 'Đêm Giáng sinh (Noel)', shortName: 'Đêm Noel', isPublicHoliday: false },
  { day: 25, month: 12, name: 'Lễ Giáng sinh (Noel)', shortName: 'Giáng sinh', isPublicHoliday: false }
];

const LUNAR_HOLIDAY_RULES: HolidayRule[] = [
  { day: 1, month: 1, name: 'Mùng 1 Tết Nguyên Đán', shortName: 'Mùng 1 Tết', isPublicHoliday: true },
  { day: 2, month: 1, name: 'Mùng 2 Tết Nguyên Đán', shortName: 'Mùng 2 Tết', isPublicHoliday: true },
  { day: 3, month: 1, name: 'Mùng 3 Tết Nguyên Đán', shortName: 'Mùng 3 Tết', isPublicHoliday: true },
  { day: 15, month: 1, name: 'Tết Nguyên Tiêu (Rằm tháng Giêng)', shortName: 'Rằm T.Giêng', isPublicHoliday: false },
  { day: 3, month: 3, name: 'Tết Hàn Thực', shortName: 'Hàn Thực', isPublicHoliday: false },
  { day: 10, month: 3, name: 'Giỗ Tổ Hùng Vương', shortName: 'Giỗ Tổ HV', isPublicHoliday: true },
  { day: 15, month: 4, name: 'Lễ Phật Đản', shortName: 'Phật Đản', isPublicHoliday: false },
  { day: 5, month: 5, name: 'Tết Đoan Ngọ', shortName: 'Đoan Ngọ', isPublicHoliday: false },
  { day: 7, month: 7, name: 'Lễ Thất Tịch', shortName: 'Thất Tịch', isPublicHoliday: false },
  { day: 15, month: 7, name: 'Lễ Vu Lan (Rằm tháng 7)', shortName: 'Vu Lan', isPublicHoliday: false },
  { day: 15, month: 8, name: 'Tết Trung Thu', shortName: 'Trung Thu', isPublicHoliday: false },
  { day: 9, month: 9, name: 'Tết Trùng Cửu', shortName: 'Trùng Cửu', isPublicHoliday: false },
  { day: 10, month: 10, name: 'Tết Cơm Mới', shortName: 'Cơm Mới', isPublicHoliday: false },
  { day: 23, month: 12, name: 'Ông Công Ông Táo', shortName: 'Ông Táo', isPublicHoliday: false }
];

function toIsoKey(dateObj: Date): string {
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(
    dateObj.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Returns all Vietnamese solar & lunar holidays occurring on the given solar Date.
 * Automatically detects Giao thừa (29/12 or 30/12 ÂL depending on month length).
 */
export function getVietnameseHolidaysForDate(
  dateObj: Date,
  precomputedLunar?: LunarDateInfo
): VietnameseHoliday[] {
  const lunar = precomputedLunar || getLunarDateFromDate(dateObj);
  const d = dateObj.getDate();
  const m = dateObj.getMonth() + 1;
  const isoKey = toIsoKey(dateObj);
  const result: VietnameseHoliday[] = [];

  for (const rule of SOLAR_HOLIDAY_RULES) {
    if (rule.day === d && rule.month === m) {
      result.push({
        id: `solar_${rule.month}_${rule.day}_${isoKey}`,
        name: rule.name,
        shortName: rule.shortName,
        calendar: 'solar',
        isPublicHoliday: rule.isPublicHoliday,
        dateObj,
        isoKey,
        lunar
      });
    }
  }

  if (!lunar.isLeap) {
    for (const rule of LUNAR_HOLIDAY_RULES) {
      if (rule.day === lunar.day && rule.month === lunar.month) {
        result.push({
          id: `lunar_${rule.month}_${rule.day}_${isoKey}`,
          name: rule.name,
          shortName: rule.shortName,
          calendar: 'lunar',
          isPublicHoliday: rule.isPublicHoliday,
          dateObj,
          isoKey,
          lunar
        });
      }
    }

    // Giao thừa (last day of lunar month 12 — either 29/12 or 30/12 ÂL)
    if (lunar.month === 12 && (lunar.day === 29 || lunar.day === 30)) {
      const tomorrow = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + 1);
      const tomorrowLunar = getLunarDateFromDate(tomorrow);
      if (tomorrowLunar.month === 1 && tomorrowLunar.day === 1) {
        result.push({
          id: `lunar_eve_${isoKey}`,
          name: `Giao thừa (${lunar.day} Tết)`,
          shortName: 'Giao thừa',
          calendar: 'lunar',
          isPublicHoliday: true,
          dateObj,
          isoKey,
          lunar
        });
      }
    }
  }

  return result;
}

/**
 * Lists all Vietnamese holidays in a specific solar month (monthIndex is 0-indexed).
 */
export function getVietnameseHolidaysInMonth(
  year: number,
  monthIndex: number
): VietnameseHoliday[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const list: VietnameseHoliday[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIndex, day);
    const holidays = getVietnameseHolidaysForDate(dt);
    if (holidays.length > 0) {
      list.push(...holidays);
    }
  }
  return list;
}

/**
 * Returns upcoming Vietnamese holidays within the next `daysAhead` days (inclusive of today).
 */
export function getUpcomingVietnameseHolidays(
  fromDate: Date = new Date(),
  daysAhead = 45
): Array<VietnameseHoliday & { diffDays: number }> {
  const base = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const results: Array<VietnameseHoliday & { diffDays: number }> = [];
  for (let i = 0; i <= daysAhead; i++) {
    const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const holidays = getVietnameseHolidaysForDate(dt);
    for (const h of holidays) {
      results.push({ ...h, diffDays: i });
    }
  }
  return results;
}
