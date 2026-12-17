import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { blankDefinition } from '@/engines/playbook/definition';
import type { SimEventEnvelope } from '@/engines/execution';
import {
  DbError,
  deleteProfileData,
  EMPTY_TRADE_FILTER,
  evictCaches,
  PLAYBOOK_CONFLICT,
  purgeTombstones,
  type DatasetChunkRecord,
  type DatasetRecord,
  type LabRunRecord,
  type SimSessionRecord,
} from '@/db';
import { newId } from '@/lib/ids';
import { DAY_MS } from '@/lib/time';
import { cardState, journalEntry, openTestDatabase, profile, T0 } from './fixtures';

let ctx: Awaited<ReturnType<typeof openTestDatabase>>;

beforeEach(async () => {
  ctx = await openTestDatabase();
});

afterEach(async () => {
  await ctx.close();
});

describe('profiles and settings', () => {
  it('stamps writes, lists newest first and soft-deletes', async () => {
    const a = profile('Ada');
    const b = { ...profile('Ben'), lastActiveAt: T0 + 1000 };
    await ctx.repos.profiles.put(a);
    await ctx.repos.profiles.put(b);

    ctx.clock.advance(5000);
    await ctx.repos.profiles.put({ ...a, name: 'Ada L.' });
    const stored = await ctx.repos.profiles.get(a.id);
    expect(stored?.rev).toBe(2);
    expect(stored?.createdAt).toBe(T0);
    expect(stored?.updatedAt).toBe(T0 + 5000);

    expect((await ctx.repos.profiles.list()).map((p) => p.name)).toEqual(['Ben', 'Ada L.']);

    await ctx.repos.profiles.remove(b.id);
    expect(await ctx.repos.profiles.get(b.id)).toBeUndefined();
    expect((await ctx.repos.profiles.list()).map((p) => p.name)).toEqual(['Ada L.']);
    expect((await ctx.db.profiles.get(b.id))?.deletedAt).toBe(T0 + 5000);
  });

  it('reads and writes key-value settings', async () => {
    await ctx.repos.settings.set('p1:layout', { panes: 2 });
    expect(await ctx.repos.settings.get<{ panes: number }>('p1:layout')).toEqual({ panes: 2 });
    await ctx.repos.settings.delete('p1:layout');
    expect(await ctx.repos.settings.get('p1:layout')).toBeUndefined();
  });
});

