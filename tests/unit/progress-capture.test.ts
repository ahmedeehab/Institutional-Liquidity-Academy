/**
 * Capturing progress (Phase 13): active time per day and area, the activity clock's visibility and idle rules,
 * concept views, practice answers and card ratings in the learning record, and the tracker that writes mastery and
 * unlocks achievements.
 */

import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  getRepositories,
  IlaDatabase,
  setDatabaseForTests,
  type ActivityDayRecord,
  type LabRunRecord,
  type SimSessionRecord,
} from '@/db';
import type { ActivityIncrement } from '@/db/repositories/types';
import type { QuestionItem } from '@/engines/content';
import { ActivityClock, activityAreaOf, IDLE_MS } from '@/lib/activity-clock';
import { appEvents } from '@/lib/event-bus';
import { logCardReview, logConceptView, logPracticeAnswer, practiceQuizId } from '@/lib/progress-log';
import { runProgressTracker } from '@/lib/progress-tracker';
import { openTestDatabase } from './db/fixtures';

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 16, 10, 0, 0);

describe('active time in the database', () => {
  it('adds time by area in one record a day, keeping the earliest start', async () => {
    const test = await openTestDatabase();
    const add = (byArea: ActivityIncrement['byArea'], at: number, since?: number) =>
      test.repos.activity.add({ profileId: 'p1', day: '2026-12-16', byArea, goalMinutes: 20, at, since });
    await add({}, T, T - 5_000);
    await add({ lab: 60_000 }, T + 60_000);
    const record = await add({ lab: 30_000, library: 15_000, practice: Number.NaN }, T + 120_000);
    expect(record).toMatchObject({
      id: 'p1:2026-12-16',
      activeMs: 105_000,
      byArea: { lab: 90_000, library: 15_000 },
      firstAt: T - 5_000,
      lastAt: T + 120_000,
      goalMinutes: 20,
    });
    await test.repos.activity.add({
      profileId: 'p1',
      day: '2026-12-17',
      byArea: { lab: 1 },
      goalMinutes: 30,
      at: T + DAY,
    });
    await test.repos.activity.add({ profileId: 'p2', day: '2026-12-16', byArea: { lab: 1 }, goalMinutes: 30, at: T });
    expect((await test.repos.activity.range('p1', '2026-12-16', '2026-12-17')).map((day) => day.day)).toEqual([
      '2026-12-16',
      '2026-12-17',
    ]);
    expect(await test.repos.activity.all('p2')).toHaveLength(1);
    await test.close();
  });
});

describe('the progress reads in the database', () => {
  it('lists every run and live session, counts stored scans, and unlocks an achievement once', async () => {
    const test = await openTestDatabase();
    const { repos } = test;
    const session = (id: string) =>
      ({
        id,
        profileId: 'p1',
        mode: 'challenge',
        name: id,
        config: {},
        status: 'ended',
        lastSeq: 0,
        snapshot: null,
        result: null,
        endedAt: T,
        createdAt: T,
        updatedAt: T,
        rev: 1,
        deletedAt: null,
      }) as unknown as SimSessionRecord;
    await repos.simulator.put(session('kept'));
    await repos.simulator.put(session('deleted'));
    await repos.simulator.remove('deleted');
    expect((await repos.simulator.all('p1')).map((item) => item.id)).toEqual(['kept']);

    const run = (id: string, status: LabRunRecord['status'], startedAt: number) =>
      ({ id, profileId: 'p1', lab: 'map', status, rounds: [], startedAt, finishedAt: null }) as unknown as LabRunRecord;
    await repos.labRuns.put(run('second', 'finished', T + 1));
    await repos.labRuns.put(run('first', 'in-progress', T));
    expect((await repos.labRuns.all('p1')).map((item) => item.id)).toEqual(['first', 'second']);

    await repos.settings.set('p1:playbook.scan.v1', {});
    await repos.settings.set('p1:playbook.scan.v2', {});
    await repos.settings.set('p2:playbook.scan.v1', {});
    expect(await repos.settings.countPrefix('p1:playbook.scan.')).toBe(2);

    const record = { id: 'p1:first-answer', profileId: 'p1', achievementId: 'first-answer', unlockedAt: T };
    expect(await repos.achievements.unlockMany([record, record])).toHaveLength(1);
    expect(await repos.achievements.unlockMany([{ ...record, unlockedAt: T + DAY }])).toEqual([]);
    expect((await repos.achievements.list('p1'))[0]?.unlockedAt).toBe(T);
    await test.close();
  });
});

