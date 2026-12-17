/**
 * OHLCV CSV import (Blueprint §7): reads a platform's bar export (MetaTrader, TradingView, cTrader, HistData and the
 * like), maps its columns, reads its timestamps in the file's time zone, checks every bar, and returns sorted columnar
 * bars with the base timeframe, the gaps and a checksum, ready to store as chunks.
 */

import Papa from 'papaparse';
import { TIMEFRAMES, type BarColumns, type TimeRange, type TimeframeId } from '../core';
import { isTimeZone, zonedWallToUtc } from '../core/zones';
import { emptyColumns } from '../scenario/bars';
import { IMPORT_TIMEFRAMES, MAX_IMPORT_ROWS, type OhlcvTimeFormat } from './options';
import type { CsvDialect, ImportRowError, OhlcvImportField } from './types';

const MAX_REPORTED = 50;
const HOUR = 3_600_000;

export interface CsvTable {
  /** Column names: the file's header, or "Column 1"… when it has none. */
  header: string[];
  rows: string[][];
  dialect: CsvDialect;
}

/** Decodes a file's bytes: UTF-16 when it starts with a UTF-16 byte-order mark, else UTF-8 (falling back to Windows-1252). */
export function decodeCsv(buffer: ArrayBuffer): { text: string; encoding: CsvDialect['encoding'] } {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'utf-16le' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'windows-1252' };
  }
}

const isHeaderCell = (cell: string) => /[a-z]{2,}/i.test(cell);

