/**
 * Least-recently-used caches for generated scenarios and analysis results. Both tables share one
 * size cap (Blueprint §7); user data is never evicted.
 */

import type { EntityTable, IDType } from 'dexie';
import type { AnalysisCacheRecord, ScenarioCacheRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { guard, type Clock } from './shared';
import type { CacheRepository } from './types';

type CacheRecord = ScenarioCacheRecord | AnalysisCacheRecord;

export function createCacheRepository<T extends CacheRecord>(
  table: EntityTable<T, 'key'>,
  clock: Clock,
): CacheRepository<T> {
  return {
    get: (key) =>
      guard(async () => {
        const id = key as IDType<T, 'key'>;
        const record = await table.get(id);
        if (record) {
          const at = clock();
          await table.update(id, (entry) => {
            entry.lastAccessed = at;
          });
        }
        return record;
      }),
    put: (key, value, sizeBytes) =>
      guard(async () => {
        const at = clock();
        await table.put({ ...value, key, sizeBytes, lastAccessed: at });
      }),
    evict: (maxBytes) => guard(() => evictTables([table as unknown as EntityTable<CacheRecord, 'key'>], maxBytes)),
  };
}

/**
 * Deletes the least recently used entries across the given tables until their total size is at
 * most `maxBytes`. Returns the number of entries deleted.
 */
export async function evictTables(tables: EntityTable<CacheRecord, 'key'>[], maxBytes: number): Promise<number> {
  const entries: { table: EntityTable<CacheRecord, 'key'>; key: string; size: number; lastAccessed: number }[] = [];
  for (const table of tables) {
    await table.each((record) => {
      entries.push({ table, key: record.key, size: record.sizeBytes, lastAccessed: record.lastAccessed });
    });
  }
  let total = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (total <= maxBytes) return 0;
  entries.sort((a, b) => a.lastAccessed - b.lastAccessed);
  let removed = 0;
  for (const entry of entries) {
    if (total <= maxBytes) break;
    await entry.table.delete(entry.key);
    total -= entry.size;
    removed += 1;
  }
  return removed;
}

/** Applies the shared cap to both cache tables. */
export function evictCaches(db: IlaDatabase, maxBytes: number): Promise<number> {
  return guard(() =>
    db.transaction('rw', db.scenarioCache, db.analysisCache, () =>
      evictTables([db.scenarioCache, db.analysisCache], maxBytes),
    ),
  );
}
