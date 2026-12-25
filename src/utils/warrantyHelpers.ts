import { WarrantyOrder, WarrantyStatus } from '../types';

export interface WarrantyStatusMeta {
  key: WarrantyStatus;
  step: number;
  shortLabel: string;
  colorPairLabel: string;
  description: string;
  col1Label: string;
  col2Label: string;
  col1SwatchClass: string;
  col2SwatchClass: string;
  rowHighlightClass: string;
  rowBorderClass: string;
  rowSurfaceClass: string;
  badgeClass: string;
  actionHint?: string;
}

export const WARRANTY_STATUS_LIST: WarrantyStatusMeta[] = [
  {
    key: 'received',
    step: 1,
    shortLabel: 'Vừa tiếp nhận',
    colorPairLabel: 'Hồng · Xanh dương',
    description: 'Sản phẩm vừa được tiếp nhận',
    col1Label: 'Hồng',
    col2Label: 'Xanh Dương',
    col1SwatchClass: 'bg-[#F472B6] border-[#DB2777]/40',
    col2SwatchClass: 'bg-[#2563EB] border-[#1D4ED8]/40',
    rowHighlightClass:
      'border-light-outline-variant/80 dark:border-white/[0.08] bg-light-surface/95 dark:bg-[#131924]',
    rowBorderClass: 'border-light-outline-variant/80 dark:border-white/[0.08]',
    rowSurfaceClass: 'bg-light-surface dark:bg-[#131924] hover:bg-light-background/80 dark:hover:bg-[#182030]',
    badgeClass:
      'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
  },
  {
    key: 'dispatching',
    step: 2,
    shortLabel: 'Điều phối chuyển đi BH',
    colorPairLabel: 'Hồng nhạt · Vàng đậm',
    description:
      'Sản phẩm đã ở Điều phối đang chuyển đi bảo hành tại Hãng hoặc Điện Thoại Vui',
    col1Label: 'Hồng Nhạt',
    col2Label: 'Vàng Đậm',
    col1SwatchClass: 'bg-[#FBCFE8] border-[#EC4899]/40',
    col2SwatchClass: 'bg-[#D97706] border-[#B45309]/40',
    rowHighlightClass:
      'border-light-outline-variant/80 dark:border-white/[0.08] bg-light-surface/95 dark:bg-[#131924]',
    rowBorderClass: 'border-light-outline-variant/80 dark:border-white/[0.08]',
    rowSurfaceClass: 'bg-light-surface dark:bg-[#131924] hover:bg-light-background/80 dark:hover:bg-[#182030]',
    badgeClass:
      'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25'
  },
  {
    key: 'repairing',
    step: 3,
    shortLabel: 'Đang BH / sửa tại Hãng, DTV',
    colorPairLabel: 'Vàng nhạt · Vàng đậm',
    description:
      'Sản phẩm đang ở trạng thái bảo hành hoặc sửa chữa tại hãng hoặc DTV',
    col1Label: 'Vàng Nhạt',
    col2Label: 'Vàng Đậm',
    col1SwatchClass: 'bg-[#FEF08A] border-[#CA8A04]/40',
    col2SwatchClass: 'bg-[#D97706] border-[#B45309]/40',
    rowHighlightClass:
      'border-light-outline-variant/80 dark:border-white/[0.08] bg-light-surface/95 dark:bg-[#131924]',
    rowBorderClass: 'border-light-outline-variant/80 dark:border-white/[0.08]',
    rowSurfaceClass: 'bg-light-surface dark:bg-[#131924] hover:bg-light-background/80 dark:hover:bg-[#182030]',
    badgeClass:
      'bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-500/25'
  },
  {
    key: 'returning',
    step: 4,
    shortLabel: 'BH xong · Đang chuyển về shop',
    colorPairLabel: 'Xanh da trời · Vàng đậm',
    description:
      'Sản phẩm đã được bảo hành xong Điều phối đang chuẩn bị chuyển về cho shop',
    col1Label: 'Xanh da trời',
    col2Label: 'Vàng đậm',
    col1SwatchClass: 'bg-[#67E8F9] border-[#0891B2]/40',
    col2SwatchClass: 'bg-[#D97706] border-[#B45309]/40',
    rowHighlightClass:
      'border-light-outline-variant/80 dark:border-white/[0.08] bg-light-surface/95 dark:bg-[#131924]',
    rowBorderClass: 'border-light-outline-variant/80 dark:border-white/[0.08]',
    rowSurfaceClass: 'bg-light-surface dark:bg-[#131924] hover:bg-light-background/80 dark:hover:bg-[#182030]',
    badgeClass:
      'bg-cyan-500/10 text-cyan-800 dark:text-cyan-200 border-cyan-500/25'
  },
  {
    key: 'at_shop',
    step: 5,
    shortLabel: 'Đã có tại shop',
    colorPairLabel: 'Xanh da trời · Xanh lá cây',
    description:
      'Sản phẩm đã có tại shop, KTM có thể gọi khách lên để nhận lại sản phẩm bảo hành',
    col1Label: 'Xanh da trời',
    col2Label: 'Xanh lá cây',
    col1SwatchClass: 'bg-[#67E8F9] border-[#0891B2]/40',
    col2SwatchClass: 'bg-[#22C55E] border-[#15803D]/40',
    rowHighlightClass:
      'border-emerald-500/30 dark:border-emerald-400/25 bg-light-surface/95 dark:bg-[#131924]',
    rowBorderClass: 'border-emerald-500/30 dark:border-emerald-400/25',
    rowSurfaceClass: 'bg-light-surface dark:bg-[#131924] hover:bg-light-background/80 dark:hover:bg-[#182030]',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    actionHint: 'Gọi khách lên nhận lại máy'
  },
  {
    key: 'returned_to_customer',
    step: 6,
    shortLabel: 'Đã trả khách · Thu ngân trả phiếu',
    colorPairLabel: 'Xanh da trời · Đỏ',
    description:
      'Sản phẩm đã trả cho khách hàng thu ngân tiến hành bấm trả phiếu để hoàn tất thủ tục trả sản phẩm bảo hành cho khách',
    col1Label: 'Xanh da trời',
    col2Label: 'Đỏ',
    col1SwatchClass: 'bg-[#67E8F9] border-[#0891B2]/40',
    col2SwatchClass: 'bg-[#EF4444] border-[#B91C1C]/40',
    rowHighlightClass:
      'border-light-outline-variant/60 dark:border-white/[0.06] bg-light-surface/75 dark:bg-[#111620] opacity-75',
    rowBorderClass: 'border-light-outline-variant/65 dark:border-white/[0.06]',
    rowSurfaceClass: 'bg-light-surface/80 dark:bg-[#111620] hover:bg-light-background/80 dark:hover:bg-[#161C29]',
    badgeClass:
      'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25',
    actionHint: 'Thu ngân bấm trả phiếu hoàn tất'
  }
];