describe('journal', () => {
  it('pages newest first with a keyset cursor and no duplicates', async () => {
    const owner = profile();
    const entries = [0, 1, 2, 3, 4].map((i) => journalEntry(owner.id, { openedAt: T0 + i * 60_000 }));
    // Two entries share a timestamp to exercise the id tie-break.
    entries.push(journalEntry(owner.id, { openedAt: T0 + 2 * 60_000 }));
    await ctx.repos.journal.bulkPut(entries);
    await ctx.repos.journal.put(journalEntry('someone-else'));

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await ctx.repos.journal.list(owner.id, EMPTY_TRADE_FILTER, { limit: 2, cursor });
      seen.push(...page.items.map((entry) => entry.id));
      cursor = page.nextCursor;
    } while (cursor);

    expect(seen).toHaveLength(6);
    expect(new Set(seen).size).toBe(6);
    const times = await Promise.all(seen.map(async (id) => (await ctx.repos.journal.get(id))!.openedAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it('filters by field and text, counts, and mirrors the classification index', async () => {
    const owner = profile();
    await ctx.repos.journal.bulkPut([
      journalEntry(owner.id, { instrument: 'EURUSD', tags: ['london'], notes: 'Clean sweep of Asia high' }),
      journalEntry(owner.id, { instrument: 'NQ', direction: 'short' }),
      journalEntry(owner.id, { instrument: 'EURUSD', direction: 'short', deletedAt: T0 }),
    ]);

    const eurusd = { ...EMPTY_TRADE_FILTER, instruments: ['EURUSD'] };
    expect(await ctx.repos.journal.count(owner.id, eurusd)).toBe(1);
    expect(await ctx.repos.journal.count(owner.id, { ...EMPTY_TRADE_FILTER, directions: ['short'] })).toBe(1);
    const text = await ctx.repos.journal.list(
      owner.id,
      { ...EMPTY_TRADE_FILTER, text: 'asia HIGH' },
      { limit: 10, cursor: null },
    );
    expect(text.items).toHaveLength(1);
    expect(text.items[0]?.classification).toBe('sweep');
  });
});

describe('flashcards', () => {
  it('returns due cards that are not suspended or buried, and records reviews atomically', async () => {
    const owner = profile();
    await ctx.db.cardStates.bulkPut([
      cardState(owner.id, 'due', T0 - 1000),
      cardState(owner.id, 'future', T0 + DAY_MS),
      cardState(owner.id, 'suspended', T0 - 1000, { suspended: true }),
      cardState(owner.id, 'buried', T0 - 1000, { buriedUntil: T0 + 1000 }),
    ]);
    const due = await ctx.repos.cards.due(owner.id, T0, null, 10);
    expect(due.map((state) => state.cardId)).toEqual(['due']);
    expect(await ctx.repos.cards.due(owner.id, T0, 'deck-1', 10)).toHaveLength(1);

    const next = cardState(owner.id, 'due', T0 + 3 * DAY_MS);
    await ctx.repos.cards.recordReview(next, {
      id: 'log-1',
      profileId: owner.id,
      cardId: 'due',
      rating: 'good',
      reviewedAt: T0,
      elapsedMs: 4000,
      before: null,
      after: next.memory,
    });
    expect((await ctx.repos.cards.states(owner.id, ['due']))[0]?.due).toBe(T0 + 3 * DAY_MS);
    expect(await ctx.db.reviewLogs.count()).toBe(1);
  });
});

describe('playbooks', () => {
  const definition = (name: string) => ({ ...blankDefinition(name) });

  it('saves immutable numbered versions from the draft', async () => {
    const owner = profile();
    const created = await ctx.repos.playbooks.create({
      profileId: owner.id,
      name: 'NY open sweep',
      templateId: null,
      tags: [],
      draft: definition('NY open sweep'),
    });
    expect(created.status).toBe('draft');

    const first = await ctx.repos.playbooks.saveVersion(created.id, 'first', created.rev);
    expect(first.playbook.status).toBe('active');
    await expect(ctx.repos.playbooks.saveVersion(created.id, 'again')).rejects.toMatchObject({ code: 'invalid' });

    const drafted = await ctx.repos.playbooks.saveDraft(created.id, definition('NY open sweep v2'), first.playbook.rev);
    expect(drafted.name).toBe('NY open sweep v2');
    const second = await ctx.repos.playbooks.saveVersion(created.id, 'second', drafted.rev);

    expect([first.version.version, second.version.version]).toEqual([1, 2]);
    expect((await ctx.repos.playbooks.versions(created.id)).map((v) => v.changelog)).toEqual(['first', 'second']);
    const header = await ctx.repos.playbooks.get(created.id);
    expect(header?.currentVersionId).toBe(second.version.id);
    expect(header?.draft).toBeNull();
  });

  it('refuses a draft saved from a stale revision', async () => {
    const owner = profile();
    const created = await ctx.repos.playbooks.create({
      profileId: owner.id,
      name: 'Silver bullet',
      templateId: 'silver-bullet-fvg',
      tags: [],
      draft: definition('Silver bullet'),
    });
    await ctx.repos.playbooks.saveDraft(created.id, definition('From tab one'), created.rev);
    await expect(
      ctx.repos.playbooks.saveDraft(created.id, definition('From tab two'), created.rev),
    ).rejects.toMatchObject({ code: 'constraint', message: PLAYBOOK_CONFLICT });
    expect((await ctx.repos.playbooks.get(created.id))?.draft?.meta.name).toBe('From tab one');
  });

  it('duplicates, discards, archives and imports', async () => {
    const owner = profile();
    const created = await ctx.repos.playbooks.create({
      profileId: owner.id,
      name: 'Breaker',
      templateId: null,
      tags: ['continuation'],
      draft: definition('Breaker'),
    });
    const saved = await ctx.repos.playbooks.saveVersion(created.id, 'first', created.rev);
    const drafted = await ctx.repos.playbooks.saveDraft(created.id, definition('Breaker, tighter'), saved.playbook.rev);
    const kept = await ctx.repos.playbooks.discardDraft(created.id, drafted.rev);
    expect(kept.draft).toBeNull();
    expect(kept.name).toBe('Breaker');

    const copy = await ctx.repos.playbooks.duplicate(created.id, 'Breaker (copy)');
    expect(copy.currentVersion).toBe(0);
    expect(copy.draft?.meta.name).toBe('Breaker (copy)');

    await ctx.repos.playbooks.setStatus(created.id, 'archived');
    expect((await ctx.repos.playbooks.get(created.id))?.status).toBe('archived');

    const imported = await ctx.repos.playbooks.importPlaybook(owner.id, {
      name: 'Imported',
      tags: [],
      templateId: null,
      versions: [
        { version: 3, changelog: 'third', createdAt: T0 + 2, definition: definition('Imported') },
        { version: 1, changelog: 'first', createdAt: T0, definition: definition('Imported') },
      ],
      draft: null,
    });
    expect(imported.currentVersion).toBe(2);
    expect((await ctx.repos.playbooks.versions(imported.id)).map((v) => [v.version, v.changelog])).toEqual([
      [1, 'first'],
      [2, 'third'],
    ]);
    await ctx.repos.playbooks.remove(copy.id);
    expect((await ctx.repos.playbooks.list(owner.id)).map((item) => item.id)).not.toContain(copy.id);
    expect((await ctx.repos.playbooks.listAll(owner.id)).map((item) => item.id)).toContain(copy.id);
  });
});

describe('simulator', () => {
  it('appends events in sequence and rejects gaps', async () => {
    const owner = profile();
    const session = {
      id: 'sim-1',
      profileId: owner.id,
      mode: 'practice',
      name: 'Practice',
      config: {},
      status: 'running',
      lastSeq: 0,
      snapshot: null,
      result: null,
      endedAt: null,
      createdAt: T0,
      updatedAt: T0,
      rev: 1,
      deletedAt: null,
    } as unknown as SimSessionRecord;
    await ctx.repos.simulator.put(session);

    const event = (seq: number) =>
      ({
        id: `e${seq}`,
        sessionId: 'sim-1',
        seq,
        cursorTime: T0,
        recordedAt: T0,
        event: { type: 'noop' },
      }) as unknown as SimEventEnvelope;
    await ctx.repos.simulator.appendEvents([event(2), event(1)]);
    await expect(ctx.repos.simulator.appendEvents([event(4)])).rejects.toBeInstanceOf(DbError);
    await ctx.repos.simulator.appendEvents([event(3)]);

    expect((await ctx.repos.simulator.eventsAfter('sim-1', 1)).map((e) => e.seq)).toEqual([2, 3]);
    expect((await ctx.repos.simulator.get('sim-1'))?.lastSeq).toBe(3);

    // Header updates never move the log's sequence, whatever the caller passes.
    await ctx.repos.simulator.update('sim-1', {
      status: 'ended',
      endedAt: T0 + 1,
      lastSeq: 0,
    } as Parameters<typeof ctx.repos.simulator.update>[1]);
    const updated = await ctx.repos.simulator.get('sim-1');
    expect(updated).toMatchObject({ status: 'ended', endedAt: T0 + 1, lastSeq: 3 });
    await ctx.repos.simulator.appendEvents([event(4)]);

    // A save is the events and the header they lead to, in one write; a log that has moved on refuses both.
    await ctx.repos.simulator.appendEvents([event(5)], { status: 'running', endedAt: null });
    expect(await ctx.repos.simulator.get('sim-1')).toMatchObject({ status: 'running', endedAt: null, lastSeq: 5 });
    await expect(ctx.repos.simulator.appendEvents([event(5)], { status: 'ended' })).rejects.toMatchObject({
      code: 'constraint',
    });
    expect((await ctx.repos.simulator.get('sim-1'))?.status).toBe('running');

    await ctx.repos.simulator.remove('sim-1');
    expect(await ctx.repos.simulator.get('sim-1')).toBeUndefined();
    expect(await ctx.repos.simulator.eventsAfter('sim-1', 0)).toEqual([]);
    await expect(ctx.repos.simulator.update('sim-1', { status: 'running' })).rejects.toBeInstanceOf(DbError);
  });
});

describe('datasets', () => {
  it('reads a time range across chunks and refuses other timeframes', async () => {
    const owner = profile();
    const minute = 60_000;
    const chunk = (index: number, start: number, count: number): DatasetChunkRecord => {
      const t = Float64Array.from({ length: count }, (_, i) => start + i * minute);
      const values = Float64Array.from({ length: count }, (_, i) => index * 100 + i);
      return {
        id: `ds-1:${index}`,
        datasetId: 'ds-1',
        index,
        start,
        end: start + (count - 1) * minute,
        length: count,
        t: t.buffer,
        o: values.slice().buffer,
        h: values.slice().buffer,
        l: values.slice().buffer,
        c: values.slice().buffer,
        v: values.slice().buffer,
      };
    };
    const dataset: DatasetRecord = {
      id: 'ds-1',
      profileId: owner.id,
      name: 'EURUSD M1',
      instrument: 'EURUSD',
      source: 'csv',
      mappingId: null,
      baseTimeframe: 'M1',
      timeZone: 'UTC',
      rowCount: 10,
      range: { from: T0, to: T0 + 9 * minute },
      chunkCount: 2,
      checksum: 'abc',
      licence: null,
      importedAt: T0,
      createdAt: T0,
      updatedAt: T0,
      rev: 1,
      deletedAt: null,
    };
    await ctx.repos.datasets.writeWithChunks(dataset, [chunk(0, T0, 5), chunk(1, T0 + 5 * minute, 5)]);

    const bars = await ctx.repos.datasets.readRange('ds-1', { from: T0 + 3 * minute, to: T0 + 6 * minute }, 'M1');
    expect(bars.length).toBe(4);
    expect(Array.from(bars.c)).toEqual([3, 4, 100, 101]);
    await expect(ctx.repos.datasets.readRange('ds-1', dataset.range, 'H1')).rejects.toMatchObject({
      code: 'unsupported',
    });

    await ctx.repos.datasets.remove('ds-1');
    expect(await ctx.db.datasetChunks.count()).toBe(0);
  });
});

describe('caches, bookmarks and achievements', () => {
  it('evicts least recently used entries across both caches', async () => {
    const entry = (key: string, lastAccessed: number) => ({
      key,
      recipeId: 'r',
      seed: 1,
      generatorVersion: '1',
      rulebookVersion: '1',
      bundle: new ArrayBuffer(8),
      sizeBytes: 100,
      createdAt: T0,
      lastAccessed,
    });
    await ctx.db.scenarioCache.bulkPut([entry('old', 1), entry('new', 3)]);
    await ctx.db.analysisCache.put({
      key: 'mid',
      sourceKey: 's',
      timeframe: 'M15',
      rulebookVersion: '1',
      configHash: 'h',
      results: new ArrayBuffer(8),
      sizeBytes: 100,
      createdAt: T0,
      lastAccessed: 2,
    });
    expect(await evictCaches(ctx.db, 200)).toBe(1);
    expect(await ctx.db.scenarioCache.get('old')).toBeUndefined();
    expect(await ctx.db.analysisCache.get('mid')).toBeDefined();
  });

  it('toggles bookmarks and unlocks achievements once', async () => {
    const owner = profile();
    const bookmark = {
      id: 'b1',
      profileId: owner.id,
      targetType: 'concept' as const,
      targetId: 'liquidity-sweeps',
      label: 'Sweeps',
      href: '/concepts/liquidity-sweeps/',
      createdAt: T0,
    };
    expect(await ctx.repos.bookmarks.toggle(bookmark)).toBe(true);
    expect(await ctx.repos.bookmarks.toggle({ ...bookmark, id: 'b2' })).toBe(false);
    expect(await ctx.repos.bookmarks.list(owner.id)).toHaveLength(0);

    const achievement = {
      id: `${owner.id}:first-lesson`,
      profileId: owner.id,
      achievementId: 'first-lesson',
      unlockedAt: T0,
    };
    await ctx.repos.achievements.unlock(achievement);
    await ctx.repos.achievements.unlock({ ...achievement, unlockedAt: T0 + 1 });
    expect((await ctx.repos.achievements.list(owner.id))[0]?.unlockedAt).toBe(T0);
  });
});

describe('lab runs', () => {
  const run = (profileId: string, overrides: Partial<LabRunRecord> = {}): LabRunRecord => ({
    id: newId(),
    profileId,
    lab: 'map',
    settings: { lab: 'map', scope: { kind: 'all' }, level: 'standard', condition: null, rounds: 5, seed: 1 },
    status: 'finished',
    rounds: [],
    score: 60,
    versions: { generator: '1.6.0', lab: '1.0.0', content: 'test' },
    startedAt: T0,
    finishedAt: T0 + 60_000,
    updatedAt: T0 + 60_000,
    ...overrides,
  });

  it('lists finished runs newest first in pages, unfinished runs, and runs of one lab', async () => {
    const a = profile('A');
    const runs = [
      run(a.id, { finishedAt: T0 + 1000, score: 40 }),
      run(a.id, { finishedAt: T0 + 3000, score: 90, lab: 'plan' }),
      run(a.id, { finishedAt: T0 + 2000, score: 70 }),
      run(a.id, { status: 'in-progress', finishedAt: null, score: null, updatedAt: T0 + 5000 }),
      run('someone-else', { finishedAt: T0 + 4000 }),
    ];
    await ctx.repos.labRuns.bulkPut(runs);

    const first = await ctx.repos.labRuns.recent(a.id, { limit: 2, cursor: null });
    expect(first.items.map((item) => item.score)).toEqual([90, 70]);
    const second = await ctx.repos.labRuns.recent(a.id, { limit: 2, cursor: first.nextCursor });
    expect(second.items.map((item) => item.score)).toEqual([40]);
    expect(second.nextCursor).toBeNull();

    expect((await ctx.repos.labRuns.unfinished(a.id)).map((item) => item.id)).toEqual([runs[3]!.id]);
    expect((await ctx.repos.labRuns.byLab(a.id, 'map')).map((item) => item.score)).toEqual([70, 40]);

    await deleteProfileData(ctx.db, a.id);
    expect(await ctx.db.labRuns.count()).toBe(1);
  });

  it('saves a round only onto the run it was played on', async () => {
    const a = profile('A');
    const round = { score: 80 } as LabRunRecord['rounds'][number];
    const first = run(a.id, { status: 'in-progress', finishedAt: null, score: null, rounds: [round] });
    await ctx.repos.labRuns.saveRound(first, 0);
    await ctx.repos.labRuns.saveRound({ ...first, rounds: [round, round] }, 1);
    // Another tab still showing the run's first round answers it again: refused, the stored rounds are kept.
    await expect(
      ctx.repos.labRuns.saveRound({ ...first, rounds: [round, { ...round, score: 10 }] }, 1),
    ).rejects.toMatchObject({ code: 'constraint' });
    expect((await ctx.repos.labRuns.get(first.id))?.rounds).toHaveLength(2);
  });
});

describe('maintenance', () => {
  it('purges old tombstones only and deletes one profile without touching another', async () => {
    const a = profile('A');
    const b = profile('B');
    await ctx.repos.profiles.bulkPut([a, b]);
    await ctx.repos.journal.bulkPut([
      journalEntry(a.id, { deletedAt: T0 - 40 * DAY_MS }),
      journalEntry(a.id, { deletedAt: T0 - 5 * DAY_MS }),
      journalEntry(a.id),
      journalEntry(b.id),
    ]);
    await ctx.repos.settings.set(`${a.id}:layout`, 1);
    await ctx.repos.settings.set(`${b.id}:layout`, 2);

    expect(await purgeTombstones(ctx.db, 30, T0)).toBe(1);
    expect(await ctx.db.journalEntries.count()).toBe(3);

    await deleteProfileData(ctx.db, a.id);
    expect(await ctx.db.profiles.count()).toBe(1);
    expect(await ctx.db.journalEntries.count()).toBe(1);
    expect(await ctx.repos.settings.get(`${a.id}:layout`)).toBeUndefined();
    expect(await ctx.repos.settings.get(`${b.id}:layout`)).toBe(2);
  });
});