/** Header names made unique: a report with two "Time" columns (open and close) gets "Time" and "Time (2)". */
function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name} (${count})`;
  });
}

/** Parses CSV text: the delimiter is detected, and a first row with words in it is the header. */
export function readCsv(text: string, encoding: CsvDialect['encoding'] = 'utf-8'): CsvTable {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t', '|'],
  });
  const rows = parsed.data.map((row) => row.map((cell) => cell.trim()));
  const delimiter = (
    ['\t', ';', '|'].includes(parsed.meta.delimiter) ? parsed.meta.delimiter : ','
  ) as CsvDialect['delimiter'];
  const first = rows[0] ?? [];
  const hasHeader = first.some(isHeaderCell);
  const width = Math.max(0, ...rows.slice(0, 20).map((row) => row.length));
  const header = uniqueNames(
    hasHeader
      ? first.map((cell, index) => cell.replace(/^<|>$/g, '') || `Column ${index + 1}`)
      : Array.from({ length: width }, (_, index) => `Column ${index + 1}`),
  );
  const body = hasHeader ? rows.slice(1) : rows;
  const sample = body.slice(0, 50).flat();
  const decimalSeparator =
    delimiter !== ',' &&
    sample.some((cell) => /^-?\d+,\d+$/.test(cell)) &&
    !sample.some((cell) => /^-?\d+\.\d+$/.test(cell))
      ? ','
      : '.';
  return { header, rows: body, dialect: { delimiter, hasHeader, decimalSeparator, encoding } };
}

const NAMES: Record<OhlcvImportField, string[]> = {
  time: [
    'time',
    'timestamp',
    'datetime',
    'date time',
    'date_time',
    'gmt time',
    'local time',
    'open time',
    'opentime',
    'unix',
  ],
  date: ['date', 'day'],
  open: ['open', 'o', 'open price', 'openbid', 'bid open', 'first'],
  high: ['high', 'h', 'high price', 'highbid', 'bid high', 'max'],
  low: ['low', 'l', 'low price', 'lowbid', 'bid low', 'min'],
  close: ['close', 'c', 'close price', 'closebid', 'bid close', 'last'],
  volume: ['volume', 'vol', 'tickvol', 'tick volume', 'tickvolume', 'tick_volume', 'volume ticks', 'v'],
};

/** A header name as the column guesses compare it: lower case, without brackets or quotes, single spaces. */
export const normaliseHeader = (name: string) =>
  name
    .toLowerCase()
    .replace(/[<>"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The columns a header most likely means. A file without a header is read by position: date, time, open, high, low,
 * close (and volume) when its first two columns are a date and a time, else time, open, high, low, close (and volume).
 */
export function guessColumns(table: CsvTable): Partial<Record<OhlcvImportField, string>> {
  const columns: Partial<Record<OhlcvImportField, string>> = {};
  if (table.dialect.hasHeader) {
    for (const field of Object.keys(NAMES) as OhlcvImportField[]) {
      const match = table.header.find((name) => NAMES[field].includes(normaliseHeader(name)));
      if (match) columns[field] = match;
    }
    // A single "date" column holding a full timestamp is the time.
    if (!columns.time && columns.date) {
      const index = table.header.indexOf(columns.date);
      if (table.rows.slice(0, 5).every((row) => /\d{1,2}:\d{2}|^\d{9,14}$/.test(row[index] ?? ''))) {
        columns.time = columns.date;
        delete columns.date;
      }
    }
    return columns;
  }
  const [first = '', second = ''] = table.rows[0] ?? [];
  const split =
    /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$|^\d{1,2}[-./]\d{1,2}[-./]\d{4}$|^\d{8}$/.test(first) &&
    /^\d{1,2}:\d{2}/.test(second);
  const fields: OhlcvImportField[] = split
    ? ['date', 'time', 'open', 'high', 'low', 'close', 'volume']
    : ['time', 'open', 'high', 'low', 'close', 'volume'];
  fields.forEach((field, index) => {
    if (index < table.header.length) columns[field] = table.header[index]!;
  });
  return columns;
}

// ---- Timestamps ------------------------------------------------------------------------------------

/** A timestamp read from text: an instant (it carried its own offset), or a wall-clock time to place in a zone. */
type ReadTime = { utc: number } | { wall: number };

const YMD =
  /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
const DMY = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/;
const COMPACT = /^(\d{4})(\d{2})(\d{2})(?:[ T]?(\d{2})(\d{2})(\d{2})?)?$/;

function wallOf(year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const value = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  return new Date(value).getUTCDate() === day ? value : null;
}

const int = (text: string | undefined) => (text === undefined ? 0 : Number(text));
const millis = (text: string | undefined) => (text === undefined ? 0 : Number(text.padEnd(3, '0')));

function readTime(text: string, format: Exclude<OhlcvTimeFormat, 'auto'>): ReadTime | null {
  switch (format) {
    case 'unix-s':
      return /^\d{9,11}(\.\d+)?$/.test(text) ? { utc: Math.round(Number(text) * 1000) } : null;
    case 'unix-ms':
      return /^\d{12,14}$/.test(text) ? { utc: Number(text) } : null;
    case 'compact': {
      const match = COMPACT.exec(text);
      if (!match) return null;
      const wall = wallOf(int(match[1]), int(match[2]), int(match[3]), int(match[4]), int(match[5]), int(match[6]));
      return wall === null ? null : { wall };
    }
    case 'ymd': {
      const match = YMD.exec(text);
      if (!match) return null;
      const wall = wallOf(
        int(match[1]),
        int(match[2]),
        int(match[3]),
        int(match[4]),
        int(match[5]),
        int(match[6]),
        millis(match[7]),
      );
      if (wall === null) return null;
      const zone = match[8];
      if (!zone) return { wall };
      if (zone.toUpperCase() === 'Z') return { utc: wall };
      const digits = zone.replace(':', '');
      const offset = (Number(digits.slice(1, 3)) * 60 + Number(digits.slice(3, 5))) * 60_000;
      return { utc: wall - (digits.startsWith('-') ? -offset : offset) };
    }
    case 'dmy':
    case 'mdy': {
      const match = DMY.exec(text);
      if (!match) return null;
      const [a, b] = [int(match[1]), int(match[2])];
      const wall = wallOf(
        int(match[3]),
        format === 'dmy' ? b : a,
        format === 'dmy' ? a : b,
        int(match[4]),
        int(match[5]),
        int(match[6]),
        millis(match[7]),
      );
      return wall === null ? null : { wall };
    }
  }
}

/** An instant from text in a format, placing wall-clock times in the zone; null when the text does not read. */
export function readTimestamp(text: string, format: Exclude<OhlcvTimeFormat, 'auto'>, timeZone: string): number | null {
  const read = readTime(text.trim(), format);
  if (!read) return null;
  return 'utc' in read ? read.utc : zonedWallToUtc(read.wall, timeZone);
}

/**
 * The format that reads the samples (all but a stray bad row or two: at least 80% of them). Day-first and month-first
 * are told apart by a field above 12; when neither has one, slashes mean month-first and dots day-first.
 */
export function detectTimeFormat(samples: readonly string[]): Exclude<OhlcvTimeFormat, 'auto'> | null {
  const texts = samples.filter((text) => text.length > 0).slice(0, 200);
  if (texts.length === 0) return null;
  const share = (format: Exclude<OhlcvTimeFormat, 'auto'>) =>
    texts.filter((text) => readTime(text, format) !== null).length / texts.length;
  const enough = 0.8;
  for (const format of ['compact', 'unix-ms', 'unix-s', 'ymd'] as const) if (share(format) >= enough) return format;
  const dmy = share('dmy');
  const mdy = share('mdy');
  if (dmy < enough && mdy < enough) return null;
  if (dmy !== mdy) return dmy > mdy ? 'dmy' : 'mdy';
  return texts.some((text) => text.includes('/')) ? 'mdy' : 'dmy';
}

// ---- Bars -------------------------------------------------------------------------------------------

export interface OhlcvMapping {
  columns: Partial<Record<OhlcvImportField, string>>;
  timeFormat: OhlcvTimeFormat;
  timeZone: string;
  /** Prices are multiplied by this (0.00001 for integer-encoded FX quotes). */
  priceScale: number;
  decimalSeparator: CsvDialect['decimalSeparator'];
}

export interface OhlcvParseResult {
  bars: BarColumns;
  totalRows: number;
  /** The first rows that could not be read. */
  errors: ImportRowError[];
  errorCount: number;
  duplicates: number;
  /** Bars whose high or low did not contain their open and close, widened to do so. */
  repaired: number;
  timeFormat: Exclude<OhlcvTimeFormat, 'auto'> | null;
  baseTimeframe: TimeframeId | null;
  /** Missing stretches other than weekends, the first few. */
  gaps: TimeRange[];
  gapCount: number;
}

/** Reads, checks, sorts and de-duplicates the bars of a mapped table. */
export function parseOhlcv(table: CsvTable, mapping: OhlcvMapping): OhlcvParseResult {
  const column = (field: OhlcvImportField) => {
    const name = mapping.columns[field];
    return name === undefined ? -1 : table.header.indexOf(name);
  };
  const at = {
    time: column('time'),
    date: column('date'),
    open: column('open'),
    high: column('high'),
    low: column('low'),
    close: column('close'),
    volume: column('volume'),
  };
  const errors: ImportRowError[] = [];
  let errorCount = 0;
  const fail = (row: number, name: string | null, message: string) => {
    errorCount++;
    if (errors.length < MAX_REPORTED) errors.push({ row, column: name, message });
  };
  const empty: OhlcvParseResult = {
    bars: emptyColumns(0),
    totalRows: table.rows.length,
    errors,
    errorCount,
    duplicates: 0,
    repaired: 0,
    timeFormat: null,
    baseTimeframe: null,
    gaps: [],
    gapCount: 0,
  };
  for (const field of ['open', 'high', 'low', 'close'] as const)
    if (at[field] < 0) {
      fail(0, null, `Choose the ${field} column.`);
      return { ...empty, errorCount };
    }
  if (at.time < 0 && at.date < 0) {
    fail(0, null, 'Choose the time column (or the date and time columns).');
    return { ...empty, errorCount };
  }
  if (!isTimeZone(mapping.timeZone)) {
    fail(0, null, `Unknown time zone “${mapping.timeZone}”.`);
    return { ...empty, errorCount };
  }
  const timeText = (row: string[]) => {
    const date = at.date >= 0 ? (row[at.date] ?? '') : '';
    const time = at.time >= 0 && at.time !== at.date ? (row[at.time] ?? '') : '';
    return date && time ? `${date} ${time}` : date || time;
  };
  const format =
    mapping.timeFormat === 'auto' ? detectTimeFormat(table.rows.slice(0, 200).map(timeText)) : mapping.timeFormat;
  if (!format) {
    fail(
      1,
      mapping.columns.time ?? mapping.columns.date ?? null,
      `Can’t read the time “${timeText(table.rows[0] ?? [])}”: choose its format.`,
    );
    return { ...empty, errorCount };
  }
  const rows = Math.min(table.rows.length, MAX_IMPORT_ROWS);
  if (table.rows.length > MAX_IMPORT_ROWS)
    fail(MAX_IMPORT_ROWS + 1, null, `Only the first ${MAX_IMPORT_ROWS.toLocaleString('en-US')} rows are read.`);
  const decimal = mapping.decimalSeparator === ',';
  const number = (text: string | undefined) => {
    if (text === undefined || text === '') return NaN;
    return Number(decimal ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, ''));
  };
  const scale = mapping.priceScale > 0 ? mapping.priceScale : 1;
  const raw = emptyColumns(rows);
  let count = 0;
  let repaired = 0;
  const line = (index: number) => index + (table.dialect.hasHeader ? 2 : 1);
  for (let index = 0; index < rows; index++) {
    const row = table.rows[index]!;
    const text = timeText(row);
    const read = readTime(text, format);
    if (!read) {
      fail(line(index), mapping.columns.time ?? mapping.columns.date ?? null, `Can’t read the time “${text}”.`);
      continue;
    }
    const time = 'utc' in read ? read.utc : zonedWallToUtc(read.wall, mapping.timeZone);
    const o = number(row[at.open]) * scale;
    let h = number(row[at.high]) * scale;
    let l = number(row[at.low]) * scale;
    const c = number(row[at.close]) * scale;
    const bad = (['open', 'high', 'low', 'close'] as const).find((_, i) => !([o, h, l, c][i]! > 0));
    if (bad) {
      fail(line(index), mapping.columns[bad] ?? null, `The ${bad} “${row[at[bad]] ?? ''}” is not a price.`);
      continue;
    }
    if (h < l) {
      fail(line(index), mapping.columns.high ?? null, `The high ${h} is below the low ${l}.`);
      continue;
    }
    if (h < Math.max(o, c) || l > Math.min(o, c)) {
      h = Math.max(h, o, c);
      l = Math.min(l, o, c);
      repaired++;
    }
    const volume = at.volume >= 0 ? number(row[at.volume]) : 0;
    raw.t[count] = time;
    raw.o[count] = o;
    raw.h[count] = h;
    raw.l[count] = l;
    raw.c[count] = c;
    raw.v[count] = Number.isFinite(volume) && volume > 0 ? volume : 0;
    count++;
  }

  // Sort by time and keep the first bar of each time.
  const order = Array.from({ length: count }, (_, index) => index).sort((a, b) => raw.t[a]! - raw.t[b]! || a - b);
  const bars = emptyColumns(count);
  let kept = 0;
  let duplicates = 0;
  for (const index of order) {
    if (kept > 0 && bars.t[kept - 1] === raw.t[index]) {
      duplicates++;
      continue;
    }
    for (const key of ['t', 'o', 'h', 'l', 'c', 'v'] as const) bars[key][kept] = raw[key][index]!;
    kept++;
  }
  const result = trimColumns(bars, kept);
  const baseTimeframe = detectTimeframe(result.t);
  const gaps = baseTimeframe ? findGaps(result.t, TIMEFRAMES[baseTimeframe].durationMs ?? 86_400_000) : [];
  return {
    bars: result,
    totalRows: table.rows.length,
    errors,
    errorCount,
    duplicates,
    repaired,
    timeFormat: format,
    baseTimeframe,
    gaps: gaps.slice(0, MAX_REPORTED),
    gapCount: gaps.length,
  };
}

function trimColumns(columns: BarColumns, length: number): BarColumns {
  if (length === columns.length) return columns;
  return {
    t: columns.t.slice(0, length),
    o: columns.o.slice(0, length),
    h: columns.h.slice(0, length),
    l: columns.l.slice(0, length),
    c: columns.c.slice(0, length),
    v: columns.v.slice(0, length),
    length,
  };
}

/** The timeframe of the most common spacing between bars, when it is one a dataset can have. */
export function detectTimeframe(times: Float64Array): TimeframeId | null {
  if (times.length < 2) return null;
  const counts = new Map<number, number>();
  const step = Math.max(1, Math.floor(times.length / 5000));
  for (let index = step; index < times.length; index += step) {
    const delta = times[index]! - times[index - 1]!;
    if (delta > 0) counts.set(delta, (counts.get(delta) ?? 0) + 1);
  }
  let best = 0;
  let bestCount = 0;
  for (const [delta, count] of counts) if (count > bestCount) [best, bestCount] = [delta, count];
  return IMPORT_TIMEFRAMES.find((id) => TIMEFRAMES[id].durationMs === best) ?? null;
}

/** Stretches with no bars longer than three bars (and two hours), other than weekends. */
export function findGaps(times: Float64Array, barMs: number): TimeRange[] {
  const gaps: TimeRange[] = [];
  const limit = Math.max(3 * barMs, 2 * HOUR);
  for (let index = 1; index < times.length; index++) {
    const from = times[index - 1]! + barMs;
    const to = times[index]!;
    if (to - from <= limit) continue;
    // A weekend: the break starts on a Friday or Saturday (UTC) and lasts no more than three days.
    const weekday = new Date(from).getUTCDay();
    if ((weekday === 5 || weekday === 6) && to - from <= 72 * HOUR) continue;
    gaps.push({ from, to });
  }
  return gaps;
}
