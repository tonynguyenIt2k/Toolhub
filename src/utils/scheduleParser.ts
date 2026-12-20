import { ScheduleEntry, ShiftCategory } from '../types';

export interface ParsedScheduleItem {
  dayLabel: string;
  dateStr: string;
  weekdayKey: string;
  shiftName: string;
  shiftType: ShiftCategory;
  timeRange: string;
  note: string;
  sortOrder: number;
}

export interface ParsedEmployeeRow {
  employeeName: string;
  entries: ParsedScheduleItem[];
}

export interface ScheduleParseResult {
  entries: ParsedScheduleItem[];
  employeeRows?: ParsedEmployeeRow[];
  detectedFormat: 'tsv-table' | 'blocks' | 'lines' | 'inline' | 'empty';
}

export const WEEKDAY_ORDER: Record<string, number> = {
  T2: 0,
  T3: 1,
  T4: 2,
  T5: 3,
  T6: 4,
  T7: 5,
  CN: 6
};

export const WEEKDAY_DISPLAY: Record<string, string> = {
  T2: 'Thứ 2',
  T3: 'Thứ 3',
  T4: 'Thứ 4',
  T5: 'Thứ 5',
  T6: 'Thứ 6',
  T7: 'Thứ 7',
  CN: 'CN'
};

export const SHIFT_TYPE_LABELS: Record<ShiftCategory, string> = {
  morning: 'Ca sáng',
  afternoon: 'Ca chiều',
  full: 'Full ca',
  off: 'Nghỉ (OFF)',
  other: 'Ca khác'
};

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function getWeekdayKeyFromDate(date: Date): string {
  const day = date.getDay(); // 0 = Sunday
  if (day === 0) return 'CN';
  return `T${day + 1}`;
}

export function normalizeDateStr(raw: string): string {
  const m = raw.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*\d{2,4})?/);
  if (!m) return '';
  const dd = String(Number(m[1])).padStart(2, '0');
  const mm = String(Number(m[2])).padStart(2, '0');
  const dNum = Number(m[1]);
  const mNum = Number(m[2]);
  if (dNum < 1 || dNum > 31 || mNum < 1 || mNum > 12) return '';
  return `${dd}/${mm}`;
}

export function extractWeekdayKey(text: string): string {
  const plain = stripAccents(text).toLowerCase();
  if (/\b(chu\s*nhat|cn|sun|sunday)\b/.test(plain)) return 'CN';
  const thuMatch = plain.match(/\b(?:thu\s*|t)([2-7])\b/);
  if (thuMatch) return `T${thuMatch[1]}`;
  if (/\b(mon|monday)\b/.test(plain)) return 'T2';
  if (/\b(tue|tuesday)\b/.test(plain)) return 'T3';
  if (/\b(wed|wednesday)\b/.test(plain)) return 'T4';
  if (/\b(thu|thursday)\b/.test(plain)) return 'T5';
  if (/\b(fri|friday)\b/.test(plain)) return 'T6';
  if (/\b(sat|saturday)\b/.test(plain)) return 'T7';
  return '';
}

const TIME_RANGE_REGEX =
  /(\d{1,2}(?::\d{2}|[hg]\d{0,2}))\s*(?:-|–|—|~|đến|den|to)\s*(\d{1,2}(?::\d{2}|[hg]\d{0,2}))/i;

