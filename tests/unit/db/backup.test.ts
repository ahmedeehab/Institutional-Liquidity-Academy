import { afterEach, describe, expect, it } from 'vitest';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { exportBackup, importBackup, SCHEMA_VERSION, type AttachmentRecord } from '@/db';
import { journalEntry, openTestDatabase, profile, T0 } from './fixtures';

const open: Awaited<ReturnType<typeof openTestDatabase>>[] = [];
async function database() {
  const ctx = await openTestDatabase();
  open.push(ctx);
  return ctx;
}

afterEach(async () => {
  while (open.length > 0) await open.pop()?.close();
});

const exportOptions = {
  profileIds: null,
  appVersion: 'test',
  contentVersion: 'seed',
  schemaVersion: SCHEMA_VERSION,
  now: T0,
};

describe('backup', () => {
  it('round-trips profiles, records, blobs and typed arrays', async () => {
    const source = await database();
    const owner = profile('Ada');
    await source.repos.profiles.put(owner);
    const entry = journalEntry(owner.id, { notes: 'Swept London low' });
    await source.repos.journal.put(entry);
    const attachment: AttachmentRecord = {
      id: 'att-1',
      profileId: owner.id,
      ownerType: 'journal-entry',
      ownerId: entry.id,
      mime: 'image/png',
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }),
      thumbnail: null,
      width: 2,
      height: 2,
      bytes: 4,
      createdAt: T0,
    };
    await source.db.attachments.put(attachment);
    await source.repos.settings.set(`${owner.id}:layout`, { panes: 2 });
    await source.repos.activity.add({
      profileId: owner.id,
      day: '2026-12-01',
      byArea: { lab: 600_000 },
      goalMinutes: 20,
      at: T0,
    });

    const backup = await exportBackup(source.db, exportOptions);
    expect(backup.fileName).toMatch(/^ila-backup-\d{4}-\d{2}-\d{2}-\d{4}\.ila-backup$/);
    expect(backup.manifest.profileIds).toEqual([owner.id]);
    expect(backup.manifest.attachmentCount).toBe(1);

    const target = await database();
    const report = await importBackup(target.db, backup.bytes, { mode: 'replace' });
    expect(report.issues).toEqual([]);
    expect(report.inserted.journalEntries).toBe(1);
    expect(report.inserted.activity).toBe(1);
    expect((await target.repos.activity.get(owner.id, '2026-12-01'))?.byArea).toEqual({ lab: 600_000 });

    expect((await target.repos.journal.get(entry.id))?.notes).toBe('Swept London low');
    expect(await target.repos.settings.get(`${owner.id}:layout`)).toEqual({ panes: 2 });
    const restored = await target.db.attachments.get('att-1');
    expect(Array.from(new Uint8Array(await restored!.blob.arrayBuffer()))).toEqual([1, 2, 3, 4]);
  });

  it('merges by updatedAt: newer wins, older is skipped, missing is added', async () => {
    const source = await database();
    const owner = profile('Ada');
    await source.repos.profiles.put(owner);
    const shared = journalEntry(owner.id, { notes: 'from backup' });
    const added = journalEntry(owner.id);
    await source.repos.journal.bulkPut([shared, added]);
    const backup = await exportBackup(source.db, exportOptions);

    const target = await database();
    await target.repos.profiles.put(owner);
    target.clock.advance(60_000);
    await target.repos.journal.put({ ...shared, notes: 'edited later on this device' });

    const report = await importBackup(target.db, backup.bytes, { mode: 'merge' });
    expect(report.inserted.journalEntries).toBe(1);
    expect(report.skipped.journalEntries).toBe(1);
    expect((await target.repos.journal.get(shared.id))?.notes).toBe('edited later on this device');
    expect(await target.repos.journal.get(added.id)).toBeDefined();
  });

  it('rejects files that are not backups, and backups from a newer schema', async () => {
    const target = await database();
    await expect(importBackup(target.db, strToU8('not a zip'), { mode: 'merge' })).rejects.toMatchObject({
      code: 'invalid',
    });

    const source = await database();
    await source.repos.profiles.put(profile());
    const backup = await exportBackup(source.db, exportOptions);
    const files = unzipSync(backup.bytes);
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json'])) as { schemaVersion: number };
    files['manifest.json'] = strToU8(JSON.stringify({ ...manifest, schemaVersion: SCHEMA_VERSION + 1 }));
    await expect(importBackup(target.db, zipSync(files), { mode: 'merge' })).rejects.toMatchObject({ code: 'version' });
  });
});
