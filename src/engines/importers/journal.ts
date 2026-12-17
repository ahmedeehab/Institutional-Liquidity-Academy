/**
 * Trade-history CSV import (Blueprint §15.1 import): reads a platform's trade or position report (MetaTrader 4 and 5,
 * cTrader, TradingView, NinjaTrader and the like), guesses its columns and its words for buy and sell, and reads each
 * row into a trade. Runs in the import worker beside the bar importer and shares its CSV reader and time formats.
 */

import { isTimeZone } from '../core/zones';
import { detectTimeFormat, normaliseHeader, readTimestamp, type CsvTable } from './ohlcv';
import { JOURNAL_FIELD_LABELS, MAX_JOURNAL_IMPORT_ROWS } from './options';
import type {
  ImportRowError,
  JournalCsvGuess,
  JournalCsvMapping,
  JournalImportField,
  JournalParseResult,
  ParsedTradeRow,
} from './types';
import { REQUIRED_JOURNAL_FIELDS } from './types';

const MAX_REPORTED = 50;

/** Header names each field goes by, most specific first. A second "Time" or "Price" column is the close's. */
const NAMES: Record<JournalImportField, string[]> = {
  ticket: ['ticket', 'position', 'position id', 'order', 'order id', 'deal', 'trade id', 'id', 'trade #', '#', 'ref'],
  account: ['account', 'account id', 'account number', 'login', 'account name'],
  symbol: ['symbol', 'instrument', 'market', 'pair', 'ticker', 'asset', 'item', 'contract'],
  direction: ['type', 'side', 'direction', 'action', 'buy/sell', 'long/short', 'order type', 'b/s'],
  quantity: ['volume', 'size', 'lots', 'lot', 'quantity', 'qty', 'amount', 'units', 'contracts', 'lot size'],
  openTime: [
    'open time',
    'opentime',
    'time open',
    'entry time',
    'open date',
    'opened',
    'date opened',
    'entry date',
    'time',
    'date/time',
    'date',
  ],
  closeTime: [
    'close time',
    'closetime',
    'time close',
    'exit time',
    'close date',
    'closed',
    'date closed',
    'exit date',
    'time (2)',
  ],
  entryPrice: [
    'open price',
    'openprice',
    'entry price',
    'price open',
    'avg entry',
    'average entry',
    'avg. entry price',
    'entry',
    'price',
  ],
  exitPrice: [
    'close price',
    'closeprice',
    'exit price',
    'price close',
    'avg exit',
    'average exit',
    'exit',
    'price (2)',
  ],
  stopLoss: ['s / l', 's/l', 'sl', 'stop loss', 'stoploss', 'stop', 'stop price'],
  takeProfit: ['t / p', 't/p', 'tp', 'take profit', 'takeprofit', 'target', 'limit price'],
  commission: ['commission', 'commissions', 'comm', 'fee', 'fees'],
  swap: ['swap', 'swaps', 'rollover', 'financing', 'storage'],
  profit: ['profit', 'p&l', 'pnl', 'p/l', 'profit/loss', 'gross p&l', 'realized p&l', 'realised p&l', 'result'],
  comment: ['comment', 'comments', 'note', 'notes', 'description', 'label'],
};

const LONG_WORDS = ['buy', 'long', 'b', 'bought', 'buy limit', 'buy stop', 'buy to open', 'bot', 'l'];
const SHORT_WORDS = ['sell', 'short', 's', 'sold', 'sell limit', 'sell stop', 'sell short', 'sell to open', 'sld'];

const lower = (text: string) => text.trim().toLowerCase();