function extractTimeRange(text: string): { timeRange: string; rest: string } {
  const match = text.match(TIME_RANGE_REGEX);
  if (!match) {
    return { timeRange: '', rest: text };
  }
  const cleanStart = match[1].replace(/g/i, 'h');
  const cleanEnd = match[2].replace(/g/i, 'h');
  const timeRange = `${cleanStart} - ${cleanEnd}`.slice(0, 60);
  // Also strip empty parens left behind when time was inside "(8h - 15h)"
  const rest = text
    .replace(match[0], ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { timeRange, rest };
}

function inferShiftTypeFromTimeRange(timeRange: string): ShiftCategory | null {
  if (!timeRange) return null;
  const startMatch = timeRange.match(/^(\d{1,2})/);
  const endMatch = timeRange.match(/-\s*(\d{1,2})/);
  if (!startMatch) return null;
  const startH = Number(startMatch[1]);
  const endH = endMatch ? Number(endMatch[1]) : 0;
  if (startH <= 10 && endH >= 19) return 'full';
  if (startH >= 12) return 'afternoon';
  if (startH >= 5 && startH < 12) return 'morning';
  return null;
}

function cleanShiftText(raw: string): string {
  return raw
    .replace(/^[\s:–—\-|•*]+/, '')
    .replace(/\b(ca)\s+\1\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyShift(rawShiftText: string, explicitTimeRange = '', extraNotes: string[] = []): {
  shiftName: string;
  shiftType: ShiftCategory;
  timeRange: string;
  note: string;
} {
  let cleaned = cleanShiftText(rawShiftText);

  // Extract parenthetical note if it is not a time range or date
  let note = '';
  const parenMatches = cleaned.match(/\(([^)]+)\)/g);
  if (parenMatches) {
    for (const pm of parenMatches) {
      const inner = pm.slice(1, -1).trim();
      const isTime = TIME_RANGE_REGEX.test(inner);
      const isDate = /^\d{1,2}[/-]\d{1,2}/.test(inner);
      if (!isTime && !isDate && inner.length > 0) {
        note = note ? `${note}, ${inner}` : inner;
        cleaned = cleaned.replace(pm, ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }

  const { timeRange: inlineTime, rest } = extractTimeRange(cleaned);
  // Prefer explicit HH:MM - HH:MM timeRange if provided
  const timeRange = explicitTimeRange || inlineTime;
  const core = cleanShiftText(rest).replace(/^[\s:–—\-|,]+|[\s:–—\-|,]+$/g, '').trim();
  const plain = stripAccents(core).toLowerCase();
  const baseNotes = [note, ...extraNotes.map((n) => n.trim())].filter(Boolean);

  if (!core && !timeRange) {
    return {
      shiftName: 'Nghỉ (OFF)',
      shiftType: 'off',
      timeRange: '',
      note: baseNotes.join(' • ').slice(0, 200)
    };
  }

  // OFF / Nghỉ
  if (
    /^(off|nghi|nghi phep|phep|nghi bu|nghi le|nghi tuan|ngay nghi|khong co ca|x|n|0|-|--|khong lam)$/.test(
      plain
    ) ||
    /\b(off|nghi phep|nghi bu|nghi tuan|nghi le|ngay nghi|khong co ca|nghi)\b/.test(plain)
  ) {
    const label =
      core.length > 3 && !/^off$/i.test(core) && !/^nghi$/i.test(plain)
        ? core.slice(0, 80)
        : 'Nghỉ (OFF)';
    return {
      shiftName: label,
      shiftType: 'off',
      timeRange,
      note: baseNotes.join(' • ').slice(0, 200)
    };
  }

  // Full / Cả ngày / S+C
  if (
    /^(f|full|full\s*ca|ca\s*full|ca\s*ngay|all|sc|s\s*\+\s*c|s\/c|sang\s*\+?\s*chieu)$/.test(
      plain
    ) ||
    /\b(full|ca ngay|s\+c|sang\s*\+\s*chieu|sang\s*chieu)\b/.test(plain)
  ) {
    const extra = core
      .replace(/\b(full\s*ca|ca\s*full|full|cả\s*ngày|ca\s*ngay|s\s*\+\s*c)\b/gi, '')
      .trim();
    const combinedNote = [...baseNotes, extra].filter(Boolean).join(' • ').slice(0, 200);
    return { shiftName: 'Full ca', shiftType: 'full', timeRange, note: combinedNote };
  }

  // Ca sáng
  if (
    /^(s|s\d|ca\s*s|ca\s*sang|sang|ca\s*1|c1|morning)$/.test(plain) ||
    /\b(ca\s*sang|sang|ca\s*1|morning)\b/.test(plain)
  ) {
    const codeSuffix = /^s\d$/i.test(core) ? ` (${core.toUpperCase()})` : '';
    const extra = core
      .replace(/^(s\d?|ca\s*sáng|ca\s*sang|sáng|sang|ca\s*1|c1|morning)\b/i, '')
      .replace(/^[\s\-–:|,]+/, '')
      .trim();
    const combinedNote = [...baseNotes, extra].filter(Boolean).join(' • ').slice(0, 200);
    return {
      shiftName: `Ca sáng${codeSuffix}`,
      shiftType: 'morning',
      timeRange,
      note: combinedNote
    };
  }

  // Ca chiều / tối
  if (
    /^(c|c\d|ca\s*c|ca\s*chieu|chieu|ca\s*2|c2|ca\s*toi|toi|afternoon|evening)$/.test(plain) ||
    /\b(ca\s*chieu|chieu|ca\s*2|ca\s*toi|afternoon)\b/.test(plain)
  ) {
    const isEvening = /\btoi\b/.test(plain);
    const codeSuffix = /^c\d$/i.test(core) && !/^c2$/i.test(core) ? ` (${core.toUpperCase()})` : '';
    const extra = core
      .replace(
        /^(c\d?|ca\s*chiều|ca\s*chieu|chiều|chieu|ca\s*2|ca\s*tối|ca\s*toi|tối|toi|afternoon|evening)\b/i,
        ''
      )
      .replace(/^[\s\-–:|,]+/, '')
      .trim();
    const combinedNote = [...baseNotes, extra].filter(Boolean).join(' • ').slice(0, 200);
    return {
      shiftName: `${isEvening ? 'Ca tối' : 'Ca chiều'}${codeSuffix}`,
      shiftType: 'afternoon',
      timeRange,
      note: combinedNote
    };
  }

  // Ca gãy / Hành chính
  if (/^(g|ca\s*gay|gay)$/.test(plain)) {
    return {
      shiftName: 'Ca gãy',
      shiftType: 'other',
      timeRange,
      note: baseNotes.join(' • ').slice(0, 200)
    };
  }
  if (/^(hc|hanh\s*chinh|ca\s*hc)$/.test(plain)) {
    return {
      shiftName: 'Hành chính',
      shiftType: 'other',
      timeRange,
      note: baseNotes.join(' • ').slice(0, 200)
    };
  }

  // Custom shift names (e.g., "Ca 7 CPS", "Ca 8 CPS") or time-only entries:
  // Infer morning/afternoon/full color & badge from the time range!
  const inferredFromTime = inferShiftTypeFromTimeRange(timeRange);
  if (!core && timeRange) {
    const inferredType = inferredFromTime || 'other';
    return {
      shiftName: SHIFT_TYPE_LABELS[inferredType],
      shiftType: inferredType,
      timeRange,
      note: baseNotes.join(' • ').slice(0, 200)
    };
  }

  return {
    shiftName: core.slice(0, 80),
    shiftType: inferredFromTime || 'other',
    timeRange,
    note: baseNotes.join(' • ').slice(0, 200)
  };
}

function buildDayLabel(weekdayKey: string, dateStr: string, fallback: string): string {
  if (weekdayKey && dateStr) {
    return `${WEEKDAY_DISPLAY[weekdayKey] || weekdayKey} (${dateStr})`.slice(0, 60);
  }
  if (weekdayKey) {
    return (WEEKDAY_DISPLAY[weekdayKey] || weekdayKey).slice(0, 60);
  }
  if (dateStr) {
    return `Ngày ${dateStr}`.slice(0, 60);
  }
  return fallback.slice(0, 60);
}

function isHeaderDayCell(cell: string): boolean {
  const trimmed = cell.trim();
  if (!trimmed) return false;
  return Boolean(extractWeekdayKey(trimmed) || normalizeDateStr(trimmed));
}

function parsePureDayHeaderLine(rawLine: string): {
  weekdayKey: string;
  dateStr: string;
  dayLabel: string;
} | null {
  const line = rawLine
    .replace(/^[\s•*\-–—►▶▸📅🗓️✅📌]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!line || line.length > 45) return null;

  // Match lines that ONLY specify a date and/or weekday (no shift payload on the same line)
  // e.g. "14/12/2026 Thứ 2", "20/12/2026 Chủ nhật", "Thứ 2 (14/12/2026)", "T2 14/12"
  const dateOnlyOrWithWeekday =
    /^(?:ngày\s*)?(\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)(?:[\s,\-–—|(]*((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)[\s)]*)?$/i;

  const weekdayWithOptionalDate =
    /^((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)(?:[\s,\-–—|(]*(\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)[\s)]*)?$/i;

  const m1 = line.match(dateOnlyOrWithWeekday);
  if (m1) {
    const dateStr = normalizeDateStr(m1[1]);
    if (!dateStr) return null;
    const weekdayKey = m1[2] ? extractWeekdayKey(m1[2]) : '';
    return {
      weekdayKey,
      dateStr,
      dayLabel: buildDayLabel(weekdayKey, dateStr, line)
    };
  }

  const m2 = line.match(weekdayWithOptionalDate);
  if (m2) {
    const weekdayKey = extractWeekdayKey(m2[1]);
    const dateStr = m2[2] ? normalizeDateStr(m2[2]) : '';
    if (!weekdayKey && !dateStr) return null;
    return {
      weekdayKey,
      dateStr,
      dayLabel: buildDayLabel(weekdayKey, dateStr, line)
    };
  }

  return null;
}

function parseMultiLineDayBlocks(lines: string[]): ScheduleParseResult | null {
  interface DayBlock {
    header: { weekdayKey: string; dateStr: string; dayLabel: string };
    bodyLines: string[];
  }

  const blocks: DayBlock[] = [];
  let currentBlock: DayBlock | null = null;

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const header = parsePureDayHeaderLine(trimmed);
    if (header) {
      if (currentBlock) {
        blocks.push(currentBlock);
      }
      currentBlock = { header, bodyLines: [] };
    } else if (currentBlock) {
      currentBlock.bodyLines.push(trimmed);
    }
  }

  if (currentBlock) {
    blocks.push(currentBlock);
  }

  // Only treat as block format when we have at least 1 header with body lines
  const validBlocks = blocks.filter((b) => b.bodyLines.length > 0);
  if (validBlocks.length === 0) return null;

  const entries: ParsedScheduleItem[] = validBlocks.map((block, idx) => {
    let explicitTimeRange = '';
    const nonTimeLines: string[] = [];

    for (const bodyLine of block.bodyLines) {
      const cleanedLine = bodyLine.replace(/^[\s•*\-–—]+/, '').trim();
      if (!cleanedLine) continue;

      // Check if line is purely a time range (e.g., "08:00 - 15:00")
      const { timeRange, rest } = extractTimeRange(cleanedLine);
      if (timeRange && !rest) {
        if (!explicitTimeRange || timeRange.includes(':')) {
          explicitTimeRange = timeRange;
        }
      } else {
        nonTimeLines.push(cleanedLine);
      }
    }

    const primaryShiftLine = nonTimeLines[0] || '';
    const extraNotes = nonTimeLines.slice(1);
    const classified = classifyShift(primaryShiftLine, explicitTimeRange, extraNotes);

    return {
      dayLabel: block.header.dayLabel,
      dateStr: block.header.dateStr,
      weekdayKey: block.header.weekdayKey,
      shiftName: classified.shiftName,
      shiftType: classified.shiftType,
      timeRange: classified.timeRange,
      note: classified.note,
      sortOrder:
        block.header.weekdayKey in WEEKDAY_ORDER
          ? WEEKDAY_ORDER[block.header.weekdayKey]
          : idx
    };
  });

  return {
    entries,
    detectedFormat: 'blocks'
  };
}

function parseHorizontalTsvTable(lines: string[]): ScheduleParseResult | null {
  const rows = lines.map((line) => line.split('\t').map((c) => c.trim()));
  if (rows.length < 2) return null;

  // Find header row with >= 3 day cells
  let headerIdx = -1;
  let dayCols: number[] = [];
  for (let i = 0; i < Math.min(rows.length, 4); i++) {
    const cols = rows[i]
      .map((cell, idx) => (isHeaderDayCell(cell) ? idx : -1))
      .filter((idx) => idx >= 0);
    if (cols.length >= 3) {
      headerIdx = i;
      dayCols = cols;
      break;
    }
  }

  if (headerIdx === -1) return null;

  // Check if next row is a secondary date row (e.g., row 0: T2 T3 T4, row 1: 14/12 15/12 16/12)
  let dataStartIdx = headerIdx + 1;
  const secondRow = rows[headerIdx + 1];
  let dateRow: string[] | null = null;
  if (secondRow) {
    const dateHits = dayCols.filter((c) => Boolean(normalizeDateStr(secondRow[c] || ''))).length;
    if (dateHits >= 3) {
      dateRow = secondRow;
      dataStartIdx = headerIdx + 2;
    }
  }

  const nameColIdx = dayCols[0] > 0 ? 0 : -1;
  const employeeRows: ParsedEmployeeRow[] = [];

  for (let r = dataStartIdx; r < rows.length; r++) {
    const row = rows[r];
    const hasAnyShift = dayCols.some((c) => (row[c] || '').trim().length > 0);
    if (!hasAnyShift) continue;

    const rawName = nameColIdx >= 0 ? (row[nameColIdx] || '').trim() : '';
    const employeeName = rawName || `Dòng ${employeeRows.length + 1}`;
    const entries: ParsedScheduleItem[] = [];

    dayCols.forEach((colIdx, orderIdx) => {
      const headerCell = rows[headerIdx][colIdx] || '';
      const secondaryDateCell = dateRow ? dateRow[colIdx] || '' : '';
      const combinedHeader = `${headerCell} ${secondaryDateCell}`.trim();

      const weekdayKey = extractWeekdayKey(combinedHeader);
      const dateStr = normalizeDateStr(combinedHeader);
      const cellVal = (row[colIdx] || '').trim();
      if (!cellVal) return;

      const classified = classifyShift(cellVal);
      entries.push({
        dayLabel: buildDayLabel(weekdayKey, dateStr, headerCell || `Ngày ${orderIdx + 1}`),
        dateStr,
        weekdayKey,
        shiftName: classified.shiftName,
        shiftType: classified.shiftType,
        timeRange: classified.timeRange,
        note: classified.note,
        sortOrder: weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[weekdayKey] : orderIdx
      });
    });

    if (entries.length > 0) {
      employeeRows.push({ employeeName, entries });
    }
  }

  if (employeeRows.length === 0) return null;

  return {
    entries: employeeRows[0].entries,
    employeeRows: employeeRows.length > 1 ? employeeRows : undefined,
    detectedFormat: 'tsv-table'
  };
}

function parseSingleDayLine(rawLine: string, fallbackOrder: number): ParsedScheduleItem | null {
  const line = rawLine
    .replace(/^[\s•*\-–—►▶▸📅🗓️✅📌]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!line || line.length < 3) return null;

  // Skip title/header lines like "Lịch làm việc tuần 14/12 - 20/12"
  const plain = stripAccents(line).toLowerCase();
  if (
    /^(lich\s*lam|lich\s*truc|bang\s*phan\s*ca|phan\s*ca|tuan\s*\d|ngay\s*\t|ho\s*ten)/i.test(
      plain
    ) &&
    !extractWeekdayKey(line)
  ) {
    return null;
  }

  // Handle tab-separated vertical rows: "T2 (14/12)\tCa sáng\t8h-15h\tGhi chú"
  if (line.includes('\t')) {
    const parts = rawLine.split('\t').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2 && isHeaderDayCell(parts[0])) {
      const weekdayKey = extractWeekdayKey(parts[0]);
      const dateStr = normalizeDateStr(parts[0]);
      const shiftRaw = parts.slice(1).join(' ');
      const classified = classifyShift(shiftRaw);
      return {
        dayLabel: buildDayLabel(weekdayKey, dateStr, parts[0]),
        dateStr,
        weekdayKey,
        shiftName: classified.shiftName,
        shiftType: classified.shiftType,
        timeRange: classified.timeRange,
        note: classified.note,
        sortOrder: weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[weekdayKey] : fallbackOrder
      };
    }
  }

  // Pattern 1: Starts with weekday (T2, Thứ 2, CN, Chủ nhật...) optionally followed by date
  const weekdayStartRegex =
    /^((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)(?:\s*[\(\[,]?\s*(\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)\s*[\)\]]?)?(?:\s*[:\-–—|]\s*|\s+)(.+)$/i;

  const m1 = line.match(weekdayStartRegex);
  if (m1) {
    const weekdayKey = extractWeekdayKey(m1[1]);
    const dateStr = m1[2] ? normalizeDateStr(m1[2]) : '';
    const shiftRaw = m1[3].trim();
    if (!shiftRaw) return null;
    const classified = classifyShift(shiftRaw);
    return {
      dayLabel: buildDayLabel(weekdayKey, dateStr, m1[1]),
      dateStr,
      weekdayKey,
      shiftName: classified.shiftName,
      shiftType: classified.shiftType,
      timeRange: classified.timeRange,
      note: classified.note,
      sortOrder: weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[weekdayKey] : fallbackOrder
    };
  }

  // Pattern 2: Starts with date (14/12, Ngày 14/12) optionally followed by weekday
  const dateStartRegex =
    /^(?:ngày|ngay)?\s*(\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?)(?:\s*[\(\[,]?\s*((?:thứ|thu)\s*[2-7]|t[2-7]|chủ\s*nhật|chu\s*nhat|cn)\s*[\)\]]?)?(?:\s*[:\-–—|]\s*|\s+)(.+)$/i;

  const m2 = line.match(dateStartRegex);
  if (m2) {
    const dateStr = normalizeDateStr(m2[1]);
    if (!dateStr) return null;
    const weekdayKey = m2[2] ? extractWeekdayKey(m2[2]) : '';
    const shiftRaw = m2[3].trim();
    // Avoid parsing "14/12 - 20/12" date ranges as shifts
    if (/^\d{1,2}\s*[/-]\s*\d{1,2}/.test(shiftRaw)) return null;
    const classified = classifyShift(shiftRaw);
    return {
      dayLabel: buildDayLabel(weekdayKey, dateStr, `Ngày ${dateStr}`),
      dateStr,
      weekdayKey,
      shiftName: classified.shiftName,
      shiftType: classified.shiftType,
      timeRange: classified.timeRange,
      note: classified.note,
      sortOrder: weekdayKey in WEEKDAY_ORDER ? WEEKDAY_ORDER[weekdayKey] : fallbackOrder
    };
  }

  return null;
}

export function parsePastedSchedule(rawText: string): ScheduleParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { entries: [], detectedFormat: 'empty' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  // 1. Try horizontal Excel/Google Sheets TSV table first
  if (lines.some((l) => l.includes('\t'))) {
    const tsvResult = parseHorizontalTsvTable(lines);
    if (tsvResult && tsvResult.entries.length > 0) {
      return tsvResult;
    }
  }

  // 2. Try multi-line day blocks (e.g., HRM / CellphoneS portal copy-paste:
  //    "14/12/2026 Thứ 2" followed by "Ca Ca 7 CPS (8h - 15h)", "08:00 - 15:00", "Ca chuẩn")
  const blockResult = parseMultiLineDayBlocks(lines);
  if (blockResult && blockResult.entries.length > 0) {
    return blockResult;
  }

  // 3. Try single-line comma/semicolon/pipe separated list: "T2: S, T3: C, T4: OFF"
  if (lines.length === 1 && /[,;|]/.test(lines[0])) {
    const segments = lines[0]
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const inlineEntries: ParsedScheduleItem[] = [];
    segments.forEach((seg, idx) => {
      const parsed = parseSingleDayLine(seg, idx);
      if (parsed) inlineEntries.push(parsed);
    });
    if (inlineEntries.length >= 2) {
      return { entries: inlineEntries, detectedFormat: 'inline' };
    }
  }

  // 4. Parse multi-line Zalo / Messenger text
  const lineEntries: ParsedScheduleItem[] = [];
  lines.forEach((line, idx) => {
    const parsed = parseSingleDayLine(line, idx);
    if (parsed) {
      lineEntries.push(parsed);
    }
  });

  if (lineEntries.length > 0) {
    return { entries: lineEntries, detectedFormat: 'lines' };
  }

  // 5. Fallback: try splitting by semicolon or comma across multiple lines
  const chunks = trimmed
    .split(/[\r\n,;|]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  const fallbackEntries: ParsedScheduleItem[] = [];
  chunks.forEach((chunk, idx) => {
    const parsed = parseSingleDayLine(chunk, idx);
    if (parsed) fallbackEntries.push(parsed);
  });

  return {
    entries: fallbackEntries,
    detectedFormat: fallbackEntries.length > 0 ? 'inline' : 'empty'
  };
}

export function resolveScheduleIsoDate(
  entry: Pick<ScheduleEntry, 'dateStr' | 'dayLabel'>,
  fallbackYear?: number,
  referenceDate: Date = new Date()
): string | null {
  const refStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const refYear = refStart.getFullYear();
  const baseYear = typeof fallbackYear === 'number' ? fallbackYear : refYear;
  const allowNearestYearRollover =
    fallbackYear === undefined || fallbackYear === refYear;

  const candidates = [entry.dateStr || '', entry.dayLabel || ''];
  for (const raw of candidates) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    // ISO YYYY-MM-DD
    const isoMatch = cleaned.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    // DD/MM/YYYY or DD/MM/YY or DD/MM
    const dmyMatch = cleaned.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
        let y = baseYear;
        if (dmyMatch[3]) {
          const parsedY = Number(dmyMatch[3]);
          y = parsedY < 100 ? 2000 + parsedY : parsedY;
        } else if (allowNearestYearRollover) {
          const candidate = new Date(baseYear, m - 1, d);
          const diffDays = Math.round(
            (candidate.getTime() - refStart.getTime()) / 86400000
          );
          if (diffDays < -180) {
            y = baseYear + 1;
          } else if (diffDays > 180) {
            y = baseYear - 1;
          }
        }
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
  }
  return null;
}

export function buildScheduleDateFieldsFromIso(isoDate: string): {
  dateStr: string;
  weekdayKey: string;
  dayLabel: string;
  sortOrder: number;
} {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    const now = new Date();
    const wk = getWeekdayKeyFromDate(now);
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return {
      dateStr: `${dd}/${mm}/${yyyy}`,
      weekdayKey: wk,
      dayLabel: `${WEEKDAY_DISPLAY[wk] || wk} (${dd}/${mm})`,
      sortOrder: WEEKDAY_ORDER[wk] ?? 0
    };
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  const wk = getWeekdayKeyFromDate(dt);
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const displayWk = wk === 'CN' ? 'CN' : WEEKDAY_DISPLAY[wk] || wk;
  return {
    dateStr: `${dd}/${mm}/${y}`,
    weekdayKey: wk,
    dayLabel: `${displayWk} (${dd}/${mm})`,
    sortOrder: WEEKDAY_ORDER[wk] ?? 0
  };
}

export function formatCoveredShiftLabel(entry: Pick<ScheduleEntry, 'isCoveredByOther' | 'coveredBy'>): string {
  if (!entry.isCoveredByOther) return '';
  const name = (entry.coveredBy || '').trim();
  return name ? `Làm hộ · ${name}` : 'Người khác làm hộ';
}

export function collectRecentCoverNames(entries: ScheduleEntry[]): string[] {
  const counts = new Map<string, number>();
  for (const item of entries) {
    if (!item.isCoveredByOther) continue;
    const name = (item.coveredBy || '').trim();
    if (!name) continue;
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
    .map(([name]) => name)
    .slice(0, 8);
}

const SHIFT_TYPE_FALLBACK_MINUTES: Record<ShiftCategory, number> = {
  morning: 480,
  full: 510,
  afternoon: 840,
  other: 1200,
  off: 1440
};

function extractShiftStartMinutes(
  timeRange?: string,
  shiftType?: ShiftCategory
): number {
  const raw = (timeRange || '').trim();
  if (raw) {
    const match = raw.match(/(\d{1,2})\s*(?::|[hg])\s*(\d{2})?/i);
    if (match) {
      const h = Number(match[1]);
      const m = match[2] ? Number(match[2]) : 0;
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        return h * 60 + m;
      }
    }
  }
  return shiftType && shiftType in SHIFT_TYPE_FALLBACK_MINUTES
    ? SHIFT_TYPE_FALLBACK_MINUTES[shiftType]
    : 1300;
}

export function isScheduleEntryToday(entry: ScheduleEntry, now: Date = new Date()): boolean {
  const todayY = now.getFullYear();
  const todayDd = String(now.getDate()).padStart(2, '0');
  const todayMm = String(now.getMonth() + 1).padStart(2, '0');
  const todayIso = `${todayY}-${todayMm}-${todayDd}`;

  const resolvedIso = resolveScheduleIsoDate(entry, undefined, now);
  if (resolvedIso) {
    return resolvedIso === todayIso;
  }

  const todayWeekday = getWeekdayKeyFromDate(now);
  if (entry.weekdayKey && entry.weekdayKey.trim()) {
    return entry.weekdayKey.toUpperCase() === todayWeekday;
  }

  const inferredWeekday = extractWeekdayKey(entry.dayLabel || '');
  if (inferredWeekday) {
    return inferredWeekday === todayWeekday;
  }

  return false;
}

export function sortScheduleEntries(
  entries: ScheduleEntry[],
  now: Date = new Date()
): ScheduleEntry[] {
  const decorated = entries.map((entry) => {
    const iso = resolveScheduleIsoDate(entry, undefined, now);
    const startMin = extractShiftStartMinutes(entry.timeRange, entry.shiftType);
    const wkOrder =
      entry.weekdayKey && entry.weekdayKey in WEEKDAY_ORDER
        ? WEEKDAY_ORDER[entry.weekdayKey]
        : typeof entry.sortOrder === 'number'
        ? entry.sortOrder
        : 99;
    return { entry, iso, startMin, wkOrder };
  });

  decorated.sort((a, b) => {
    if (a.iso && b.iso) {
      if (a.iso !== b.iso) return a.iso.localeCompare(b.iso);
      if (a.startMin !== b.startMin) return a.startMin - b.startMin;
      return (a.entry.shiftName || a.entry.dayLabel || '').localeCompare(
        b.entry.shiftName || b.entry.dayLabel || '',
        'vi'
      );
    }
    if (a.iso && !b.iso) return -1;
    if (!a.iso && b.iso) return 1;

    if (a.wkOrder !== b.wkOrder) return a.wkOrder - b.wkOrder;
    if (a.startMin !== b.startMin) return a.startMin - b.startMin;
    return (a.entry.dayLabel || '').localeCompare(b.entry.dayLabel || '', 'vi');
  });

  return decorated.map((item) => item.entry);
}

export function formatScheduleForCopy(entries: ScheduleEntry[]): string {
  const sorted = sortScheduleEntries(entries);
  const lines = ['Lịch làm việc:'];
  for (const item of sorted) {
    const timePart = item.timeRange ? ` (${item.timeRange})` : '';
    const coverPart = item.isCoveredByOther
      ? item.coveredBy?.trim()
        ? ` [Làm hộ: ${item.coveredBy.trim()}]`
        : ' [Người khác làm hộ]'
      : '';
    const notePart = item.note ? ` - ${item.note}` : '';
    lines.push(`${item.dayLabel}: ${item.shiftName}${timePart}${coverPart}${notePart}`);
  }
  return lines.join('\n');
}