export const WARRANTY_STATUS_MAP: Record<WarrantyStatus, WarrantyStatusMeta> =
  WARRANTY_STATUS_LIST.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<WarrantyStatus, WarrantyStatusMeta>
  );

export function isValidWarrantyStatus(value: unknown): value is WarrantyStatus {
  return (
    value === 'received' ||
    value === 'dispatching' ||
    value === 'repairing' ||
    value === 'returning' ||
    value === 'at_shop' ||
    value === 'returned_to_customer'
  );
}

/**
 * Formats a Date into the exact ERP format: DD/MM/YY HH:MM (e.g., 25/12/26 09:30)
 */
export function formatWarrantyDateTime(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${mi}`;
}

/**
 * Parses ERP/Vietnamese date strings like:
 * - "25/11/26 11:00"
 * - "17/01/27 20:35"
 * - "25/11/2026 11:00"
 * - "25/11/26"
 * - "2026-12-25 11:00"
 */
export function parseWarrantyDateTime(raw: string): Date | null {
  const cleaned = (raw || '').trim();
  if (!cleaned) return null;

  // DD/MM/YY or DD/MM/YYYY with optional HH:MM(:SS)
  const dmyMatch = cleaned.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    const hour = dmyMatch[4] ? Number(dmyMatch[4]) : 23;
    const minute = dmyMatch[5] ? Number(dmyMatch[5]) : 59;
    const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
    if (
      !Number.isNaN(dt.getTime()) &&
      dt.getFullYear() === year &&
      dt.getMonth() === month - 1 &&
      dt.getDate() === day
    ) {
      return dt;
    }
    return null;
  }

  // YYYY-MM-DD with optional HH:MM
  const isoMatch = cleaned.match(
    /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?$/
  );
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const hour = isoMatch[4] ? Number(isoMatch[4]) : 23;
    const minute = isoMatch[5] ? Number(isoMatch[5]) : 59;
    const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  return null;
}

export interface WarrantyUrgency {
  dueDateObj: Date | null;
  diffMs: number | null;
  diffDays: number | null;
  isOverdue: boolean;
  isDueToday: boolean;
  isDueSoon: boolean; // within 48h
  label: string;
  tone: 'overdue' | 'soon' | 'normal' | 'done';
}

export function getWarrantyUrgency(
  order: Pick<WarrantyOrder, 'dueAt' | 'status'>,
  now: Date = new Date()
): WarrantyUrgency {
  const dueDateObj = parseWarrantyDateTime(order.dueAt);

  if (order.status === 'returned_to_customer') {
    return {
      dueDateObj,
      diffMs: dueDateObj ? dueDateObj.getTime() - now.getTime() : null,
      diffDays: null,
      isOverdue: false,
      isDueToday: false,
      isDueSoon: false,
      label: 'Đã trả khách',
      tone: 'done'
    };
  }

  if (!dueDateObj) {
    return {
      dueDateObj: null,
      diffMs: null,
      diffDays: null,
      isOverdue: false,
      isDueToday: false,
      isDueSoon: false,
      label: order.dueAt || 'Chưa rõ hạn',
      tone: 'normal'
    };
  }

  const diffMs = dueDateObj.getTime() - now.getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dueDayStart = new Date(
    dueDateObj.getFullYear(),
    dueDateObj.getMonth(),
    dueDateObj.getDate()
  ).getTime();
  const diffDays = Math.round((dueDayStart - todayStart) / 86400000);

  if (diffMs < 0) {
    const overdueDays = Math.max(0, Math.abs(diffDays));
    const overdueHours = Math.max(1, Math.round(Math.abs(diffMs) / 3600000));
    return {
      dueDateObj,
      diffMs,
      diffDays,
      isOverdue: true,
      isDueToday: diffDays === 0,
      isDueSoon: false,
      label: overdueDays >= 1 ? `Quá hạn ${overdueDays} ngày` : `Quá hạn ${overdueHours} giờ`,
      tone: 'overdue'
    };
  }

  if (diffDays === 0) {
    const hh = String(dueDateObj.getHours()).padStart(2, '0');
    const mi = String(dueDateObj.getMinutes()).padStart(2, '0');
    return {
      dueDateObj,
      diffMs,
      diffDays: 0,
      isOverdue: false,
      isDueToday: true,
      isDueSoon: true,
      label: `Hạn hôm nay ${hh}:${mi}`,
      tone: 'soon'
    };
  }

  if (diffDays <= 3) {
    return {
      dueDateObj,
      diffMs,
      diffDays,
      isOverdue: false,
      isDueToday: false,
      isDueSoon: true,
      label: `Còn ${diffDays} ngày`,
      tone: 'soon'
    };
  }

  return {
    dueDateObj,
    diffMs,
    diffDays,
    isOverdue: false,
    isDueToday: false,
    isDueSoon: false,
    label: `Còn ${diffDays} ngày`,
    tone: 'normal'
  };
}

/**
 * Sorts warranty orders so the most urgent/actionable appear first:
 * 1. Active orders sorted by earliest dueAt (overdue first, then due soon, then later)
 * 2. Returned-to-customer orders at the bottom (most recently updated first)
 */
export function sortWarrantyOrders(
  orders: WarrantyOrder[],
  now: Date = new Date()
): WarrantyOrder[] {
  return [...orders].sort((a, b) => {
    const aDone = a.status === 'returned_to_customer' ? 1 : 0;
    const bDone = b.status === 'returned_to_customer' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    if (aDone === 1) {
      // Returned tickets: latest updated/received first
      const aTime = Date.parse(a.updatedAt || '') || parseWarrantyDateTime(a.receivedAt)?.getTime() || 0;
      const bTime = Date.parse(b.updatedAt || '') || parseWarrantyDateTime(b.receivedAt)?.getTime() || 0;
      return bTime - aTime;
    }

    // Prioritize overdue, then "at_shop" uncontacted (Chưa LH), then "at_shop" contacted (Đã LH), then others
    const aUrg = getWarrantyUrgency(a, now);
    const bUrg = getWarrantyUrgency(b, now);
    const aScore = aUrg.isOverdue
      ? 0
      : a.status === 'at_shop'
      ? a.customerContacted
        ? 2
        : 1
      : 3;
    const bScore = bUrg.isOverdue
      ? 0
      : b.status === 'at_shop'
      ? b.customerContacted
        ? 2
        : 1
      : 3;
    if (aScore !== bScore) return aScore - bScore;

    const aDue = aUrg.dueDateObj?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const bDue = bUrg.dueDateObj?.getTime() ?? Number.MAX_SAFE_INTEGER;
    if (aDue !== bDue) return aDue - bDue;

    return a.soCode.localeCompare(b.soCode);
  });
}

// =============================================================================
// HTML Color Classification (for direct Excel / Google Sheets / ERP copy-paste)
// =============================================================================

type DetectedCellColor =
  | 'none'
  | 'pink'
  | 'light_pink'
  | 'light_yellow'
  | 'dark_yellow'
  | 'sky_blue'
  | 'blue'
  | 'green'
  | 'red';

function parseCssColorToRgb(raw: string | null | undefined): [number, number, number] | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none' || s === 'initial' || s === 'inherit' || s === 'white') {
    return null;
  }

  // Named colors commonly produced by Excel/Sheets
  const named: Record<string, [number, number, number]> = {
    aqua: [0, 255, 255],
    cyan: [0, 255, 255],
    lightcyan: [224, 255, 255],
    skyblue: [135, 206, 235],
    deepskyblue: [0, 191, 255],
    blue: [0, 0, 255],
    yellow: [255, 255, 0],
    lightyellow: [255, 255, 224],
    gold: [255, 215, 0],
    orange: [255, 165, 0],
    pink: [255, 192, 203],
    lightpink: [255, 182, 193],
    hotpink: [255, 105, 180],
    green: [0, 128, 0],
    lime: [0, 255, 0],
    lightgreen: [144, 238, 144],
    red: [255, 0, 0]
  };
  if (named[s]) return named[s];

  const rgbMatch = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgbMatch) {
    const alpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    if (alpha < 0.08) return null;
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }

  const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16)
      ];
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16)
    ];
  }
  return null;
}

function classifyCellRgb(rgb: [number, number, number] | null): DetectedCellColor {
  if (!rgb) return 'none';
  const [r, g, b] = rgb;

  // Ignore near-white or neutral gray backgrounds
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 22) return 'none';

  // Sky blue / Cyan (like #ccffff, #b3f0ff, #00ffff, #99ecff)
  if (b >= 180 && g >= 180 && r < 210 && g - r >= 25 && b - r >= 25) {
    return 'sky_blue';
  }
  // Strong Blue (Xanh dương)
  if (b >= 150 && b > r + 40 && b > g + 20) {
    return 'blue';
  }
  // Green (Xanh lá cây)
  if (g >= 130 && g > r + 25 && g > b + 20) {
    return 'green';
  }
  // Yellow family (Vàng nhạt vs Vàng đậm / cam vàng)
  if (r >= 200 && g >= 140 && b <= 205 && r - b >= 35 && g - b >= 25) {
    // Pale/light yellow (e.g. #ffffb3, #ffffcc, #fef08a): high green & moderate-high blue or very bright
    if (g >= 225 && b >= 120) return 'light_yellow';
    if (g >= 235 && r >= 245 && b < 120) return 'light_yellow';
    return 'dark_yellow';
  }
  // Red (Đỏ đậm / tươi)
  if (r >= 180 && g < 110 && b < 110) {
    return 'red';
  }
  // Pink family (Hồng vs Hồng nhạt)
  if (r >= 200 && b >= 120 && r >= g + 20) {
    if (g >= 190 && b >= 190) return 'light_pink';
    return 'pink';
  }

  return 'none';
}

function inferStatusFromColors(colors: DetectedCellColor[]): {
  status: WarrantyStatus;
  confidence: 'detected' | 'default';
} {
  const meaningful = colors.filter((c): c is Exclude<DetectedCellColor, 'none'> => c !== 'none');
  if (meaningful.length === 0) {
    return { status: 'repairing', confidence: 'default' };
  }

  const has = (c: Exclude<DetectedCellColor, 'none'>) => meaningful.includes(c);

  // Exact 2-color pairs from the official CellphoneS warranty color guide
  if (has('sky_blue') && has('red')) {
    return { status: 'returned_to_customer', confidence: 'detected' };
  }
  if (has('sky_blue') && has('green')) {
    return { status: 'at_shop', confidence: 'detected' };
  }
  if (has('sky_blue') && has('dark_yellow')) {
    return { status: 'returning', confidence: 'detected' };
  }
  if (has('light_yellow') && has('dark_yellow')) {
    return { status: 'repairing', confidence: 'detected' };
  }
  if (has('light_pink') && has('dark_yellow')) {
    return { status: 'dispatching', confidence: 'detected' };
  }
  if ((has('pink') || has('light_pink')) && has('blue')) {
    return { status: 'received', confidence: 'detected' };
  }

  // Partial 1-column color hints (like Image 1 where only columns 1 & 3 are copied)
  if (has('red')) return { status: 'returned_to_customer', confidence: 'detected' };
  if (has('green')) return { status: 'at_shop', confidence: 'detected' };
  if (has('sky_blue')) return { status: 'returning', confidence: 'detected' };
  if (has('light_yellow')) return { status: 'repairing', confidence: 'detected' };
  if (has('light_pink')) return { status: 'dispatching', confidence: 'detected' };
  if (has('pink') || has('blue')) return { status: 'received', confidence: 'detected' };
  if (has('dark_yellow')) return { status: 'repairing', confidence: 'detected' };

  return { status: 'repairing', confidence: 'default' };
}

export interface ParsedWarrantyCandidate {
  soCode: string;
  receivedAt: string;
  dueAt: string;
  status: WarrantyStatus;
  colorDetected: boolean;
  note?: string;
}

const DATE_TIME_REGEX =
  /\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?\b/g;
const SO_CODE_REGEX = /\b(?:SO|BH|SC|DV|WT)[.\-_][A-Z0-9.\-_]{4,}\b/i;

function extractCandidateFromCells(
  cells: string[],
  colors: DetectedCellColor[] = [],
  fallbackStatus: WarrantyStatus = 'repairing'
): ParsedWarrantyCandidate | null {
  const joined = cells.map((c) => c.trim()).filter(Boolean).join('   ');
  if (!joined) return null;

  // Find SO code (e.g. SO.679VX.26.11.000012)
  const soMatch = joined.match(SO_CODE_REGEX);
  let soCode = soMatch ? soMatch[0].trim().toUpperCase() : '';

  // Collect date-time tokens across cells
  const dates: string[] = [];
  for (const cell of cells) {
    const found = cell.match(DATE_TIME_REGEX);
    if (found) {
      for (const dt of found) {
        dates.push(dt.trim().replace(/\s+/g, ' '));
      }
    }
  }

  // Fallback: if 3 columns and no standard SO. prefix, accept col 3 as code if col 1 & 2 are valid dates
  if (!soCode && cells.length >= 3 && dates.length >= 2) {
    const third = cells[2].trim();
    if (third.length >= 4 && !DATE_TIME_REGEX.test(third)) {
      soCode = third.toUpperCase();
    }
  }

  if (!soCode) return null;

  const receivedAt = dates[0] || formatWarrantyDateTime(new Date());
  const dueAt = dates[1] || dates[0] || formatWarrantyDateTime(new Date());

  const inferred = inferStatusFromColors(colors);
  const status = inferred.confidence === 'detected' ? inferred.status : fallbackStatus;

  return {
    soCode: soCode.slice(0, 60),
    receivedAt: receivedAt.slice(0, 30),
    dueAt: dueAt.slice(0, 30),
    status,
    colorDetected: inferred.confidence === 'detected'
  };
}

/**
 * Parses pasted warranty orders from ERP/Excel/Google Sheets.
 * Supports both HTML tables (auto-detecting cell background colors!) and plain text.
 */
export function parsePastedWarrantyTable(
  plainText: string,
  htmlText?: string,
  defaultStatus: WarrantyStatus = 'repairing'
): ParsedWarrantyCandidate[] {
  const bySoCode = new Map<string, ParsedWarrantyCandidate>();

  // 1. Try HTML table parsing first so we can capture cell background colors
  if (htmlText && typeof DOMParser !== 'undefined' && /<tr[\s>]/i.test(htmlText)) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');
      const rows = Array.from(doc.querySelectorAll('tr'));
      for (const row of rows) {
        const cellEls = Array.from(row.querySelectorAll('td, th'));
        if (cellEls.length === 0) continue;
        const cellTexts = cellEls.map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim());
        const colors: DetectedCellColor[] = [];

        const rowBg = row.getAttribute('bgcolor') || (row as HTMLElement).style?.backgroundColor;
        const rowColor = classifyCellRgb(parseCssColorToRgb(rowBg));
        if (rowColor !== 'none') colors.push(rowColor);

        for (const el of cellEls) {
          const htmlEl = el as HTMLElement;
          const bg =
            htmlEl.style?.backgroundColor ||
            htmlEl.style?.background ||
            el.getAttribute('bgcolor') ||
            '';
          const classified = classifyCellRgb(parseCssColorToRgb(bg));
          if (classified !== 'none') colors.push(classified);
        }

        const candidate = extractCandidateFromCells(cellTexts, colors, defaultStatus);
        if (candidate) {
          bySoCode.set(candidate.soCode, candidate);
        }
      }
    } catch {
      // Fall through to plain text parser
    }
  }

  if (bySoCode.size > 0) {
    return Array.from(bySoCode.values());
  }

  // 2. Plain text parsing (tab-separated, pipe-separated, or space-separated lines)
  const lines = (plainText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const parts = line.includes('\t')
      ? line.split('\t')
      : line.includes('|')
      ? line.split('|')
      : [line];
    const candidate = extractCandidateFromCells(parts, [], defaultStatus);
    if (candidate) {
      bySoCode.set(candidate.soCode, candidate);
    }
  }

  // 3. Fallback: vertical 3-line block paste (line1 = receivedAt, line2 = dueAt, line3 = SO code)
  if (bySoCode.size === 0 && lines.length >= 2) {
    for (let i = 0; i < lines.length; i++) {
      if (SO_CODE_REGEX.test(lines[i])) {
        const windowCells = [lines[i - 2] || '', lines[i - 1] || '', lines[i]];
        const candidate = extractCandidateFromCells(windowCells, [], defaultStatus);
        if (candidate) {
          bySoCode.set(candidate.soCode, candidate);
        }
      }
    }
  }

  return Array.from(bySoCode.values());
}

/**
 * Formats a list of warranty orders for quick clipboard copy (e.g., Zalo report / shift handover)
 */
export function formatWarrantyListForCopy(orders: WarrantyOrder[]): string {
  if (orders.length === 0) return '';
  const now = new Date();
  const lines = orders.map((order, idx) => {
    const meta = WARRANTY_STATUS_MAP[order.status] || WARRANTY_STATUS_MAP.repairing;
    const urg = getWarrantyUrgency(order, now);
    const extra = [order.deviceName, order.customerInfo, order.note].filter(Boolean).join(' · ');
    const contactTag =
      order.status === 'at_shop'
        ? order.customerContacted
          ? ' [Đã LH]'
          : ' [Chưa LH]'
        : '';
    return `${idx + 1}. ${order.soCode} | Nhận: ${order.receivedAt} | Hẹn: ${order.dueAt} (${urg.label}) | ${meta.shortLabel}${contactTag}${
      extra ? ` — ${extra}` : ''
    }`;
  });
  return `Danh sách phiếu bảo hành (${orders.length} phiếu):\n${lines.join('\n')}`;
}