/** The columns a trade report most likely means, its buy and sell words, and how its times and numbers read. */
export function guessJournalColumns(table: CsvTable): JournalCsvGuess {
  const columns: Partial<Record<JournalImportField, string>> = {};
  const used = new Set<string>();
  // Exact names first, so "Close Price" is not taken by "price" before the exit price claims it.
  for (const field of Object.keys(NAMES) as JournalImportField[]) {
    const match = table.header.find((name) => !used.has(name) && NAMES[field].includes(normaliseHeader(name)));
    if (match) {
      columns[field] = match;
      used.add(match);
    }
  }
  const values = (field: JournalImportField) => {
    const index = columns[field] === undefined ? -1 : table.header.indexOf(columns[field]);
    return index < 0 ? [] : table.rows.slice(0, 200).map((row) => row[index] ?? '');
  };

  const directionValues: JournalCsvGuess['directionValues'] = { long: [], short: [] };
  const unknownDirections: string[] = [];
  const symbols = values('symbol');
  const seen = new Set<string>();
  values('direction').forEach((value, index) => {
    const word = lower(value);
    // Balance and deposit lines have no symbol; their type words are not directions.
    if (!word || seen.has(word) || !symbols[index]?.trim()) return;
    seen.add(word);
    if (LONG_WORDS.includes(word)) directionValues.long.push(word);
    else if (SHORT_WORDS.includes(word)) directionValues.short.push(word);
    else unknownDirections.push(word);
  });
  if (directionValues.long.length === 0) directionValues.long.push('buy');
  if (directionValues.short.length === 0) directionValues.short.push('sell');

  const numbers = [...values('entryPrice'), ...values('quantity'), ...values('profit')].filter(Boolean);
  const decimalSeparator =
    numbers.some((text) => /^-?\d+,\d+$/.test(text)) && !numbers.some((text) => /^-?\d+\.\d+$/.test(text))
      ? ','
      : table.dialect.decimalSeparator;
  return {
    columns,
    directionValues,
    unknownDirections: unknownDirections.slice(0, 10),
    timeFormat: detectTimeFormat(values('openTime')),
    decimalSeparator,
  };
}

