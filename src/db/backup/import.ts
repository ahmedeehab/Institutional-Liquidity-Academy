/**
 * Restores a backup archive (Blueprint §7): validate, then Replace or Merge in one transaction.
 *
 * - replace: the backed-up profiles' existing data is deleted first, then everything is written.
 * - merge: records are matched by primary key; the newer `updatedAt` wins (tombstones included),
 *   append-only records are added when missing.
 */

import { DbError } from '../errors';
import { deleteProfileData } from '../maintenance';
import { BACKUP_TABLE_NAMES, type BackupTableName } from '../records';
import { guard } from '../repositories/shared';
import { SCHEMA_VERSION, type IlaDatabase } from '../schema';
import { isFileRef, readArchive, type BackupContents } from './archive';
import type { ImportIssue, ImportMode, ImportReport } from './types';

type Row = Record<string, unknown>;

const KEY_PATH: Partial<Record<BackupTableName, string>> = { kv: 'key', meta: 'key' };
const primaryKeyOf = (table: BackupTableName) => KEY_PATH[table] ?? 'id';

/** Tables restored from a backup. Device metadata (install id, schema log) is never overwritten. */
const RESTORED_TABLES = BACKUP_TABLE_NAMES.filter((name) => name !== 'meta');

/** Swaps `{ $file }` references back to Blobs (attachments) and ArrayBuffers (dataset chunks). */
function decodeBinary(
  table: BackupTableName,
  row: Row,
  files: Map<string, Uint8Array>,
  issues: ImportIssue[],
): Row | null {
  const decoded: Row = { ...row };
  for (const [field, value] of Object.entries(row)) {
    if (!isFileRef(value)) continue;
    const bytes = files.get(value.$file);
    if (!bytes) {
      const key = row[primaryKeyOf(table)];
      issues.push({ table, id: typeof key === 'string' ? key : null, message: `Missing file ${value.$file}` });
      return null;
    }
    if (table === 'attachments') {
      decoded[field] = new Blob([bytes as BlobPart], { type: typeof row.mime === 'string' ? row.mime : '' });
    } else {
      decoded[field] = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
  }
  return decoded;
}

function validate(table: BackupTableName, row: unknown, profiles: Set<string>, issues: ImportIssue[]): row is Row {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) {
    issues.push({ table, id: null, message: 'Record is not an object' });
    return false;
  }
  const record = row as Row;
  const key = record[primaryKeyOf(table)];
  if (typeof key !== 'string' || key === '') {
    issues.push({ table, id: null, message: `Record has no ${primaryKeyOf(table)}` });
    return false;
  }
  if ('profileId' in record && !profiles.has(String(record.profileId))) {
    issues.push({ table, id: key, message: 'Record belongs to a profile that is not in this backup' });
    return false;
  }
  if (table === 'profiles' && (typeof record.name !== 'string' || typeof record.preferences !== 'object')) {
    issues.push({ table, id: key, message: 'Profile is missing its name or preferences' });
    return false;
  }
  return true;
}

function newer(incoming: Row, existing: Row): boolean {
  const a = typeof incoming.updatedAt === 'number' ? incoming.updatedAt : null;
  const b = typeof existing.updatedAt === 'number' ? existing.updatedAt : null;
  if (a === null || b === null) return false;
  return a > b;
}

export interface ImportOptions {
  mode: ImportMode;
  now?: () => number;
}

/** Restores already-read archive contents. */
export async function importBackupContents(
  db: IlaDatabase,
  contents: BackupContents,
  options: ImportOptions,
): Promise<ImportReport> {
  const clock = options.now ?? Date.now;
  const startedAt = clock();
  const issues: ImportIssue[] = [];
  const inserted: ImportReport['inserted'] = {};
  const updated: ImportReport['updated'] = {};
  const skipped: ImportReport['skipped'] = {};
  const profiles = new Set<string>(contents.manifest.profileIds);

  // Validate and decode everything before opening the write transaction.
  const prepared = new Map<BackupTableName, Row[]>();
  for (const table of RESTORED_TABLES) {
    const rows = contents.tables[table] ?? [];
    const valid: Row[] = [];
    for (const row of rows) {
      if (!validate(table, row, profiles, issues)) {
        skipped[table] = (skipped[table] ?? 0) + 1;
        continue;
      }
      const decoded = decodeBinary(table, row, contents.files, issues);
      if (decoded) valid.push(decoded);
      else skipped[table] = (skipped[table] ?? 0) + 1;
    }
    if (valid.length > 0) prepared.set(table, valid);
  }
  if (!prepared.has('profiles') && contents.manifest.profileIds.length > 0) {
    throw new DbError('invalid', 'The backup lists profiles but contains no profile records.');
  }

  await guard(() =>
    db.transaction('rw', [...RESTORED_TABLES], async () => {
      if (options.mode === 'replace') {
        for (const profileId of contents.manifest.profileIds) await deleteProfileData(db, profileId);
      }
      for (const [table, rows] of prepared) {
        const store = db.table(table);
        const keys = rows.map((row) => row[primaryKeyOf(table)] as string);
        const existing = options.mode === 'replace' ? [] : ((await store.bulkGet(keys)) as (Row | undefined)[]);
        const writes: Row[] = [];
        rows.forEach((row, index) => {
          const current = existing[index];
          if (!current) {
            writes.push(row);
            inserted[table] = (inserted[table] ?? 0) + 1;
          } else if (newer(row, current)) {
            writes.push(row);
            updated[table] = (updated[table] ?? 0) + 1;
          } else {
            skipped[table] = (skipped[table] ?? 0) + 1;
          }
        });
        if (writes.length > 0) await store.bulkPut(writes);
      }
    }),
  );

  return { mode: options.mode, inserted, updated, skipped, issues, startedAt, finishedAt: clock() };
}

/** Reads, validates and restores a backup file. */
export async function importBackup(
  db: IlaDatabase,
  file: Blob | ArrayBuffer | Uint8Array,
  options: ImportOptions,
): Promise<ImportReport> {
  const bytes =
    file instanceof Uint8Array ? file : new Uint8Array(file instanceof Blob ? await file.arrayBuffer() : file);
  const contents = readArchive(bytes, SCHEMA_VERSION);
  return importBackupContents(db, contents, options);
}
