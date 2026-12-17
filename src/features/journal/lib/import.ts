/**
 * Importing a trade history (Blueprint §15.1 import): the file is read and its trades parsed in the import worker,
 * checked for duplicates against the journal, and the new ones written as unreviewed entries. The worker's client
 * loads when a file is chosen.
 */

import type { JournalEntryRecord } from '@/db/records';
import type { ProfileId } from '@/engines/core';
import { MAX_IMPORT_BYTES } from '@/engines/importers/options';
import type { JournalCsvGuess, JournalCsvMapping, JournalParseResult } from '@/engines/importers/types';
import { checkDuplicates, entryFromImportedRow, existingKeys, type CheckedRow } from '@/engines/journal/import';
import type { CsvPreview } from '@/workers/import-client';
import { createEntries } from './storage';

const client = () => import('@/workers/import-client');

export class TradeImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TradeImportError';
  }
}

/** Reads a trade report in the import worker; the page gets the header, the first rows and the importer's guess. */
export async function readTradeFile(file: File): Promise<CsvPreview & { trades: JournalCsvGuess }> {
  if (file.size > MAX_IMPORT_BYTES)
    throw new TradeImportError(
      `The file is ${(file.size / 1024 / 1024).toFixed(0)} MB; the limit is ${MAX_IMPORT_BYTES / 1024 / 1024} MB.`,
    );
  const preview = await (await client()).readCsvFile(file, 'trades');
  if (preview.rowCount === 0) throw new TradeImportError('The file has no rows.');
  if (!preview.trades) throw new TradeImportError('The file could not be read as a trade report.');
  return preview as CsvPreview & { trades: JournalCsvGuess };
}

export interface CheckedImport {
  result: JournalParseResult;
  rows: CheckedRow[];
  fresh: number;
  inJournal: number;
  repeated: number;
}

/** Parses the last file read with the mapping, and marks each trade new or already in the journal. */
export async function checkTradeFile(
  mapping: JournalCsvMapping,
  journal: readonly JournalEntryRecord[],
): Promise<CheckedImport> {
  const result = await (await client()).parseTrades(mapping);
  const rows = checkDuplicates(result.rows, existingKeys(journal), mapping.account);
  return {
    result,
    rows,
    fresh: rows.filter((row) => row.verdict === 'new').length,
    inJournal: rows.filter((row) => row.verdict === 'in-journal').length,
    repeated: rows.filter((row) => row.verdict === 'repeated-in-file').length,
  };
}

/** Writes the new trades as unreviewed entries; returns how many. */
export async function importTrades(
  profileId: ProfileId,
  mapping: JournalCsvMapping,
  checked: CheckedImport,
): Promise<number> {
  const entries = checked.rows
    .filter((row) => row.verdict === 'new')
    .map((row) =>
      entryFromImportedRow(row.row, {
        mappingId: mapping.id,
        kind: mapping.defaultKind,
        account: mapping.account,
        currency: mapping.currency,
      }),
    );
  const ids = await createEntries(profileId, entries);
  return ids.length;
}

/** Lets the import worker drop the last file's rows. */
export async function releaseTradeFile(): Promise<void> {
  (await client()).releaseCsvFile();
}
