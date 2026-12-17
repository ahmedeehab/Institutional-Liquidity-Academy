/// <reference lib="webworker" />
/**
 * Reads and checks imported CSV files off the main thread: a 40 MB file takes seconds to decode, split and parse.
 * The worker keeps the last file's table, so the page receives only a preview of it, then the checked bars
 * (transferred, not copied) with their checksum, or the file's trades for the journal.
 */

import { guessJournalColumns, parseJournalCsv } from '@/engines/importers/journal';
import { decodeCsv, guessColumns, parseOhlcv, readCsv, type CsvTable } from '@/engines/importers/ohlcv';
import { checksumBars } from '@/engines/importers/storage';
import { previewOf, type ImportRequest, type ImportResponse } from './import-protocol';

let table: CsvTable | null = null;

const post = (response: ImportResponse, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(response, transfer);

async function handle(request: ImportRequest) {
  try {
    if (request.type === 'read') {
      const { text, encoding } = decodeCsv(await request.file.arrayBuffer());
      table = readCsv(text, encoding);
      const preview =
        request.target === 'trades'
          ? previewOf(table, {}, guessJournalColumns(table))
          : previewOf(table, guessColumns(table));
      post({ id: request.id, ok: true, type: 'read', preview });
    } else if (request.type === 'parse-trades') {
      if (!table) throw new Error('Choose the file again.');
      post({ id: request.id, ok: true, type: 'parse-trades', result: parseJournalCsv(table, request.mapping) });
    } else if (request.type === 'parse') {
      if (!table) throw new Error('Choose the file again.');
      const result = parseOhlcv(table, request.mapping);
      const { bars } = result;
      const buffers = new Set([bars.t, bars.o, bars.h, bars.l, bars.c, bars.v].map((column) => column.buffer));
      post({ id: request.id, ok: true, type: 'parse', result, checksum: checksumBars(bars) }, [
        ...buffers,
      ] as ArrayBuffer[]);
    } else {
      table = null;
      post({ id: request.id, ok: true, type: 'release' });
    }
  } catch (error) {
    post({ id: request.id, ok: false, message: error instanceof Error ? error.message : String(error) });
  }
}

self.onmessage = (event: MessageEvent<ImportRequest>) => {
  void handle(event.data);
};
