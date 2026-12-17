/**
 * Artifact storage (Phase 14): saves write the record and a revision together, revisions are kept and pruned, the
 * export log updates the artifact, deletes are soft and purge the revisions and exports with the artifact, profile
 * deletion takes them all, and backups carry them.
 */

import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteProfileData,
  exportBackup,
  importBackup,
  purgeTombstones,
  SCHEMA_VERSION,
  type ArtifactExportRecord,
  type ArtifactRecord,
} from '@/db';
import { MAX_ARTIFACT_REVISIONS } from '@/db/repositories/artifacts';
import { defaultSettings } from '@/engines/artifacts/settings';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import { openTestDatabase, profile, T0 } from './fixtures';

const open: Awaited<ReturnType<typeof openTestDatabase>>[] = [];
async function database() {
  const ctx = await openTestDatabase();
  open.push(ctx);
  return ctx;
}

afterEach(async () => {
  while (open.length > 0) await open.pop()?.close();
});

const DAY = 86_400_000;

function documentOf(title: string, words = 'One two three'): ArtifactDocument {
  return {
    version: 1,
    templateId: 'liquidity-guide',
    label: 'Liquidity Guide',
    title,
    subtitle: 'Subtitle',
    author: 'Ada',
    createdAt: T0,
    timeZone: 'UTC',
    summary: 'A summary.',
    facts: [],
    sections: [{ id: 's1', title: 'Chapter', level: 1, blocks: [{ type: 'paragraph', content: [{ text: words }] }] }],
    datasets: [],
    contentVersion: '1.0.0',
  };
}

function recordOf(profileId: string, id = 'artifact-1'): ArtifactRecord {
  return {
    id,
    profileId,
    templateId: 'liquidity-guide',
    title: 'Liquidity Guide',
    summary: 'A summary.',
    tags: [],
    favorite: false,
    settings: defaultSettings('liquidity-guide', {
      now: T0,
      zone: 'UTC',
      author: 'Ada',
      conceptIds: ['liquidity-sweeps'],
    }),
    revision: 0,
    history: [],
    stats: { words: 3, sections: 1, pages: null, missingCharacters: null },
    origin: 'generated',
    lastExportedAt: null,
    createdAt: T0,
    updatedAt: T0,
    rev: 1,
    deletedAt: null,
  };
}

function exportOf(profileId: string, revision: number, at: number): ArtifactExportRecord {
  return {
    id: `export-${revision}-${at}`,
    artifactId: 'artifact-1',
    profileId,
    revision,
    title: 'Liquidity Guide',
    format: 'pdf',
    fileName: 'liquidity-guide.pdf',
    bytes: 2048,
    sha256: 'f'.repeat(64),
    method: 'download',
    pages: 9,
    createdAt: at,
  };
}