class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
  show(state: DocumentVisibilityState) {
    this.visibilityState = state;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

describe('the activity clock', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function setup(start = T) {
    vi.useFakeTimers({ now: start });
    const doc = new FakeDocument();
    const win = new EventTarget();
    const totals = new Map<string, ActivityDayRecord>();
    const write = vi.fn((increment: ActivityIncrement) => {
      const current = totals.get(increment.day);
      const byArea = { ...current?.byArea };
      let added = 0;
      for (const [area, ms] of Object.entries(increment.byArea)) {
        byArea[area as keyof typeof byArea] = (byArea[area as keyof typeof byArea] ?? 0) + (ms ?? 0);
        added += ms ?? 0;
      }
      const record: ActivityDayRecord = {
        id: `p1:${increment.day}`,
        profileId: 'p1',
        day: increment.day,
        activeMs: (current?.activeMs ?? 0) + added,
        byArea,
        goalMinutes: increment.goalMinutes,
        firstAt: Math.min(current?.firstAt ?? Infinity, increment.since ?? increment.at),
        lastAt: increment.at,
        updatedAt: increment.at,
      };
      totals.set(increment.day, record);
      return Promise.resolve(record);
    });
    const flushed = vi.fn();
    const clock = new ActivityClock({
      profileId: 'p1',
      zone: 'UTC',
      goalMinutes: () => 20,
      write,
      onFlushed: flushed,
      doc: doc as unknown as Document,
      win: win as unknown as Window,
    });
    const input = () => win.dispatchEvent(new Event('pointerdown'));
    return { clock, doc, win, totals, write, flushed, input };
  }

  it('counts visible time, stops two minutes after the last input and resumes on the next', async () => {
    const { clock, totals, input } = setup();
    clock.setArea('lab');
    clock.start(T);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(totals.get('2026-12-16')?.byArea.lab).toBe(60_000);
    // No input: counting stops at two minutes.
    await vi.advanceTimersByTimeAsync(120_000);
    await clock.flush();
    expect(totals.get('2026-12-16')?.activeMs).toBe(IDLE_MS);
    input();
    await vi.advanceTimersByTimeAsync(30_000);
    await clock.flush();
    expect(totals.get('2026-12-16')?.activeMs).toBe(IDLE_MS + 30_000);
    // The day was marked when the clock started, before any time was written.
    expect(totals.get('2026-12-16')?.firstAt).toBe(T);
    await clock.stop();
  });

  it('pauses while the page is hidden or the window has lost focus, and books time to the area on screen', async () => {
    const { clock, doc, win, totals, input } = setup();
    clock.setArea('library');
    clock.start(T);
    await vi.advanceTimersByTimeAsync(20_000);
    doc.show('hidden');
    await vi.advanceTimersByTimeAsync(90_000);
    doc.show('visible');
    clock.setArea('practice');
    await vi.advanceTimersByTimeAsync(10_000);
    win.dispatchEvent(new Event('blur'));
    await vi.advanceTimersByTimeAsync(50_000);
    win.dispatchEvent(new Event('focus'));
    input();
    await vi.advanceTimersByTimeAsync(5_000);
    await clock.stop();
    expect(totals.get('2026-12-16')?.byArea).toEqual({ library: 20_000, practice: 15_000 });
  });

  it('books time to the calendar day it was spent on', async () => {
    const { clock, totals, input } = setup(Date.UTC(2026, 11, 16, 23, 59, 0));
    clock.setArea('simulator');
    clock.start(Date.UTC(2026, 11, 16, 23, 59, 0));
    for (let second = 0; second < 120; second += 10) {
      input();
      await vi.advanceTimersByTimeAsync(10_000);
    }
    await clock.stop();
    expect(totals.get('2026-12-16')?.activeMs).toBe(60_000);
    expect(totals.get('2026-12-17')?.activeMs).toBe(60_000);
  });

  it('maps routes to areas', () => {
    expect(activityAreaOf('/concepts/liquidity-sweeps/practice/')).toBe('library');
    expect(activityAreaOf('/lab/play/')).toBe('lab');
    expect(activityAreaOf('/replay/')).toBe('simulator');
    expect(activityAreaOf('/journal/entry/')).toBe('journal');
    expect(activityAreaOf('/')).toBe('other');
  });
});

function question(id: string, correctOption: string, overrides: Partial<QuestionItem> = {}): QuestionItem {
  return {
    id,
    type: 'single-choice',
    status: 'published',
    version: 1,
    stem: `Which is **${id}**?`,
    media: null,
    options: [
      { id: 'a', text: 'A', feedback: null },
      { id: 'b', text: 'B', feedback: null },
    ],
    answer: { type: 'single-choice', optionId: correctOption },
    tolerance: null,
    explanation: 'Because.',
    revealOverlays: [],
    hints: [],
    tags: {
      conceptIds: ['liquidity-sweeps'],
      archetype: null,
      condition: null,
      timeframe: null,
      classification: 'sweep',
      difficulty: 2,
      cognitiveLevel: 'understand',
    },
    points: 1,
    timeLimitSec: null,
    ...overrides,
  };
}

