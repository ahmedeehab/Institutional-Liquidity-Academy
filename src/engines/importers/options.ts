/**
 * The importer's choices and limits: time formats, the zones bar exports use, file and row limits, stored chunk size
 * and the base timeframes a dataset can have. Kept apart from the parser so a page can show them without loading it.
 */

import type { TimeframeId } from '../core';
import type { ImportTradeKind, JournalImportField } from './types';

export const OHLCV_TIME_FORMATS = ['auto', 'unix-s', 'unix-ms', 'ymd', 'dmy', 'mdy', 'compact'] as const;
export type OhlcvTimeFormat = (typeof OHLCV_TIME_FORMATS)[number];

export const TIME_FORMAT_LABELS: Record<OhlcvTimeFormat, string> = {
  auto: 'Detect',
  'unix-s': 'Unix seconds',
  'unix-ms': 'Unix milliseconds',
  ymd: 'Year-month-day (2025.01.14 09:30)',
  dmy: 'Day-month-year (14.01.2025 09:30)',
  mdy: 'Month-day-year (01/14/2025 09:30)',
  compact: 'Compact (20250114 093000)',
};

/** Time zones bar exports commonly use. Timestamps with their own offset (ISO "Z" or "+02:00") ignore the choice. */
export const IMPORT_TIME_ZONES = [
  { id: 'UTC', label: 'UTC' },
  { id: 'Europe/Athens', label: 'Broker time (UTC+2, +3 in summer)' },
  { id: 'America/New_York', label: 'New York' },
  { id: 'Europe/London', label: 'London' },
  { id: 'Europe/Berlin', label: 'Central Europe' },
  { id: 'America/Chicago', label: 'Chicago' },
  { id: 'Asia/Tokyo', label: 'Tokyo' },
] as const;

export const MAX_IMPORT_BYTES = 40 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 500_000;
/** Bars per stored chunk. */
export const CHUNK_BARS = 20_000;
/** Base timeframes a dataset can have. */
export const IMPORT_TIMEFRAMES: TimeframeId[] = ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'];

/** What each trade-report column holds, as the import wizard names it. */
export const JOURNAL_FIELD_LABELS: Record<JournalImportField, string> = {
  ticket: 'Ticket',
  account: 'Account',
  symbol: 'Symbol',
  direction: 'Buy or sell',
  quantity: 'Size',
  openTime: 'Open time',
  closeTime: 'Close time',
  entryPrice: 'Entry price',
  exitPrice: 'Exit price',
  stopLoss: 'Stop loss',
  takeProfit: 'Take profit',
  commission: 'Commission',
  swap: 'Swap',
  profit: 'Profit',
  comment: 'Comment',
};

export const IMPORT_TRADE_KIND_LABELS: Record<ImportTradeKind, string> = {
  live: 'Live trades',
  backtest: 'Backtest trades',
  sim: 'Simulated (demo) trades',
};

/** Trades per import, at most. */
export const MAX_JOURNAL_IMPORT_ROWS = 20_000;
