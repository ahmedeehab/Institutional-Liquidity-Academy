/**
 * Messages between the page and the import worker (`import-worker.ts`), and the preview of a read file the page
 * shows while the worker keeps the full table. A file is read for bars (a dataset) or for trades (the journal).
 */

import type { CsvTable, OhlcvMapping, OhlcvParseResult } from '@/engines/importers/ohlcv';
import type {
  CsvDialect,
  JournalCsvGuess,
  JournalCsvMapping,
  JournalParseResult,
  OhlcvImportField,
} from '@/engines/importers/types';

export type CsvTarget = 'bars' | 'trades';

/** Rows of a read file shown in the column mapping. */
export const PREVIEW_ROWS = 5;

/** What the page sees of a read file. */
export interface CsvPreview {
  header: string[];
  /** The first rows. */
  rows: string[][];
  rowCount: number;
  dialect: CsvDialect;
  /** The importer's guess of which column holds what (bars). */
  columns: Partial<Record<OhlcvImportField, string>>;
  /** The importer's guess for a trade report (read for trades). */
  trades: JournalCsvGuess | null;
}

export type ImportRequest =
  | { id: number; type: 'read'; file: Blob; target: CsvTarget }
  | { id: number; type: 'parse'; mapping: OhlcvMapping }
  | { id: number; type: 'parse-trades'; mapping: JournalCsvMapping }
  | { id: number; type: 'release' };

export type ImportResponse =
  | { id: number; ok: true; type: 'read'; preview: CsvPreview }
  | { id: number; ok: true; type: 'parse'; result: OhlcvParseResult; checksum: string }
  | { id: number; ok: true; type: 'parse-trades'; result: JournalParseResult }
  | { id: number; ok: true; type: 'release' }
  | { id: number; ok: false; message: string };

export function previewOf(
  table: CsvTable,
  columns: CsvPreview['columns'],
  trades: JournalCsvGuess | null = null,
): CsvPreview {
  return {
    header: table.header,
    rows: table.rows.slice(0, PREVIEW_ROWS),
    rowCount: table.rows.length,
    dialect: table.dialect,
    columns,
    trades,
  };
}
