/** Exports one or all profiles to a backup archive. */

import type { ProfileId, UtcMs } from '@/engines/core';
import { BACKUP_TABLE_NAMES, type AttachmentRecord, type BackupTableName, type DatasetChunkRecord } from '../records';
import { guard } from '../repositories/shared';
import type { IlaDatabase } from '../schema';
import { backupFileName, BACKUP_MIME_TYPE, writeArchive, type BackupTables, type FileRef } from './archive';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, type BackupManifest, type BackupProgress } from './types';

const CHUNK_COLUMNS = ['t', 'o', 'h', 'l', 'c', 'v'] as const;

export interface ExportOptions {
  /** Profiles to export; null exports every profile on the device. */
  profileIds: ProfileId[] | null;
  appVersion: string;
  contentVersion: string;
  schemaVersion: number;
  now?: UtcMs;
  onProgress?: (progress: BackupProgress) => void;
}

export interface ExportResult {
  blob: Blob;
  bytes: Uint8Array;
  fileName: string;
  manifest: BackupManifest;
}

type Row = Record<string, unknown>;

/** Reads every backed-up table in one read transaction and keeps the rows that belong to the export. */
async function collect(db: IlaDatabase, profileIds: ProfileId[] | null, report: (p: BackupProgress) => void) {
  return db.transaction('r', [...BACKUP_TABLE_NAMES], async () => {
    const allProfiles = await db.profiles.toArray();
    const profiles = new Set<string>(profileIds ?? allProfiles.map((profile) => profile.id));
    const sessionIds = new Set(
      (await db.simSessions.toArray()).filter((s) => profiles.has(s.profileId)).map((s) => s.id),
    );
    const datasetIds = new Set((await db.datasets.toArray()).filter((d) => profiles.has(d.profileId)).map((d) => d.id));
    const owned = (row: Row) => typeof row.profileId === 'string' && profiles.has(row.profileId);

    const selected = new Map<BackupTableName, Row[]>();
    for (const [index, name] of BACKUP_TABLE_NAMES.entries()) {
      report({ phase: 'collecting', table: name, processed: index, total: BACKUP_TABLE_NAMES.length });
      const rows = (await db.table(name).toArray()) as Row[];
      let keep: Row[];
      switch (name) {
        case 'profiles':
          keep = rows.filter((row) => profiles.has(row.id as string));
          break;
        case 'meta':
          // Device housekeeping travels only with a full-device backup.
          keep = profileIds === null ? rows : [];
          break;
        case 'kv':
          keep = rows.filter((row) => {
            const key = row.key as string;
            const separator = key.indexOf(':');
            const prefix = separator > 0 ? key.slice(0, separator) : null;
            return prefix !== null && profiles.has(prefix)
              ? true
              : profileIds === null && !(prefix && /^[0-9a-f-]{36}$/i.test(prefix));
          });
          break;
        case 'simEvents':
          keep = rows.filter((row) => sessionIds.has(row.sessionId as string));
          break;
        case 'datasetChunks':
          keep = rows.filter((row) => datasetIds.has(row.datasetId as string));
          break;
        default:
          keep = rows.filter(owned);
      }
      if (keep.length > 0) selected.set(name, keep);
    }
    return selected;
  });
}

/** Collects, encodes and zips every backed-up table. Binary data becomes files in the archive. */
export async function exportBackup(db: IlaDatabase, options: ExportOptions): Promise<ExportResult> {
  const now = options.now ?? Date.now();
  const report = options.onProgress ?? (() => undefined);

  const selected = await guard(() => collect(db, options.profileIds, report));

  // Blob reads happen outside the transaction: IndexedDB transactions close across foreign awaits.
  const tables: BackupTables = {};
  const files = new Map<string, Uint8Array>();
  let attachmentCount = 0;
  let datasetChunkCount = 0;

  for (const [name, rows] of selected) {
    if (name === 'attachments') {
      const encoded: Row[] = [];
      for (const row of rows as unknown as AttachmentRecord[]) {
        const blobPath = `attachments/${row.id}.bin`;
        files.set(blobPath, new Uint8Array(await row.blob.arrayBuffer()));
        let thumbnail: FileRef | null = null;
        if (row.thumbnail) {
          const thumbPath = `attachments/${row.id}.thumb.bin`;
          files.set(thumbPath, new Uint8Array(await row.thumbnail.arrayBuffer()));
          thumbnail = { $file: thumbPath };
        }
        encoded.push({ ...row, blob: { $file: blobPath }, thumbnail });
        attachmentCount += 1;
      }
      tables[name] = encoded;
    } else if (name === 'datasetChunks') {
      tables[name] = (rows as unknown as DatasetChunkRecord[]).map((chunk) => {
        const encoded: Row = { ...chunk };
        for (const column of CHUNK_COLUMNS) {
          const path = `chunks/${chunk.id}/${column}.bin`;
          files.set(path, new Uint8Array(chunk[column].slice(0)));
          encoded[column] = { $file: path };
        }
        datasetChunkCount += 1;
        return encoded;
      });
    } else {
      tables[name] = rows;
    }
  }

  const tableCounts: Partial<Record<BackupTableName, number>> = {};
  for (const [name, rows] of Object.entries(tables) as [BackupTableName, unknown[]][]) tableCounts[name] = rows.length;

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: new Date(now).toISOString(),
    appVersion: options.appVersion,
    schemaVersion: options.schemaVersion,
    contentVersion: options.contentVersion,
    profileIds: (tables.profiles ?? []).map((row) => row.id as ProfileId),
    tableCounts,
    attachmentCount,
    datasetChunkCount,
  };

  report({ phase: 'compressing', table: null, processed: 0, total: 1 });
  const bytes = writeArchive({ manifest, tables, files });
  report({ phase: 'done', table: null, processed: 1, total: 1 });
  return {
    blob: new Blob([bytes as BlobPart], { type: BACKUP_MIME_TYPE }),
    bytes,
    fileName: backupFileName(now),
    manifest,
  };
}
