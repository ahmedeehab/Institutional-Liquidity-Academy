/**
 * Database lifecycle (Blueprint §1.6, boot step 2): one lazily created Dexie instance per page,
 * opened on demand, with errors mapped to DbError and schema changes recorded in `meta`.
 */

import { logger } from '@/lib/diagnostics';
import { newId } from '@/lib/ids';
import { DbError, toDbError } from './errors';
import { SCHEMA_VERSIONS } from './migrations';
import { createRepositories, type Repositories } from './repositories';
import { DB_NAME, IlaDatabase, SCHEMA_VERSION } from './schema';

const log = logger('db');

export interface MigrationLogEntry {
  version: number;
  at: number;
  description: string;
}

export type DatabaseEvent =
  /** Another tab is upgrading the schema; this tab's connection was closed. */
  | { type: 'versionchange' }
  /** This tab's upgrade waits for another tab that still has the old version open. */
  | { type: 'blocked' };

const listeners = new Set<(event: DatabaseEvent) => void>();

function notify(event: DatabaseEvent) {
  for (const listener of listeners) listener(event);
}

/** Subscribes to connection events, e.g. to ask the user to reload after an upgrade elsewhere. */
export function onDatabaseEvent(listener: (event: DatabaseEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let instance: IlaDatabase | null = null;
let opening: Promise<IlaDatabase> | null = null;

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function createDatabase(name: string): IlaDatabase {
  const db = new IlaDatabase(name);
  db.on('versionchange', () => {
    log.warn('schema change in another tab; closing this connection');
    db.close();
    notify({ type: 'versionchange' });
    return false;
  });
  db.on('blocked', () => {
    log.warn('upgrade blocked by another tab');
    notify({ type: 'blocked' });
  });
  return db;
}

/** The shared database instance. It is not open until `openDatabase()` resolves. */
export function getDatabase(): IlaDatabase {
  instance ??= createDatabase(DB_NAME);
  return instance;
}

async function recordSchema(db: IlaDatabase): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    if (!(await db.meta.get('installId'))) await db.meta.put({ key: 'installId', value: newId() });
    const stored = await db.meta.get('schemaVersion');
    if (stored?.value === SCHEMA_VERSION) return;
    const history = ((await db.meta.get('migrationLog'))?.value as MigrationLogEntry[] | undefined) ?? [];
    const applied = SCHEMA_VERSIONS.filter(
      (entry) => entry.version > (typeof stored?.value === 'number' ? stored.value : 0),
    ).map((entry): MigrationLogEntry => ({ version: entry.version, at: Date.now(), description: entry.description }));
    await db.meta.bulkPut([
      { key: 'schemaVersion', value: SCHEMA_VERSION },
      { key: 'migrationLog', value: [...history, ...applied] },
    ]);
  });
}

/** Opens the database once per page; concurrent callers share the same attempt. */
export function openDatabase(): Promise<IlaDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new DbError('unavailable', 'IndexedDB is not available in this browser.'));
  }
  const db = getDatabase();
  if (db.isOpen()) return Promise.resolve(db);
  opening ??= db
    .open()
    .then(async () => {
      await recordSchema(db);
      log.info('database open', { version: SCHEMA_VERSION });
      return db;
    })
    .catch((error: unknown) => {
      opening = null;
      const mapped = toDbError(error);
      log.error('database failed to open', { code: mapped.code, message: mapped.message });
      throw mapped;
    })
    .finally(() => {
      if (db.isOpen()) opening = null;
    });
  return opening;
}

/** Deletes every table and record on this device (Settings › Data › Reset). */
export async function deleteDatabase(): Promise<void> {
  const db = getDatabase();
  db.close();
  opening = null;
  try {
    await db.delete();
  } catch (error) {
    throw toDbError(error);
  } finally {
    instance = null;
  }
}

/** Test hook: use an isolated database (e.g. fake-indexeddb with a unique name). */
export function setDatabaseForTests(db: IlaDatabase | null): void {
  instance = db;
  opening = null;
}

let repositories: Repositories | null = null;
let repositoriesFor: IlaDatabase | null = null;

/** Repositories bound to the shared database instance. */
export function getRepositories(): Repositories {
  const db = getDatabase();
  if (!repositories || repositoriesFor !== db) {
    repositories = createRepositories(db);
    repositoriesFor = db;
  }
  return repositories;
}
