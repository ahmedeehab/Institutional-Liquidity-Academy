/**
 * The backup archive (Blueprint §7, Backup and restore): a zip holding manifest.json,
 * tables/<table>.json and binary files. Binary fields (attachment blobs, dataset chunk columns)
 * are written as files and referenced from the JSON as `{ "$file": "<path>" }`.
 */

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { BackupManifestSchema } from '@/schemas/backup';
import { DbError } from '../errors';
import type { BackupTableName } from '../records';
import type { BackupManifest } from './types';

export const BACKUP_FILE_EXTENSION = '.ila-backup';
export const BACKUP_MIME_TYPE = 'application/zip';

const MANIFEST_PATH = 'manifest.json';
const tablePath = (table: BackupTableName) => `tables/${table}.json`;

export interface FileRef {
  $file: string;
}

export function isFileRef(value: unknown): value is FileRef {
  return typeof value === 'object' && value !== null && typeof (value as { $file?: unknown }).$file === 'string';
}

export type BackupTables = Partial<Record<BackupTableName, Record<string, unknown>[]>>;

export interface BackupContents {
  manifest: BackupManifest;
  tables: BackupTables;
  /** Binary files by archive path. */
  files: Map<string, Uint8Array>;
}

/** Builds the zip bytes. JSON is compressed; binary files are stored as they are (already dense). */
export function writeArchive(contents: BackupContents): Uint8Array {
  const entries: Zippable = {
    [MANIFEST_PATH]: [strToU8(JSON.stringify(contents.manifest, null, 2)), { level: 6 }],
  };
  for (const [table, records] of Object.entries(contents.tables) as [BackupTableName, Record<string, unknown>[]][]) {
    entries[tablePath(table)] = [strToU8(JSON.stringify(records)), { level: 6 }];
  }
  for (const [path, bytes] of contents.files) entries[path] = [bytes, { level: 0 }];
  return zipSync(entries);
}

function parseJson(bytes: Uint8Array, path: string): unknown {
  try {
    return JSON.parse(strFromU8(bytes));
  } catch (error) {
    throw new DbError('invalid', `${path} is not valid JSON.`, error);
  }
}

/** Reads and validates an archive. Throws DbError('invalid' | 'version') with a readable message. */
export function readArchive(bytes: Uint8Array, currentSchemaVersion: number): BackupContents {
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
  } catch (error) {
    throw new DbError('invalid', 'This file is not an Institutional Liquidity Academy backup.', error);
  }

  const manifestBytes = unzipped[MANIFEST_PATH];
  if (!manifestBytes) throw new DbError('invalid', 'The backup has no manifest.');
  const parsed = BackupManifestSchema.safeParse(parseJson(manifestBytes, MANIFEST_PATH));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new DbError(
      'invalid',
      `The backup manifest is not valid${first ? `: ${first.path.join('.')} ${first.message}` : ''}.`,
    );
  }
  const manifest: BackupManifest = parsed.data;
  if (manifest.schemaVersion > currentSchemaVersion) {
    throw new DbError(
      'version',
      'This backup was made by a newer version of the academy. Update the app, then restore it.',
    );
  }

  const tables: BackupTables = {};
  const files = new Map<string, Uint8Array>();
  for (const [path, content] of Object.entries(unzipped)) {
    if (path === MANIFEST_PATH) continue;
    const match = /^tables\/([A-Za-z]+)\.json$/.exec(path);
    if (match?.[1]) {
      const records = parseJson(content, path);
      if (!Array.isArray(records)) throw new DbError('invalid', `${path} must contain a list of records.`);
      tables[match[1] as BackupTableName] = records as Record<string, unknown>[];
    } else {
      files.set(path, content);
    }
  }
  return { manifest, tables, files };
}

/** "ila-backup-2026-12-15-0810.ila-backup" in local time. */
export function backupFileName(at: number): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `ila-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(
    date.getMinutes(),
  )}${BACKUP_FILE_EXTENSION}`;
}
