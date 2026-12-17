/**
 * Backup and restore format (Blueprint §7).
 *
 * A backup is a zip: manifest.json, tables/<table>.json, attachments/<id>, chunks/<id>.bin.
 */

import type { IsoDateTime, ProfileId, UtcMs } from '@/engines/core';
import type { BackupTableName } from '../records';

export const BACKUP_FORMAT = 'ila-backup';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  createdAt: IsoDateTime;
  appVersion: string;
  schemaVersion: number;
  contentVersion: string;
  profileIds: ProfileId[];
  tableCounts: Partial<Record<BackupTableName, number>>;
  attachmentCount: number;
  datasetChunkCount: number;
}

export const IMPORT_MODES = ['replace', 'merge'] as const;
/** replace = wipe the profile's data first; merge = newer `updatedAt` wins, tombstones respected. */
export type ImportMode = (typeof IMPORT_MODES)[number];

export interface ImportIssue {
  table: BackupTableName;
  id: string | null;
  message: string;
}

export interface ImportReport {
  mode: ImportMode;
  inserted: Partial<Record<BackupTableName, number>>;
  updated: Partial<Record<BackupTableName, number>>;
  skipped: Partial<Record<BackupTableName, number>>;
  issues: ImportIssue[];
  startedAt: UtcMs;
  finishedAt: UtcMs;
}

export interface BackupProgress {
  phase: 'collecting' | 'compressing' | 'validating' | 'writing' | 'done';
  table: BackupTableName | null;
  processed: number;
  total: number;
}