describe('recording learning', () => {
  const db = new IlaDatabase('progress-capture-test');
  const context = { profileId: 'p1', zone: 'UTC', goalMinutes: 20 };
  const questions = [question('q1', 'a'), question('q2', 'b')];

  beforeAll(() => {
    setDatabaseForTests(db);
  });
  afterAll(async () => {
    db.close();
    await IlaDatabase.delete('progress-capture-test');
    setDatabaseForTests(null);
  });

  it('records a concept view once a day', async () => {
    const recorded = vi.fn();
    const off = appEvents.on('progress.recorded', recorded);
    await logConceptView(context, 'liquidity-sweeps', T);
    await logConceptView(context, 'liquidity-sweeps', T + 3_600_000);
    await logConceptView(context, 'liquidity-sweeps', T + DAY);
    off();
    const views = (await getRepositories().progress.listSince('p1', 0)).filter((event) => event.verb === 'viewed');
    expect(views).toHaveLength(2);
    expect(recorded).toHaveBeenCalledTimes(2);
  });

  it('keeps the first answer to each question, finishes the attempt, and updates the question statistics', async () => {
    const answer = (questionId: string, optionId: string, correct: boolean, now: number, attemptId = 'attempt-1') =>
      logPracticeAnswer(
        context,
        {
          conceptId: 'liquidity-sweeps',
          conceptTitle: 'Liquidity sweeps',
          attemptId,
          startedAt: T,
          questions,
          questionId,
          response: { type: 'single-choice', optionId },
          correct,
          timeMs: 7_000,
        },
        now,
      );
    await answer('q1', 'a', true, T + 10_000);
    await answer('q1', 'b', false, T + 20_000);
    const repos = getRepositories();
    let attempt = await repos.quizzes.get('attempt-1');
    expect(attempt).toMatchObject({ status: 'in-progress', quizId: practiceQuizId('liquidity-sweeps') });
    expect(attempt?.responses).toHaveLength(1);
    expect(attempt?.assembled.items.map((item) => item.explanation)).toEqual(['', '']);

    await answer('q2', 'a', false, T + 30_000);
    attempt = await repos.quizzes.get('attempt-1');
    expect(attempt).toMatchObject({ status: 'finished', finishedAt: T + 30_000 });
    expect(attempt?.result).toMatchObject({ score: 50, points: 1, maxPoints: 2 });
    expect(attempt?.result?.conceptBreakdown['liquidity-sweeps']).toEqual({ correct: 1, total: 2 });
    const answered = (await repos.progress.listSince('p1', 0)).filter((event) => event.verb === 'answered');
    expect(answered.map((event) => [event.objectId, event.result.success])).toEqual([
      ['q1', true],
      ['q2', false],
    ]);
    expect(answered[0]?.context).toMatchObject({ source: 'quiz', classification: 'sweep' });
    const [stats] = await repos.quizzes.stats('p1', ['q1']);
    expect(stats).toMatchObject({ attempts: 1, correct: 1, averageTimeMs: 7_000 });

    // A new visit leaves an unfinished one behind as abandoned.
    await answer('q1', 'a', true, T + 40_000, 'attempt-2');
    await answer('q1', 'a', true, T + 50_000, 'attempt-3');
    expect((await repos.quizzes.get('attempt-2'))?.status).toBe('abandoned');
    expect((await repos.quizzes.all('p1')).map((item) => item.id)).toEqual(['attempt-1', 'attempt-2', 'attempt-3']);
  });

  it('records flashcard ratings', async () => {
    await logCardReview(
      context,
      {
        cardId: 'card-1',
        conceptIds: ['liquidity-sweeps'],
        archetype: null,
        condition: null,
        timeframe: null,
        known: false,
      },
      T + 60_000,
    );
    const cards = (await getRepositories().progress.listSince('p1', 0)).filter((event) => event.objectType === 'card');
    expect(cards).toHaveLength(1);
    expect(cards[0]?.result).toMatchObject({ success: false, response: { rating: 'again' } });
  });

  it('writes mastery and unlocks achievements once', async () => {
    const first = await runProgressTracker(context, T + 2 * DAY);
    expect(first.firstRun).toBe(true);
    expect(first.unlocked.map((definition) => definition.id)).toEqual(['first-concept', 'first-answer']);
    const mastery = await getRepositories().mastery.get('p1', 'liquidity-sweeps');
    expect(mastery).toMatchObject({ id: 'p1:liquidity-sweeps', profileId: 'p1', level: 'practising' });
    expect(mastery?.evidenceCount).toBe(5);
    const second = await runProgressTracker(context, T + 2 * DAY + 1);
    expect(second.unlocked).toEqual([]);
    expect(second.written).toBe(0);
    expect((await getRepositories().achievements.list('p1')).map((record) => record.unlockedAt)).toEqual([
      T + 2 * DAY,
      T + 2 * DAY,
    ]);
  });
});
