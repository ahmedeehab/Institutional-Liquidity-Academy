/**
 * Housekeeping: tombstone purging, cache eviction and per-profile deletion. Runs in idle time and
 * from Settings › Data; every operation is a single transaction.
 */

import type { Table } from 'dexie';
import type { ProfileId, UtcMs } from '@/engines/core';
import { DAY_MS } from '@/lib/time';
import { BACKUP_TABLE_NAMES, type BackupTableName } from './records';
import { evictCaches } from './repositories/caches';
import { guard } from './repositories/shared';
import type { IlaDatabase } from './schema';

/** Tables whose records carry a `deletedAt` tombstone. */
export const TOMBSTONE_TABLES = [
  'profiles',
  'decks',
  'userCards',
  'journalEntries',
  'playbooks',
  'simSessions',
  'drawings',
  'workspaces',
  'datasets',
  'notes',
  'artifacts',
] as const satisfies readonly BackupTableName[];

/** Every backed-up table except device metadata, which no profile owns. */
const PROFILE_TABLES = BACKUP_TABLE_NAMES.filter((name) => name !== 'meta');

function anyTable(db: IlaDatabase, name: BackupTableName): Table<Record<string, unknown>, string> {
  return db.table(name);
}

/** Removes records that were soft-deleted before `now - retentionDays`. Returns how many were removed. */
export function purgeTombstones(db: IlaDatabase, retentionDays: number, now: UtcMs = Date.now()): Promise<number> {
  const cutoff = now - retentionDays * DAY_MS;
  return guard(() =>
    db.transaction(
      'rw',
      [...TOMBSTONE_TABLES, 'simEvents', 'datasetChunks', 'artifactRevisions', 'artifactExports'],
      async () => {
        let removed = 0;
        for (const name of TOMBSTONE_TABLES) {
          const table = anyTable(db, name);
          const expired = await table
            .filter((record) => typeof record.deletedAt === 'number' && record.deletedAt < cutoff)
            .primaryKeys();
          if (expired.length === 0) continue;
          if (name === 'simSessions') {
            for (const sessionId of expired)
              await db.simEvents
                .where('[sessionId+seq]')
                .between([sessionId, -Infinity], [sessionId, Infinity])
                .delete();
          }
          if (name === 'artifacts') {
            // An artifact's revisions and export log go with it.
            for (const artifactId of expired) {
              await db.artifactRevisions
                .where('[artifactId+revision]')
                .between([artifactId, -Infinity], [artifactId, Infinity])
                .delete();
              await db.artifactExports.where('artifactId').equals(artifactId).delete();
            }
          }
          if (name === 'datasets') {
            for (const datasetId of expired)
              await db.datasetChunks
                .where('[datasetId+start]')
                .between([datasetId, -Infinity], [datasetId, Infinity])
                .delete();
          }
          await table.bulkDelete(expired);
          removed += expired.length;
        }
        return removed;
      },
    ),
  );
}

/**
 * Hard-deletes a profile and everything it owns, in one transaction. Used by "Delete profile" and by
 * backup imports in replace mode. Caches are shared and left alone.
 */
export async function deleteProfileData(db: IlaDatabase, profileId: ProfileId): Promise<void> {
  await guard(() =>
    db.transaction('rw', PROFILE_TABLES, async () => {
      const sessionIds = await db.simSessions.filter((session) => session.profileId === profileId).primaryKeys();
      const datasetIds = await db.datasets.filter((dataset) => dataset.profileId === profileId).primaryKeys();
      for (const sessionId of sessionIds) {
        await db.simEvents.where('[sessionId+seq]').between([sessionId, -Infinity], [sessionId, Infinity]).delete();
      }
      for (const datasetId of datasetIds) {
        await db.datasetChunks
          .where('[datasetId+start]')
          .between([datasetId, -Infinity], [datasetId, Infinity])
          .delete();
      }
      await db.kv.where('key').startsWith(`${profileId}:`).delete();
      await db.profiles.delete(profileId);
      for (const name of PROFILE_TABLES) {
        if (name === 'profiles' || name === 'kv' || name === 'simEvents' || name === 'datasetChunks') continue;
        await anyTable(db, name)
          .filter((record) => record.profileId === profileId)
          .delete();
      }
    }),
  );
}

export interface MaintenanceReport {
  tombstonesPurged: number;
  cacheEntriesEvicted: number;
}

/** Idle-time housekeeping: purge expired tombstones and apply the cache cap. */
export async function runMaintenance(
  db: IlaDatabase,
  options: { retentionDays: number; cacheMaxBytes: number; now?: UtcMs },
): Promise<MaintenanceReport> {
  const tombstonesPurged = await purgeTombstones(db, options.retentionDays, options.now);
  const cacheEntriesEvicted = await evictCaches(db, options.cacheMaxBytes);
  return { tombstonesPurged, cacheEntriesEvicted };
}
