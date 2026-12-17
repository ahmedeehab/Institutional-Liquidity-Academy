/**
 * The Dexie declaration opens, creates every table, stores a record through a compound index, and upgrades version 1,
 * 2 and 3 databases to the latest version without losing data.
 */

import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BACKUP_TABLE_NAMES,
  IlaDatabase,
  SCHEMA_VERSION,
  STORES_V1,
  STORES_V2,
  STORES_V3,
  STORES_V4,
  type ActivityDayRecord,
  type LabRunRecord,
  type ProgressEventRecord,
} from '@/db';

const db = new IlaDatabase('ila-test');

afterAll(async () => {
  db.close();
  await IlaDatabase.delete('ila-test');
});

describe('IndexedDB schema', () => {
  it('opens with all 33 tables', async () => {
    await db.open();
    const names = db.tables.map((table) => table.name).sort();
    expect(names).toEqual(Object.keys(STORES_V4).sort());
    expect(names).toHaveLength(33);
    expect(SCHEMA_VERSION).toBe(4);
  });

  it('backs up every table except the two caches', () => {
    expect(BACKUP_TABLE_NAMES).toHaveLength(31);
    expect(BACKUP_TABLE_NAMES).toContain('labRuns');
    expect(BACKUP_TABLE_NAMES).toContain('activity');
    expect(BACKUP_TABLE_NAMES).toContain('artifacts');
    expect(BACKUP_TABLE_NAMES).toContain('artifactRevisions');
    expect(BACKUP_TABLE_NAMES).toContain('artifactExports');
    expect(BACKUP_TABLE_NAMES).not.toContain('scenarioCache');
    expect(BACKUP_TABLE_NAMES).not.toContain('analysisCache');
  });

  it('queries progress events through compound and multi-entry indexes', async () => {
    const event: ProgressEventRecord = {
      id: '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90',
      profileId: 'profile-1',
      at: 1_765_800_000_000,
      verb: 'answered',
      objectType: 'question',
      objectId: 'classify-sweep-01',
      conceptIds: ['liquidity-sweeps', 'engineered-equal-highs'],
      result: { score: 1, success: true, durationMs: 8200, response: null },
      context: { source: 'quiz', archetype: 'trap', condition: 'news', timeframe: 'M15', classification: 'sweep' },
    };
    await db.progressEvents.put(event);

    const byProfile = await db.progressEvents
      .where('[profileId+at]')
      .between(['profile-1', 0], ['profile-1', Number.MAX_SAFE_INTEGER])
      .toArray();
    expect(byProfile).toHaveLength(1);

    const byConcept = await db.progressEvents.where('conceptIds').equals('engineered-equal-highs').toArray();
    expect(byConcept[0]?.objectId).toBe('classify-sweep-01');
  });
});

describe('schema upgrades', () => {
  it('upgrades a version 1 database to the latest version, keeping its data and adding the lab runs', async () => {
    const name = 'ila-upgrade-test';
    const v1 = new Dexie(name);
    v1.version(1).stores(STORES_V1);
    await v1.open();
    await v1.table('kv').put({ key: 'profile-1:layout', value: { panes: 2 } });
    expect(v1.tables.map((table) => table.name)).not.toContain('labRuns');
    v1.close();

    const upgraded = new IlaDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);
    expect(await upgraded.kv.get('profile-1:layout')).toEqual({ key: 'profile-1:layout', value: { panes: 2 } });
    const run: LabRunRecord = {
      id: '8c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f',
      profileId: 'profile-1',
      lab: 'map',
      settings: { lab: 'map', scope: { kind: 'all' }, level: 'foundation', condition: null, rounds: 5, seed: 7 },
      status: 'finished',
      rounds: [],
      score: 80,
      versions: { generator: '1.6.0', lab: '1.0.0', content: 'test' },
      startedAt: 1_765_800_000_000,
      finishedAt: 1_765_800_300_000,
      updatedAt: 1_765_800_300_000,
    };
    await upgraded.labRuns.put(run);
    expect(await upgraded.labRuns.where('[profileId+lab]').equals(['profile-1', 'map']).count()).toBe(1);
    upgraded.close();
    await IlaDatabase.delete(name);
  });

  it('upgrades a version 2 database to the latest version, keeping lab runs and adding daily activity', async () => {
    const name = 'ila-upgrade-v2-test';
    const v2 = new Dexie(name);
    v2.version(1).stores(STORES_V1);
    v2.version(2).stores(STORES_V2);
    await v2.open();
    await v2.table('labRuns').put({ id: 'run-1', profileId: 'profile-1', lab: 'classify', status: 'finished' });
    expect(v2.tables.map((table) => table.name)).not.toContain('activity');
    v2.close();

    const upgraded = new IlaDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);
    expect((await upgraded.labRuns.get('run-1'))?.lab).toBe('classify');
    const day: ActivityDayRecord = {
      id: 'profile-1:2026-12-16',
      profileId: 'profile-1',
      day: '2026-12-16',
      activeMs: 1_260_000,
      byArea: { lab: 900_000, library: 360_000 },
      goalMinutes: 20,
      firstAt: 1_765_872_000_000,
      lastAt: 1_765_875_000_000,
      updatedAt: 1_765_875_000_000,
    };
    await upgraded.activity.put(day);
    const range = await upgraded.activity
      .where('[profileId+day]')
      .between(['profile-1', '2026-12-01'], ['profile-1', '2026-12-31'])
      .toArray();
    expect(range.map((record) => record.activeMs)).toEqual([1_260_000]);
    upgraded.close();
    await IlaDatabase.delete(name);
  });

  it('upgrades a version 3 database to version 4, keeping its data and adding the artifact tables', async () => {
    const name = 'ila-upgrade-v3-test';
    const v3 = new Dexie(name);
    v3.version(1).stores(STORES_V1);
    v3.version(2).stores(STORES_V2);
    v3.version(3).stores(STORES_V3);
    await v3.open();
    await v3
      .table('activity')
      .put({ id: 'profile-1:2026-12-16', profileId: 'profile-1', day: '2026-12-16', activeMs: 60_000 });
    expect(v3.tables.map((table) => table.name)).not.toContain('artifacts');
    v3.close();

    const upgraded = new IlaDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(4);
    expect((await upgraded.activity.get('profile-1:2026-12-16'))?.activeMs).toBe(60_000);
    await upgraded.artifactExports.put({
      id: 'export-1',
      artifactId: 'artifact-1',
      profileId: 'profile-1',
      revision: 1,
      title: 'Liquidity Guide',
      format: 'pdf',
      fileName: 'liquidity-guide.pdf',
      bytes: 1024,
      sha256: 'a'.repeat(64),
      method: 'download',
      pages: 12,
      createdAt: 1_765_900_000_000,
    });
    const exports = await upgraded.artifactExports
      .where('[profileId+createdAt]')
      .between(['profile-1', 0], ['profile-1', Number.MAX_SAFE_INTEGER])
      .toArray();
    expect(exports.map((entry) => entry.fileName)).toEqual(['liquidity-guide.pdf']);
    upgraded.close();
    await IlaDatabase.delete(name);
  });
});
