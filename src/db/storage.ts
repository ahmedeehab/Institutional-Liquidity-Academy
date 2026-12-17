/**
 * Storage durability (Blueprint §7, §20.5): usage and quota, persistent-storage requests and backup
 * reminders. Safari may clear site data after seven days without a visit unless the app is
 * installed, so reminders apply when the app is not installed or storage is not persistent.
 */

import type { UtcMs } from '@/engines/core';
import type { StorageStatus } from '@/lib/types';
import { isStandalone } from '@/lib/platform';
import { DAY_MS } from '@/lib/time';
import type { IlaDatabase } from './schema';
import { guard } from './repositories/shared';

export interface StorageEstimateResult {
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

/** Reads the browser's storage estimate and persistence flag; nulls where the API is missing. */
export async function estimateStorage(): Promise<StorageEstimateResult> {
  const manager = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!manager) return { persisted: false, usageBytes: null, quotaBytes: null };
  const [persisted, estimate] = await Promise.all([
    manager.persisted ? manager.persisted().catch(() => false) : Promise.resolve(false),
    manager.estimate ? manager.estimate().catch(() => null) : Promise.resolve(null),
  ]);
  return {
    persisted,
    usageBytes: estimate?.usage ?? null,
    quotaBytes: estimate?.quota ?? null,
  };
}

/** Asks the browser to keep this site's data under storage pressure. Resolves to the result. */
export async function requestPersistentStorage(): Promise<boolean> {
  const manager = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!manager?.persist) return false;
  try {
    return await manager.persist();
  } catch {
    return false;
  }
}

export interface BackupDueInput {
  installed: boolean;
  persisted: boolean;
  lastBackupAt: UtcMs | null;
  /** When the profile started keeping data; reminders count from here before the first backup. */
  since: UtcMs;
  reminderDays: number;
  now: UtcMs;
}

/** Weekly by default, and only while data could be evicted (not installed, or not persistent). */
export function isBackupDue(input: BackupDueInput): boolean {
  if (input.reminderDays <= 0) return false;
  if (input.installed && input.persisted) return false;
  const reference = input.lastBackupAt ?? input.since;
  return input.now - reference >= input.reminderDays * DAY_MS;
}

export function readLastBackupAt(db: IlaDatabase): Promise<UtcMs | null> {
  return guard(async () => {
    const value = (await db.meta.get('lastBackupAt'))?.value;
    return typeof value === 'number' ? value : null;
  });
}

export function writeLastBackupAt(db: IlaDatabase, at: UtcMs): Promise<void> {
  return guard(async () => {
    await db.meta.put({ key: 'lastBackupAt', value: at });
  });
}

/** Everything the Settings › Data page and the backup reminder need. */
export async function readStorageStatus(
  db: IlaDatabase,
  options: { since: UtcMs; reminderDays: number; now?: UtcMs },
): Promise<StorageStatus> {
  const [estimate, lastBackupAt] = await Promise.all([estimateStorage(), readLastBackupAt(db)]);
  const installed = isStandalone();
  return {
    ...estimate,
    installed,
    lastBackupAt,
    backupDue: isBackupDue({
      installed,
      persisted: estimate.persisted,
      lastBackupAt,
      since: options.since,
      reminderDays: options.reminderDays,
      now: options.now ?? Date.now(),
    }),
  };
}