/** A number as a report writes it: thousands separators, a currency sign, or a loss in brackets ("(12.50)"). */
export function readNumber(text: string | undefined, decimalSeparator: '.' | ','): number | null {
  if (text === undefined) return null;
  let clean = text.trim().replace(/[\s\u00a0'\u2019]/g, '');
  if (!clean || clean === '-' || clean === '\u2014') return null;
  const negative = /^\(.*\)$/.test(clean);
  if (negative) clean = clean.slice(1, -1);
  clean = clean.replace(/^[^\d+\-.,]+|[^\d.,]+$/g, '');
  clean = decimalSeparator === ',' ? clean.replace(/\./g, '').replace(',', '.') : clean.replace(/,/g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? (negative ? -Math.abs(value) : value) : null;
}

/** Reads every row of a mapped trade report; rows without a symbol (balance and deposit lines) are skipped. */
export function parseJournalCsv(table: CsvTable, mapping: JournalCsvMapping): JournalParseResult {
  const errors: ImportRowError[] = [];
  let errorCount = 0;
  const fail = (line: number, column: string | null, message: string) => {
    errorCount++;
    if (errors.length < MAX_REPORTED) errors.push({ row: line, column, message });
  };
  const result = (rows: ParsedTradeRow[], skipped: number, timeFormat: JournalParseResult['timeFormat']) => ({
    rows,
    totalRows: table.rows.length,
    skipped,
    errors,
    errorCount,
    timeFormat,
  });

  const index = (field: JournalImportField) => {
    const name = mapping.columns[field];
    return name === undefined ? -1 : table.header.indexOf(name);
  };
  for (const field of REQUIRED_JOURNAL_FIELDS)
    if (index(field) < 0) {
      fail(0, null, `Choose the ${JOURNAL_FIELD_LABELS[field].toLowerCase()} column.`);
      return result([], 0, null);
    }
  if (!isTimeZone(mapping.timeZone)) {
    fail(0, null, `Unknown time zone “${mapping.timeZone}”.`);
    return result([], 0, null);
  }
  const cell = (row: string[], field: JournalImportField) => {
    const at = index(field);
    return at < 0 ? '' : (row[at] ?? '').trim();
  };
  const tradeRows = table.rows.filter((row) => cell(row, 'symbol') !== '');
  const format =
    mapping.timeFormat === 'auto'
      ? detectTimeFormat(tradeRows.slice(0, 200).map((row) => cell(row, 'openTime')))
      : mapping.timeFormat;
  if (!format) {
    fail(
      1,
      mapping.columns.openTime ?? null,
      `Can’t read the time “${cell(tradeRows[0] ?? [], 'openTime')}”: choose its format.`,
    );
    return result([], table.rows.length - tradeRows.length, null);
  }

  const long = new Set(mapping.directionValues.long.map(lower));
  const short = new Set(mapping.directionValues.short.map(lower));
  const number = (row: string[], field: JournalImportField) => readNumber(cell(row, field), mapping.decimalSeparator);
  const line = (at: number) => at + (table.dialect.hasHeader ? 2 : 1);
  const rows: ParsedTradeRow[] = [];
  let skipped = 0;
  const count = Math.min(table.rows.length, MAX_JOURNAL_IMPORT_ROWS);
  if (table.rows.length > MAX_JOURNAL_IMPORT_ROWS)
    fail(
      line(MAX_JOURNAL_IMPORT_ROWS),
      null,
      `Only the first ${MAX_JOURNAL_IMPORT_ROWS.toLocaleString('en-US')} rows are read.`,
    );

  for (let at = 0; at < count; at++) {
    const row = table.rows[at]!;
    const symbol = cell(row, 'symbol');
    if (!symbol) {
      skipped++;
      continue;
    }
    const where = line(at);
    const word = lower(cell(row, 'direction'));
    const direction = long.has(word) ? 'long' : short.has(word) ? 'short' : null;
    if (!direction) {
      fail(
        where,
        mapping.columns.direction ?? null,
        `“${cell(row, 'direction')}” is not one of the buy or sell words.`,
      );
      continue;
    }
    const quantity = number(row, 'quantity');
    if (quantity === null || !(Math.abs(quantity) > 0)) {
      fail(where, mapping.columns.quantity ?? null, `Can’t read the size “${cell(row, 'quantity')}”.`);
      continue;
    }
    const openTime = readTimestamp(cell(row, 'openTime'), format, mapping.timeZone);
    if (openTime === null) {
      fail(where, mapping.columns.openTime ?? null, `Can’t read the time “${cell(row, 'openTime')}”.`);
      continue;
    }
    const entryPrice = number(row, 'entryPrice');
    if (entryPrice === null || !(entryPrice > 0)) {
      fail(where, mapping.columns.entryPrice ?? null, `Can’t read the entry price “${cell(row, 'entryPrice')}”.`);
      continue;
    }
    const closeText = cell(row, 'closeTime');
    const closeTime = closeText ? readTimestamp(closeText, format, mapping.timeZone) : null;
    if (closeText && closeTime === null) {
      fail(where, mapping.columns.closeTime ?? null, `Can’t read the close time “${closeText}”.`);
      continue;
    }
    const exitPrice = number(row, 'exitPrice');
    const closed = closeTime !== null && exitPrice !== null && exitPrice > 0;
    if (closed && closeTime < openTime) {
      fail(where, mapping.columns.closeTime ?? null, 'The trade closes before it opens.');
      continue;
    }
    const positive = (value: number | null) => (value !== null && value > 0 ? value : null);
    const commission = number(row, 'commission') ?? 0;
    const swap = number(row, 'swap') ?? 0;
    const account = cell(row, 'account');
    const ticket = cell(row, 'ticket');
    const comment = cell(row, 'comment');
    rows.push({
      line: where,
      externalId: ticket || null,
      account: account || null,
      symbol,
      direction,
      quantity: Math.abs(quantity),
      openTime,
      closeTime: closed ? closeTime : null,
      entryPrice,
      exitPrice: closed ? exitPrice : null,
      // Platforms write 0 for "no stop" and "no target".
      stopLoss: positive(number(row, 'stopLoss')),
      takeProfit: positive(number(row, 'takeProfit')),
      fees: round(Math.abs(commission) - swap),
      profit: number(row, 'profit'),
      comment: comment || null,
    });
  }
  return result(rows, skipped, format);
}

const round = (value: number) => Math.round(value * 1e8) / 1e8;