describe('artifact repository', () => {
  it('saves revisions with their documents and keeps the record light', async () => {
    const { repos, clock } = await database();
    const owner = profile('Ada');
    const first = await repos.artifacts.save(recordOf(owner.id), documentOf('First'), 'Generated', 3);
    expect(first.revision).toBe(1);
    expect(first.history).toEqual([
      { revision: 1, note: 'Generated', title: 'Liquidity Guide', words: 3, createdAt: T0 },
    ]);
    expect('document' in first).toBe(false);

    clock.advance(60_000);
    const second = await repos.artifacts.save(
      { ...first, title: 'Second title' },
      documentOf('Second'),
      'Regenerated',
      5,
    );
    expect(second.revision).toBe(2);
    expect(second.history.map((entry) => entry.note)).toEqual(['Generated', 'Regenerated']);
    expect(second.createdAt).toBe(T0);
    expect(second.updatedAt).toBe(T0 + 60_000);
    expect((await repos.artifacts.document('artifact-1', 1))?.document.title).toBe('First');
    expect((await repos.artifacts.document('artifact-1', 2))?.document.title).toBe('Second');
    expect((await repos.artifacts.revisions('artifact-1')).map((revision) => revision.revision)).toEqual([2, 1]);
    expect((await repos.artifacts.list(owner.id)).map((record) => record.title)).toEqual(['Second title']);
  });

  it(`keeps the newest ${MAX_ARTIFACT_REVISIONS} revisions`, async () => {
    const { repos, clock } = await database();
    const owner = profile('Ada');
    let record = recordOf(owner.id);
    for (let index = 0; index < MAX_ARTIFACT_REVISIONS + 3; index += 1) {
      clock.advance(1000);
      record = await repos.artifacts.save(record, documentOf(`Revision ${index + 1}`), 'Regenerated', 3);
    }
    expect(record.revision).toBe(MAX_ARTIFACT_REVISIONS + 3);
    expect(record.history).toHaveLength(MAX_ARTIFACT_REVISIONS);
    const stored = await repos.artifacts.revisions('artifact-1');
    expect(stored).toHaveLength(MAX_ARTIFACT_REVISIONS);
    expect(stored.at(-1)?.revision).toBe(4);
    expect(await repos.artifacts.document('artifact-1', 3)).toBeUndefined();
  });

  it('updates the title, tags and favourite without a new revision', async () => {
    const { repos } = await database();
    const owner = profile('Ada');
    const saved = await repos.artifacts.save(recordOf(owner.id), documentOf('Doc'), 'Generated', 3);
    const updated = await repos.artifacts.update({ ...saved, title: 'Renamed', tags: ['london'], favorite: true });
    expect(updated.revision).toBe(1);
    expect(updated.title).toBe('Renamed');
    expect(updated.tags).toEqual(['london']);
    expect(updated.favorite).toBe(true);
    expect(updated.rev).toBeGreaterThan(saved.rev);
  });

  it('logs exports and keeps the page count of the current revision', async () => {
    const { repos } = await database();
    const owner = profile('Ada');
    await repos.artifacts.save(recordOf(owner.id), documentOf('Doc'), 'Generated', 3);
    await repos.artifacts.logExport(exportOf(owner.id, 1, T0 + 5000), { pages: 9, missingCharacters: 0 });
    const record = await repos.artifacts.get('artifact-1');
    expect(record?.lastExportedAt).toBe(T0 + 5000);
    expect(record?.stats.pages).toBe(9);
    expect((await repos.artifacts.exports(owner.id, 10)).map((entry) => entry.id)).toEqual([
      'export-1-' + String(T0 + 5000),
    ]);
    expect(await repos.artifacts.exportsOf('artifact-1')).toHaveLength(1);
  });

  it('soft-deletes, then purges the artifact with its revisions and exports', async () => {
    const { db, repos } = await database();
    const owner = profile('Ada');
    await repos.artifacts.save(recordOf(owner.id), documentOf('Doc'), 'Generated', 3);
    await repos.artifacts.logExport(exportOf(owner.id, 1, T0 + 1000), null);
    await repos.artifacts.remove('artifact-1');
    expect(await repos.artifacts.get('artifact-1')).toBeUndefined();
    expect(await repos.artifacts.list(owner.id)).toEqual([]);
    expect(await db.artifactRevisions.count()).toBe(1);

    expect(await purgeTombstones(db, 30, T0 + 31 * DAY)).toBe(1);
    expect(await db.artifacts.count()).toBe(0);
    expect(await db.artifactRevisions.count()).toBe(0);
    expect(await db.artifactExports.count()).toBe(0);
  });

  it('deletes every artifact row with the profile', async () => {
    const { db, repos } = await database();
    const owner = profile('Ada');
    await repos.profiles.put(owner);
    await repos.artifacts.save(recordOf(owner.id), documentOf('Doc'), 'Generated', 3);
    await repos.artifacts.logExport(exportOf(owner.id, 1, T0), null);
    await deleteProfileData(db, owner.id);
    expect(await db.artifacts.count()).toBe(0);
    expect(await db.artifactRevisions.count()).toBe(0);
    expect(await db.artifactExports.count()).toBe(0);
  });

  it('refuses a save over another profile’s artifact', async () => {
    const { repos } = await database();
    await repos.artifacts.save(recordOf('profile-a'), documentOf('Doc'), 'Generated', 3);
    await expect(repos.artifacts.save(recordOf('profile-b'), documentOf('Doc'), 'Generated', 3)).rejects.toThrow(
      /another profile/,
    );
  });

  it('round-trips artifacts, revisions and exports through a backup', async () => {
    const source = await database();
    const owner = profile('Ada');
    await source.repos.profiles.put(owner);
    await source.repos.artifacts.save(recordOf(owner.id), documentOf('Backed up'), 'Generated', 3);
    await source.repos.artifacts.logExport(exportOf(owner.id, 1, T0), { pages: 4, missingCharacters: 0 });
    const backup = await exportBackup(source.db, {
      profileIds: null,
      appVersion: 'test',
      contentVersion: 'seed',
      schemaVersion: SCHEMA_VERSION,
      now: T0,
    });
    expect(backup.manifest.tableCounts.artifacts).toBe(1);

    const target = await database();
    const report = await importBackup(target.db, backup.bytes, { mode: 'replace' });
    expect(report.issues).toEqual([]);
    expect(report.inserted.artifacts).toBe(1);
    expect(report.inserted.artifactRevisions).toBe(1);
    expect(report.inserted.artifactExports).toBe(1);
    expect((await target.repos.artifacts.document('artifact-1', 1))?.document.title).toBe('Backed up');
    expect((await target.repos.artifacts.get('artifact-1'))?.stats.pages).toBe(4);
  });
});
