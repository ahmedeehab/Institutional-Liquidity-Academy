/** Imported market data: a dataset header plus columnar chunks of typed-array buffers (Blueprint §7). */

import type { BarColumns, DatasetId, ProfileId, TimeRange, TimeframeId } from '@/engines/core';
import { DbError } from '../errors';
import { stampDelete, stampWrite } from '../record-meta';
import type { DatasetChunkRecord, DatasetRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { createStampedCrud, guard, liveOnly, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { DatasetRepository } from './types';

const COLUMNS = ['t', 'o', 'h', 'l', 'c', 'v'] as const;

export function emptyColumns(): BarColumns {
  return {
    t: new Float64Array(0),
    o: new Float64Array(0),
    h: new Float64Array(0),
    l: new Float64Array(0),
    c: new Float64Array(0),
    v: new Float64Array(0),
    length: 0,
  };
}

/** Joins chunks in time order and keeps only bars whose time is inside the range (inclusive). */
export function sliceChunks(chunks: DatasetChunkRecord[], range: TimeRange): BarColumns {
  const ordered = [...chunks].sort((a, b) => a.start - b.start);
  const keep: { chunk: DatasetChunkRecord; from: number; to: number }[] = [];
  let total = 0;
  for (const chunk of ordered) {
    const times = new Float64Array(chunk.t);
    let from = 0;
    while (from < chunk.length && (times[from] ?? 0) < range.from) from += 1;
    let to = chunk.length;
    while (to > from && (times[to - 1] ?? 0) > range.to) to -= 1;
    if (to > from) {
      keep.push({ chunk, from, to });
      total += to - from;
    }
  }
  const result = emptyColumns();
  if (total === 0) return result;
  const columns = Object.fromEntries(COLUMNS.map((name) => [name, new Float64Array(total)])) as Record<
    (typeof COLUMNS)[number],
    Float64Array
  >;
  let offset = 0;
  for (const { chunk, from, to } of keep) {
    for (const name of COLUMNS) columns[name].set(new Float64Array(chunk[name]).subarray(from, to), offset);
    offset += to - from;
  }
  return { ...columns, length: total };
}

export interface DatasetRepositoryWithChunks extends DatasetRepository {
  /** Writes a dataset header and all its chunks in one transaction (used by CSV import). */
  writeWithChunks(dataset: DatasetRecord, chunks: DatasetChunkRecord[]): Promise<void>;
}

export function createDatasetRepository(db: IlaDatabase, clock: Clock): DatasetRepositoryWithChunks {
  const crud = createStampedCrud(db.datasets, clock);
  return {
    ...crud,
    list: (profileId: ProfileId) =>
      guard(async () =>
        liveOnly(
          await db.datasets
            .where('[profileId+instrument]')
            .between([profileId, MIN_KEY], [profileId, MAX_KEY])
            .toArray(),
        ),
      ),
    /** Deletes the chunks at once (they are large and useless without the header) and tombstones the header. */
    remove: (id: DatasetId) =>
      guard(async () => {
        await db.transaction('rw', db.datasets, db.datasetChunks, async () => {
          const dataset = await db.datasets.get(id);
          await db.datasetChunks.where('[datasetId+start]').between([id, MIN_KEY], [id, MAX_KEY]).delete();
          if (dataset?.deletedAt === null) await db.datasets.put(stampDelete(dataset, clock()));
        });
      }),
    readRange: (datasetId: DatasetId, range: TimeRange, timeframe: TimeframeId) =>
      guard(async () => {
        const dataset = await db.datasets.get(datasetId);
        if (dataset?.deletedAt !== null) throw new DbError('not-found', `Dataset ${datasetId} not found`);
        if (timeframe !== dataset.baseTimeframe) {
          throw new DbError(
            'unsupported',
            `Dataset ${datasetId} stores ${dataset.baseTimeframe} bars; resample them with the multi-timeframe engine.`,
          );
        }
        const chunks = await db.datasetChunks
          .where('[datasetId+start]')
          .between([datasetId, MIN_KEY], [datasetId, range.to], true, true)
          .filter((chunk) => chunk.end >= range.from)
          .toArray();
        return sliceChunks(chunks, range);
      }),
    writeWithChunks: (dataset, chunks) =>
      guard(async () => {
        await db.transaction('rw', db.datasets, db.datasetChunks, async () => {
          await db.datasets.put(stampWrite(dataset, await db.datasets.get(dataset.id), clock()));
          await db.datasetChunks.bulkPut(chunks);
        });
      }),
  };
}
