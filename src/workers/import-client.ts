/**
 * Browser access to the CSV importer: one import worker, started on the first file, which reads and checks the file
 * off the main thread and keeps its table; the page gets a preview, then the checked bars with their checksum, or the
 * file's trades. Where workers are unavailable the same steps run on the main thread (the parser loads on demand).
 */

import type { CsvTable, OhlcvMapping, OhlcvParseResult } from '@/engines/importers/ohlcv';
import type { JournalCsvMapping, JournalParseResult } from '@/engines/importers/types';
import type { CsvPreview, CsvTarget, ImportRequest, ImportResponse } from './import-protocol';

export type { CsvPreview, CsvTarget } from './import-protocol';

export interface CheckedBars {
  result: OhlcvParseResult;
  checksum: string;
}

type Pending = { resolve: (response: ImportResponse) => void; reject: (error: Error) => void };

let worker: Worker | null | undefined;
let nextId = 1;
const pending = new Map<number, Pending>();
/** The main-thread fallback's table. */
let localTable: CsvTable | null = null;

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./import-worker.ts', import.meta.url), { type: 'module', name: 'csv-import' });
    worker.onmessage = (event: MessageEvent<ImportResponse>) => {
      const entry = pending.get(event.data.id);
      if (!entry) return;
      pending.delete(event.data.id);
      entry.resolve(event.data);
    };
    worker.onerror = () => {
      for (const entry of pending.values()) entry.reject(new Error('worker-failed'));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

type Request = ImportRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;

function send(request: Request): Promise<ImportResponse> | null {
  const active = getWorker();
  if (!active) return null;
  const id = nextId++;
  return new Promise<ImportResponse>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const message: ImportRequest = { ...request, id };
    active.postMessage(message);
  });
}

const importer = () => import('@/engines/importers/ohlcv');

const tradeImporter = () => import('@/engines/importers/journal');

async function readLocally(file: Blob, target: CsvTarget): Promise<CsvPreview> {
  const [{ decodeCsv, readCsv, guessColumns }, { guessJournalColumns }, { previewOf }] = await Promise.all([
    importer(),
    tradeImporter(),
    import('./import-protocol'),
  ]);
  const { text, encoding } = decodeCsv(await file.arrayBuffer());
  localTable = readCsv(text, encoding);
  return target === 'trades'
    ? previewOf(localTable, {}, guessJournalColumns(localTable))
    : previewOf(localTable, guessColumns(localTable));
}

async function parseTradesLocally(mapping: JournalCsvMapping): Promise<JournalParseResult> {
  if (!localTable) throw new Error('Choose the file again.');
  const { parseJournalCsv } = await tradeImporter();
  return parseJournalCsv(localTable, mapping);
}

async function parseLocally(mapping: OhlcvMapping): Promise<CheckedBars> {
  if (!localTable) throw new Error('Choose the file again.');
  const [{ parseOhlcv }, { checksumBars }] = await Promise.all([importer(), import('@/engines/importers/storage')]);
  const result = parseOhlcv(localTable, mapping);
  return { result, checksum: checksumBars(result.bars) };
}

function failed(response: ImportResponse): never {
  throw new Error(response.ok ? 'The importer answered out of turn.' : response.message);
}

/** Reads a file for bars or for trades; the importer keeps its table for `checkBars` or `parseTrades`. */
export async function readCsvFile(file: Blob, target: CsvTarget = 'bars'): Promise<CsvPreview> {
  const request = send({ type: 'read', file, target });
  if (!request) return readLocally(file, target);
  try {
    const response = await request;
    return response.ok && response.type === 'read' ? response.preview : failed(response);
  } catch (error) {
    if (error instanceof Error && error.message === 'worker-failed') return readLocally(file, target);
    throw error;
  }
}

/** Reads the trades of the last file read, with this mapping. */
export async function parseTrades(mapping: JournalCsvMapping): Promise<JournalParseResult> {
  const request = worker ? send({ type: 'parse-trades', mapping }) : null;
  if (!request) return parseTradesLocally(mapping);
  const response = await request;
  return response.ok && response.type === 'parse-trades' ? response.result : failed(response);
}

/** Reads and checks the bars of the last file read, with these columns and settings. */
export async function checkBars(mapping: OhlcvMapping): Promise<CheckedBars> {
  const request = worker ? send({ type: 'parse', mapping }) : null;
  if (!request) return parseLocally(mapping);
  const response = await request;
  return response.ok && response.type === 'parse'
    ? { result: response.result, checksum: response.checksum }
    : failed(response);
}

/** Lets the importer drop the last file's table. */
export function releaseCsvFile(): void {
  localTable = null;
  if (worker) void send({ type: 'release' });
}
