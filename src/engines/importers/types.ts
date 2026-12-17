/**
 * CSV importers for journal trades and market data. Reading and parsing run in the import worker.
 */

import type {
  CurrencyCode,
  DatasetId,
  Direction,
  HexHash,
  IanaTimeZone,
  InstrumentSymbol,
  Price,
  TimeRange,
  TimeframeId,
  UtcMs,
} from '../core';
import type { OhlcvTimeFormat } from './options';

export interface CsvDialect {
  delimiter: ',' | ';' | '\t' | '|';
  hasHeader: boolean;
  decimalSeparator: '.' | ',';
  encoding: 'utf-8' | 'utf-16le' | 'windows-1252';
}

export interface DateTimeFormatSpec {
  /** date-fns format pattern, e.g. "yyyy.MM.dd HH:mm:ss". */
  pattern: string;
  timeZone: IanaTimeZone;
}

export const JOURNAL_IMPORT_FIELDS = [
  'ticket',
  'account',
  'symbol',
  'direction',
  'quantity',
  'openTime',
  'closeTime',
  'entryPrice',
  'exitPrice',
  'stopLoss',
  'takeProfit',
  'commission',
  'swap',
  'profit',
  'comment',
] as const;
export type JournalImportField = (typeof JOURNAL_IMPORT_FIELDS)[number];

/** Columns a trade import cannot do without. */
export const REQUIRED_JOURNAL_FIELDS = ['symbol', 'direction', 'quantity', 'openTime', 'entryPrice'] as const;

/** Trade kinds an import can create. */
export const IMPORT_TRADE_KINDS = ['live', 'backtest', 'sim'] as const;
export type ImportTradeKind = (typeof IMPORT_TRADE_KINDS)[number];

/**
 * A saved mapping profile: how one platform's trade export reads (its columns, time format and zone, and the words it
 * uses for buy and sell). The wizard picks the saved profile whose columns the file has.
 */
export interface JournalCsvMapping {
  id: string;
  name: string;
  columns: Partial<Record<JournalImportField, string>>;
  timeFormat: OhlcvTimeFormat;
  timeZone: IanaTimeZone;
  decimalSeparator: CsvDialect['decimalSeparator'];
  directionValues: { long: string[]; short: string[] };
  defaultKind: ImportTradeKind;
  /** The account the trades belong to, for files without an account column (part of the duplicate check). */
  account: string;
  currency: CurrencyCode;
}

/** The importer's guess for a trade file: columns, the buy and sell words, the time format and decimal separator. */
export interface JournalCsvGuess {
  columns: Partial<Record<JournalImportField, string>>;
  directionValues: { long: string[]; short: string[] };
  /** Direction words the guess could not place. */
  unknownDirections: string[];
  timeFormat: Exclude<OhlcvTimeFormat, 'auto'> | null;
  decimalSeparator: CsvDialect['decimalSeparator'];
}

export const OHLCV_IMPORT_FIELDS = ['time', 'date', 'open', 'high', 'low', 'close', 'volume'] as const;
export type OhlcvImportField = (typeof OHLCV_IMPORT_FIELDS)[number];

export interface MarketDataCsvMapping {
  id: string;
  name: string;
  dialect: CsvDialect;
  dateTime: DateTimeFormatSpec;
  columns: Partial<Record<OhlcvImportField, string>>;
  timeframe: TimeframeId;
  instrument: InstrumentSymbol;
  /** Multiply prices by this factor, e.g. 0.00001 for integer-encoded FX quotes. */
  priceScale: number;
}

export interface ImportRowError {
  row: number;
  column: string | null;
  message: string;
}

export interface ImportPreview<T> {
  rows: T[];
  totalRows: number;
  errors: ImportRowError[];
  duplicates: number;
}

export interface ParsedTradeRow {
  /** Line in the file (the header is line 1). */
  line: number;
  externalId: string | null;
  account: string | null;
  symbol: InstrumentSymbol;
  direction: Direction;
  quantity: number;
  openTime: UtcMs;
  closeTime: UtcMs | null;
  entryPrice: Price;
  exitPrice: Price | null;
  stopLoss: Price | null;
  takeProfit: Price | null;
  /** Costs: commission paid, less any swap credited (a swap charge adds to it). */
  fees: number;
  /** The platform's profit for the trade, before commission and swap. */
  profit: number | null;
  comment: string | null;
}

export interface JournalParseResult {
  rows: ParsedTradeRow[];
  totalRows: number;
  /** Rows that are not trades (balance, deposit and credit lines: no symbol), passed over. */
  skipped: number;
  errors: ImportRowError[];
  errorCount: number;
  timeFormat: Exclude<OhlcvTimeFormat, 'auto'> | null;
}

export interface DatasetImportResult {
  datasetId: DatasetId;
  rows: number;
  range: TimeRange;
  chunks: number;
  checksum: HexHash;
  /** Missing stretches longer than the expected session break. */
  gaps: TimeRange[];
}
