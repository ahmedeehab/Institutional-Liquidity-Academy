/**
 * Fields every user record carries, so records can sync later (decision D11).
 */

import type { ProfileId, UtcMs } from '@/engines/core';

export interface RecordMeta {
  createdAt: UtcMs;
  updatedAt: UtcMs;
  /** Increments on every write. */
  rev: number;
  /** Tombstone; purged after 30 days unless sync is enabled. */
  deletedAt: UtcMs | null;
}

export interface ProfileScoped extends RecordMeta {
  profileId: ProfileId;
}
