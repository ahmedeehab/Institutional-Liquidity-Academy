/**
 * Importing market data for backtests: a CSV file is read and checked by the import worker (off the main thread),
 * and its bars are stored in the profile as a dataset header plus columnar chunks. The worker's client and the
 * chunking load when a file is chosen.
 */

import { getRepositories } from '@/db/client';
import type { DatasetChunkRecord, DatasetRecord } from '@/db/records';
import type { InstrumentSymbol, ProfileId, TimeframeId } from '@/engines/core';
import type { OhlcvMapping } from '@/engines/importers/ohlcv';
import { MAX_IMPORT_BYTES } from '@/engines/importers/options';
import { newId } from '@/lib/ids';
import type { CheckedBars, CsvPreview } from '@/workers/import-client';

const client = () => import('@/workers/import-client');

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportFileError';
  }
}

/** Reads a file in the import worker, which keeps its rows; the page gets the header, the first rows and the count. */
export async function readImportFile(file: File): Promise<CsvPreview> {
  if (file.size > MAX_IMPORT_BYTES)
    throw new ImportFileError(
      `The file is ${(file.size / 1024 / 1024).toFixed(0)} MB; the limit is ${MAX_IMPORT_BYTES / 1024 / 1024} MB. Export a shorter range.`,
    );
  const preview = await (await client()).readCsvFile(file);
  if (preview.rowCount === 0) throw new ImportFileError('The file has no rows.');
  return preview;
}

/** Checks the bars of the file last read with these columns and settings. */
export async function checkImportedBars(mapping: OhlcvMapping): Promise<CheckedBars> {
  return (await client()).checkBars(mapping);
}

/** Lets the import worker drop the last file's rows (when the form closes). */
export function releaseImportFile(): void {
  void client().then(({ releaseCsvFile }) => releaseCsvFile());
}

export interface DatasetDraft {
  name: string;
  instrument: InstrumentSymbol;
  timeZone: string;
  baseTimeframe: TimeframeId;
}

/** Stores checked bars as a dataset of the profile. */
export async function saveDataset(
  profileId: ProfileId,
  draft: DatasetDraft,
  { result, checksum }: CheckedBars,
): Promise<DatasetRecord> {
  const { chunkBars } = await import('@/engines/importers/storage');
  const id = newId();
  const now = Date.now();
  const chunks = chunkBars(result.bars);
  const record: DatasetRecord = {
    id,
    profileId,
    name: draft.name.trim() || draft.instrument,
    instrument: draft.instrument,
    source: 'csv',
    mappingId: null,
    baseTimeframe: draft.baseTimeframe,
    timeZone: draft.timeZone,
    rowCount: result.bars.length,
    range: { from: result.bars.t[0]!, to: result.bars.t[result.bars.length - 1]! },
    chunkCount: chunks.length,
    checksum,
    licence: null,
    importedAt: now,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
  const records: DatasetChunkRecord[] = chunks.map((chunk) => ({
    id: `${id}:${chunk.index}`,
    datasetId: id,
    index: chunk.index,
    start: chunk.start,
    end: chunk.end,
    length: chunk.length,
    t: chunk.bars.t.buffer as ArrayBuffer,
    o: chunk.bars.o.buffer as ArrayBuffer,
    h: chunk.bars.h.buffer as ArrayBuffer,
    l: chunk.bars.l.buffer as ArrayBuffer,
    c: chunk.bars.c.buffer as ArrayBuffer,
    v: chunk.bars.v.buffer as ArrayBuffer,
  }));
  await getRepositories().datasets.writeWithChunks(record, records);
  return record;
}
