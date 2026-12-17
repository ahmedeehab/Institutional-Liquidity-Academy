/**
 * Record conventions (Blueprint §7): every user record carries createdAt, updatedAt, rev and a
 * deletedAt tombstone. Repositories stamp these on write so callers cannot forget.
 */

import type { UtcMs } from '@/engines/core';
import type { RecordMeta } from './records';

export function newRecordMeta(at: UtcMs = Date.now()): RecordMeta {
  return { createdAt: at, updatedAt: at, rev: 1, deletedAt: null };
}

/**
 * Stamps a write: keeps the stored createdAt, bumps rev past the stored one and sets updatedAt.
 * `existing` is the stored record, when there is one.
 */
export function stampWrite<T extends RecordMeta>(
  record: T,
  existing: RecordMeta | undefined,
  at: UtcMs = Date.now(),
): T {
  return {
    ...record,
    createdAt: existing?.createdAt ?? record.createdAt,
    updatedAt: at,
    rev: Math.max(existing?.rev ?? 0, record.rev - 1) + 1,
  };
}

export function stampDelete<T extends RecordMeta>(record: T, at: UtcMs = Date.now()): T {
  return { ...record, deletedAt: at, updatedAt: at, rev: record.rev + 1 };
}

export function isLive(record: { deletedAt: UtcMs | null } | undefined): boolean {
  return record?.deletedAt === null;
}
