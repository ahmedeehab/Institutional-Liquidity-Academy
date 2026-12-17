/**
 * Building blocks shared by the repositories: stamped writes, tombstones and error mapping.
 */

import { Dexie, type EntityTable, type IDType } from 'dexie';
import type { UtcMs } from '@/engines/core';
import { toDbError } from '../errors';
import { isLive, stampDelete, stampWrite } from '../record-meta';
import type { RecordMeta } from '../records';
import type { CrudRepository } from './types';

export const MIN_KEY = Dexie.minKey;
export const MAX_KEY = Dexie.maxKey;

export type Clock = () => UtcMs;

/** Runs a storage call and rethrows failures as DbError. */
export async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw toDbError(error);
  }
}

type IdOf<T> = T extends { id: infer K } ? K : never;

/** Dexie's key type for a generic record cannot be inferred; every id here is a string. */
const key = <T>(id: unknown) => id as IDType<T, 'id'>;

/** CRUD for records with RecordMeta: stamped writes, soft deletes, and reads that skip tombstones. */
export function createStampedCrud<T extends RecordMeta & { id: string }>(
  table: EntityTable<T, 'id'>,
  clock: Clock,
): CrudRepository<T, IdOf<T>> {
  return {
    get: (id) =>
      guard(async () => {
        const record = await table.get(key<T>(id));
        return isLive(record) ? record : undefined;
      }),
    put: (record) =>
      guard(async () => {
        const existing = await table.get(key<T>(record.id));
        await table.put(stampWrite(record, existing, clock()));
        return record.id as IdOf<T>;
      }),
    bulkPut: (records) =>
      guard(async () => {
        if (records.length === 0) return;
        const existing = await table.bulkGet(records.map((record) => key<T>(record.id)));
        const at = clock();
        await table.bulkPut(records.map((record, index) => stampWrite(record, existing[index], at)));
      }),
    remove: (id) =>
      guard(async () => {
        const existing = await table.get(key<T>(id));
        if (existing && existing.deletedAt === null) await table.put(stampDelete(existing, clock()));
      }),
  };
}

/** CRUD for records without tombstones: removal deletes the row. */
export function createPlainCrud<T extends { id: string }>(table: EntityTable<T, 'id'>): CrudRepository<T, IdOf<T>> {
  return {
    get: (id) => guard(() => table.get(key<T>(id))),
    put: (record) =>
      guard(async () => {
        await table.put(record);
        return record.id as IdOf<T>;
      }),
    bulkPut: (records) =>
      guard(async () => {
        if (records.length > 0) await table.bulkPut(records);
      }),
    remove: (id) => guard(() => table.delete(key<T>(id))),
  };
}

export function liveOnly<T extends { deletedAt: UtcMs | null }>(records: T[]): T[] {
  return records.filter((record) => record.deletedAt === null);
}
