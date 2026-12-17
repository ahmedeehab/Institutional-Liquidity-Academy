/**
 * The progress engine (Phase 13): calendar days and ISO weeks in a zone, streaks with goals and freezes, weekly and
 * monthly totals, quiz history, recognition matrices, simulator and journal statistics, facts and achievements.
 */

import { describe, expect, it } from 'vitest';
import type { JournalEntryLike } from '@/engines/journal/types';
import {
  ACHIEVEMENTS,
  achievementStatuses,
  addMonths,
  attemptSummary,
  commonestConfusions,
  dailyTotals,
  dayOf,
  daysBetween,
  isoWeekOf,
  isoWeekStart,
  journalStats,
  legacyDays,
  monthEnd,
  newlyUnlocked,
  nextAchievements,
  periodFromKey,
  periodRange,
  periodSummary,
  plainText,
  practiceStats,
  progressFacts,
  recognitionStats,
  shiftPeriod,
  simulatorStats,
  streakCalendar,
  streakSummary,
  weekStartOf,
  type ActivityDay,
  type AttemptInput,
  type LabRunInput,
  type LearningStatement,
  type ProgressSources,
  type SimSessionInput,
  type StreakInput,
} from '@/engines/progress';

const at = (iso: string) => Date.parse(iso);

function statement(overrides: Partial<LearningStatement> & Pick<LearningStatement, 'at' | 'verb' | 'objectType'>) {
  return {
    objectId: 'object',
    conceptIds: ['liquidity-sweeps'],
    result: { score: null, success: null, durationMs: null, response: null },
    context: { source: 'quiz', archetype: null, condition: null, timeframe: null, classification: null },
    ...overrides,
  } satisfies LearningStatement;
}

function day(date: string, minutes: number, goalMinutes = 20, byArea: ActivityDay['byArea'] = {}): ActivityDay {
  return { day: date, activeMs: minutes * 60_000, byArea, goalMinutes };
}

function sources(overrides: Partial<ProgressSources> = {}): ProgressSources {
  return {
    statements: [],
    activity: [],
    trackingSince: null,
    attempts: [],
    labRuns: [],
    simSessions: [],
    journal: [],
    reviewNotes: [],
    playbookVersions: 0,
    playbookScans: 0,
    achievements: [],
    ...overrides,
  };
}

describe('calendar days', () => {
  it('reads the day in the profile’s zone', () => {
    expect(dayOf(at('2026-12-16T22:30:00Z'), 'UTC')).toBe('2026-12-16');
    expect(dayOf(at('2026-12-16T22:30:00Z'), 'Africa/Cairo')).toBe('2026-12-17');
    expect(dayOf(at('2026-12-16T03:00:00Z'), 'America/New_York')).toBe('2026-12-15');
    expect(dayOf(at('2026-12-16T12:00:00Z'), 'Not/AZone')).toBe('2026-12-16');
  });

  it('numbers ISO weeks by their Thursday and finds their Monday', () => {
    expect(isoWeekOf('2026-12-16')).toBe('2026-W51');
    expect(isoWeekOf('2027-01-01')).toBe('2026-W53');
    expect(isoWeekOf('2027-01-04')).toBe('2027-W01');
    expect(isoWeekOf('2026-01-01')).toBe('2026-W01');
    expect(weekStartOf('2026-12-16')).toBe('2026-12-14');
    expect(isoWeekStart('2026-W53')).toBe('2026-12-28');
    expect(isoWeekStart('2027-W53')).toBeNull();
    expect(isoWeekStart('nonsense')).toBeNull();
  });

  it('handles months and spans', () => {
    expect(monthEnd('2026-02')).toBe('2026-02-28');
    expect(monthEnd('2028-02')).toBe('2028-02-29');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(daysBetween('2026-12-01', '2026-12-16')).toBe(15);
  });
});

describe('streaks', () => {
  // Week 50 runs 7–13 December, week 51 from the 14th; today is Wednesday the 16th.
  const input: StreakInput = {
    days: [
      day('2026-12-07', 25),
      day('2026-12-08', 30),
      day('2026-12-09', 5),
      day('2026-12-10', 21),
      day('2026-12-12', 20),
      day('2026-12-13', 20),
      day('2026-12-15', 40),
      day('2026-12-16', 10),
    ],
    legacy: new Set(),
    goalMinutes: 20,
    today: '2026-12-16',
  };

  it('counts met days, spends one freeze a week, and never breaks on today', () => {
    const summary = streakSummary(input);
    expect(summary.current).toBe(3);
    expect(summary.longest).toBe(3);
    expect(summary.frozenDays).toEqual(['2026-12-14']);
    expect(summary.freezeAvailable).toBe(false);
    expect(summary.goalDays).toBe(6);
    expect(summary.todayMinutes).toBe(10);
    expect(summary.todayMet).toBe(false);
    expect(summary.totalMinutes).toBe(171);
  });

  it('marks each day of the calendar', () => {
    const statuses = streakCalendar(input, '2026-12-07', '2026-12-17').map((item) => item.status);
    expect(statuses).toEqual([
      'met',
      'met',
      'frozen',
      'met',
      'missed',
      'met',
      'met',
      'frozen',
      'met',
      'today',
      'future',
    ]);
  });

  it('adds today once its goal is met', () => {
    const summary = streakSummary({ ...input, days: [...input.days.slice(0, -1), day('2026-12-16', 20)] });
    expect(summary.current).toBe(4);
    expect(summary.longest).toBe(4);
    expect(summary.todayMet).toBe(true);
  });

  it('judges each past day by the goal in force that day', () => {
    const summary = streakSummary({
      days: [day('2026-12-14', 12, 10), day('2026-12-15', 12, 30)],
      legacy: new Set(),
      goalMinutes: 30,
      today: '2026-12-16',
    });
    expect(summary.current).toBe(1);
    expect(summary.frozenDays).toEqual(['2026-12-15']);
  });

  it('counts days with statements from before time tracking began', () => {
    const times = [at('2026-12-14T09:00:00Z'), at('2026-12-15T09:00:00Z'), at('2026-12-16T09:00:00Z')];
    const legacy = legacyDays(times, at('2026-12-16T08:00:00Z'), (time) => dayOf(time, 'UTC'));
    expect([...legacy]).toEqual(['2026-12-14', '2026-12-15']);
    const summary = streakSummary({ days: [day('2026-12-16', 3)], legacy, goalMinutes: 20, today: '2026-12-16' });
    expect(summary.current).toBe(2);
    expect(legacyDays(times, null, (time) => dayOf(time, 'UTC')).size).toBe(3);
  });
});

describe('weekly and monthly progress', () => {
  const progress = sources({
    statements: [
      statement({
        at: at('2026-12-15T10:00:00Z'),
        verb: 'answered',
        objectType: 'question',
        result: { score: 1, success: true, durationMs: 9000, response: { type: 'single-choice' } },
      }),
      statement({
        at: at('2026-12-15T10:01:00Z'),
        verb: 'answered',
        objectType: 'question',
        result: { score: 0, success: false, durationMs: 9000, response: { type: 'single-choice' } },
      }),
      statement({
        at: at('2026-12-15T09:00:00Z'),
        verb: 'viewed',
        objectType: 'concept',
        conceptIds: ['order-blocks'],
      }),
      statement({
        at: at('2026-12-16T11:00:00Z'),
        verb: 'traded',
        objectType: 'trade',
        objectId: 'sim:s1:t1',
        result: { score: 0.8, success: true, durationMs: 1, response: { rMultiple: 2 } },
      }),
      statement({ at: at('2026-12-16T12:00:00Z'), verb: 'reviewed', objectType: 'trade', objectId: 'journal:e1' }),
    ],
    activity: [day('2026-12-15', 25, 20, { lab: 15 * 60_000, library: 10 * 60_000 })],
    trackingSince: at('2026-12-15T08:00:00Z'),
    labRuns: [
      {
        id: 'run-1',
        lab: 'classify',
        status: 'finished',
        score: 70,
        startedAt: at('2026-12-15T10:00:00Z'),
        finishedAt: at('2026-12-16T10:00:00Z'),
        rounds: [labRound(80, at('2026-12-15T10:05:00Z')), labRound(60, at('2026-12-16T10:05:00Z'))],
      },
    ],
    journal: [
      {
        id: 'e1',
        kind: 'sim',
        status: 'closed',
        openedAt: at('2026-12-14T09:00:00Z'),
        closedAt: at('2026-12-15T09:00:00Z'),
        outcome: { rMultiple: 1.5 },
        review: { status: 'reviewed', reviewedAt: at('2026-12-16T12:00:00Z') },
        plan: { playbookVersionId: null, checklist: {} },
      },
    ],
    achievements: [{ achievementId: 'first-concept', unlockedAt: at('2026-12-15T09:00:00Z') }],
  });
  const clock = { zone: 'UTC', now: at('2026-12-16T18:00:00Z'), goalMinutes: 20 };

  it('sums every source over the ISO week', () => {
    const totals = dailyTotals(progress, clock);
    const week = periodSummary(periodRange('week', '2026-12-16'), totals);
    expect(week.range).toMatchObject({ key: '2026-W51', start: '2026-12-14', end: '2026-12-20' });
    expect(week.minutes).toBe(25);
    expect(week.goalDays).toBe(1);
    expect(week.questions).toBe(2);
    expect(week.questionAccuracy).toBe(50);
    expect(week.labRounds).toBe(2);
    expect(week.labAverage).toBe(70);
    expect(week.labPassRate).toBe(50);
    expect(week.simTrades).toBe(1);
    expect(week.simR).toBe(2);
    expect(week.simAverageProcess).toBe(80);
    expect(week.journalEntries).toBe(1);
    expect(week.journalR).toBe(1.5);
    expect(week.reviews).toBe(1);
    expect(week.conceptsViewed).toBe(1);
    expect(week.achievements).toBe(1);
    expect(week.byArea).toEqual({ lab: 15, library: 10 });
    expect(week.activeDays).toBe(3);
  });

  it('moves between periods and reads their keys', () => {
    const month = periodRange('month', '2026-12-16');
    expect(month).toMatchObject({ key: '2026-12', start: '2026-12-01', end: '2026-12-31' });
    expect(shiftPeriod(month, -1)).toMatchObject({ key: '2026-11', end: '2026-11-30' });
    expect(shiftPeriod(periodRange('week', '2026-12-16'), 2).key).toBe('2026-W53');
    expect(periodFromKey('week', '2026-W50')?.start).toBe('2026-12-07');
    expect(periodFromKey('month', '2026-13')).toBeNull();
    const totals = dailyTotals(progress, clock);
    expect(periodSummary(month, totals).days).toHaveLength(31);
  });
});

function labRound(
  score: number,
  answeredAt: number,
  overrides: Partial<LabRunInput['rounds'][number]> = {},
): LabRunInput['rounds'][number] {
  return {
    cell: { conceptId: 'liquidity-sweeps', condition: 'trending', archetype: 'clean', seed: 1 },
    timeframe: 'M15',
    response: { lab: 'classify', cls: 'sweep' },
    score,
    parts: [],
    elapsedMs: 8000,
    answeredAt,
    ...overrides,
  };
}

function attempt(overrides: Partial<AttemptInput> = {}): AttemptInput {
  const item = (id: string, archetype: 'clean' | 'trap' | 'failed' | null = null) => ({
    instanceId: id,
    questionId: id,
    type: 'single-choice',
    stem: `**What** is ${id}?`,
    answerKey: { type: 'single-choice' },
    tags: { conceptIds: ['liquidity-sweeps'], archetype, condition: null },
  });
  return {
    id: 'attempt-1',
    quizId: 'practice:liquidity-sweeps',
    mode: 'practice',
    status: 'finished',
    assembled: { title: 'Liquidity sweeps: self-check', items: [item('q1'), item('q2'), item('q3')] },
    responses: [],
    startedAt: at('2026-12-16T10:00:00Z'),
    finishedAt: at('2026-12-16T10:05:00Z'),
    ...overrides,
  };
}

const answer = (instanceId: string, correct: boolean, timeMs = 5000) => ({
  instanceId,
  response: { type: 'single-choice' },
  correct,
  timeMs,
});

describe('quiz history', () => {
  it('counts the first answer to each question and flags stale attempts', () => {
    const now = at('2026-12-16T20:00:00Z');
    const stats = practiceStats(
      [
        attempt({ responses: [answer('q1', true), answer('q2', true), answer('q3', true)] }),
        attempt({
          id: 'attempt-2',
          status: 'in-progress',
          finishedAt: null,
          startedAt: at('2026-12-15T08:00:00Z'),
          responses: [answer('q1', true), answer('q1', false), answer('q2', false)],
        }),
      ],
      now,
    );
    expect(stats.questions).toBe(5);
    expect(stats.correct).toBe(4);
    expect(stats.accuracy?.rate).toBeCloseTo(0.8);
    expect(stats.perfectAttempts).toBe(1);
    expect(stats.distinctQuestions).toBe(3);
    expect(stats.attempts.map((item) => item.status)).toEqual(['finished', 'abandoned']);
    expect(stats.attempts[1]).toMatchObject({ answered: 2, correct: 1, score: 50 });
    expect(stats.missed.map((item) => item.questionId)).toEqual(['q2']);
    expect(stats.byType['single-choice']).toEqual({ answered: 5, correct: 4 });
  });

  it('scores a finished attempt on all its questions', () => {
    const summary = attemptSummary(
      attempt({ responses: [answer('q1', true), answer('q2', false), answer('q3', true)] }),
      0,
    );
    expect(summary.score).toBe(67);
    expect(summary.items[0]?.stem).toBe('What is q1?');
    expect(plainText('A [link](https://x.y) and `code`')).toBe('A link and code');
  });
});

describe('pattern recognition', () => {
  const runs: LabRunInput[] = [
    {
      id: 'classify-run',
      lab: 'classify',
      status: 'finished',
      score: 57,
      startedAt: 1,
      finishedAt: 2,
      rounds: [
        labRound(100, 10, {
          cell: { conceptId: 'liquidity-sweeps', condition: 'trending', archetype: 'trap', seed: 1 },
          truth: { lab: 'classify', cls: 'sweep' },
        }),
        labRound(0, 20, { truth: { lab: 'classify', cls: 'grab' } }),
        // Saved before v0.13.0: no truth, but its class part tells whether the class was right.
        labRound(70, 30, { parts: [{ id: 'class', points: 70, max: 70 }] }),
      ],
    },
    {
      id: 'grade-run',
      lab: 'grade',
      status: 'finished',
      score: 40,
      startedAt: 3,
      finishedAt: 4,
      rounds: [
        labRound(40, 40, { response: { lab: 'grade' }, truth: { lab: 'grade', grade: 'A', learnerGrade: 'B' } }),
      ],
    },
  ];
  const attempts: AttemptInput[] = [
    attempt({
      assembled: {
        title: 'Reclaims',
        items: [
          {
            instanceId: 'chart',
            questionId: 'chart',
            type: 'classify-event',
            stem: 'Classify the take',
            answerKey: { type: 'classify-event', class: 'reclaim' },
            tags: { conceptIds: ['reclaims'], archetype: 'failed', condition: 'news' },
          },
        ],
      },
      responses: [
        { instanceId: 'chart', response: { type: 'classify-event', class: 'reclaim' }, correct: true, timeMs: 1 },
      ],
    }),
  ];

  it('builds the class and grade matrices from rounds with their truth and from chart questions', () => {
    const stats = recognitionStats(runs, attempts);
    expect(stats.rounds).toBe(4);
    expect(stats.classes.total).toBe(3);
    expect(stats.classes.correct).toBe(2);
    expect(stats.classes.counts.grab.sweep).toBe(1);
    expect(stats.classes.counts.reclaim.reclaim).toBe(1);
    expect(stats.grades.counts.A?.B).toBe(1);
    expect(stats.trapsRight).toBe(2);
    expect(stats.byArchetype.trap).toEqual({ attempts: 1, passed: 1, scoreSum: 100 });
    expect(stats.byCondition.news).toEqual({ attempts: 1, passed: 1, scoreSum: 100 });
    expect(commonestConfusions(stats.classes)).toEqual([{ expected: 'grab', answered: 'sweep', count: 1 }]);
    const classify = stats.labs.find((lab) => lab.lab === 'classify')!;
    expect(classify).toMatchObject({ runs: 1, rounds: 3, passed: 2, average: 57, best: 57 });
  });
});

describe('simulator statistics', () => {
  const session = (id: string, mode: string, overrides: Partial<SimSessionInput> = {}): SimSessionInput => ({
    id,
    mode,
    name: id,
    status: 'ended',
    createdAt: 1,
    endedAt: 2,
    config: { markets: [] },
    result: { netR: 0, trades: 0, wins: 0, averageProcess: null, challengeStatus: null, marketsPlayed: 1 },
    ...overrides,
  });
  const trade = (objectId: string, minute: number, process: number, r: number) =>
    statement({
      at: at(`2026-12-16T10:${String(minute).padStart(2, '0')}:00Z`),
      verb: 'traded',
      objectType: 'trade',
      objectId,
      result: { score: process / 100, success: process >= 70, durationMs: 1, response: { rMultiple: r } },
    });
  const sessions = [
    session('s1', 'challenge', {
      config: { markets: [], playbook: { playbookId: 'p', versionId: 'v' } },
      result: { netR: 2, trades: 3, wins: 2, averageProcess: 73, challengeStatus: 'passed', marketsPlayed: 3 },
    }),
    session('s2', 'gauntlet'),
  ];
  const statements = [
    trade('sim:s1:t1', 1, 80, 2),
    trade('sim:s1:t2', 2, 50, 1),
    trade('sim:s1:t3', 3, 90, -1),
    trade('sim:s2:t4', 4, 30, -1),
    trade('sim:deleted:t5', 5, 95, 3),
  ];

  it('reads trades from the learning record, process against outcome', () => {
    const stats = simulatorStats(sessions, statements, 'UTC');
    expect(stats.trades).toBe(4);
    expect(stats.wins).toBe(2);
    expect(stats.netR).toBe(1);
    expect(stats.expectancyR).toBe(0.25);
    expect(stats.quadrants).toEqual({ earned: 1, normalLoss: 1, lucky: 1, poor: 1 });
    expect(stats.averageProcess).toBe(63);
    expect(stats.goodProcess).toBe(2);
    expect(stats.bestDisciplineRun).toBe(1);
    expect(stats.challengesPassed).toBe(1);
    expect(stats.gauntletsFinished).toBe(1);
    expect(stats.playbookSessions).toBe(1);
    expect(stats.byMode.challenge).toEqual({ sessions: 1, trades: 3, netR: 2 });
    expect(stats.processByWeek).toEqual([{ week: '2026-W51', average: 63, trades: 4 }]);
  });
});

describe('journal statistics', () => {
  const entry = (id: string, r: number | null, overrides: Partial<JournalEntryLike> = {}): JournalEntryLike => ({
    id,
    kind: 'sim',
    status: r === null ? 'open' : 'closed',
    instrument: 'EURUSD',
    direction: 'long',
    entries: [],
    exits: [],
    stopLoss: null,
    targets: [],
    pointValue: null,
    riskAmount: null,
    riskPercent: null,
    currency: 'USD',
    openedAt: at('2026-12-14T09:00:00Z'),
    closedAt: r === null ? null : at('2026-12-14T11:00:00Z'),
    context: {
      session: null,
      conditions: [],
      htfBias: null,
      drawOnLiquidity: null,
      triggerClassification: null,
      pdArray: null,
      timeframes: [],
      stopPlacement: null,
      entryTiming: null,
    },
    plan: { playbookVersionId: null, checklist: { a: true, b: false }, grade: null, plannedR: null },
    outcome: {
      rMultiple: r,
      grossPnl: null,
      netPnl: null,
      fees: 0,
      maeR: null,
      mfeR: null,
      holdingMs: null,
      exitReason: null,
    },
    psychology: { preTradeState: null, emotions: [], ruleBreaks: [], confidence: null },
    review: { status: 'unreviewed', notes: '', lessonsLearned: '', reviewedAt: null },
    notes: '',
    attachmentIds: [],
    source: { type: 'manual' },
    scenario: null,
    playbookId: null,
    classification: null,
    conceptIds: [],
    mistakes: [],
    tags: [],
    ...overrides,
  });

  it('summarises entries, reviews, mistakes and months', () => {
    const stats = journalStats(
      [
        entry('a', 2, { review: { status: 'reviewed', notes: '', lessonsLearned: '', reviewedAt: 1 } }),
        entry('b', -1, { mistakes: ['moved-stop'] }),
        entry('c', null),
      ],
      [{ ownerId: 'day:2026-12-14', createdAt: 1 }],
      'UTC',
    );
    expect(stats).toMatchObject({ entries: 3, closed: 2, wins: 1, netR: 1, reviewed: 1, unreviewed: 1, checklist: 50 });
    expect(stats.expectancyR).toBe(0.5);
    expect(stats.reviewsWritten).toBe(1);
    expect(stats.topMistakes).toEqual([{ tag: 'moved-stop', count: 1, netR: -1 }]);
    expect(stats.rByMonth).toEqual([{ month: '2026-12', netR: 1, trades: 2 }]);
  });
});

describe('facts and achievements', () => {
  const streak = streakSummary({
    days: [day('2026-12-16', 30)],
    legacy: new Set(),
    goalMinutes: 20,
    today: '2026-12-16',
  });

  it('computes the facts and unlocks what they reach', () => {
    const facts = progressFacts(
      sources({
        statements: [
          statement({ at: 1, verb: 'viewed', objectType: 'concept', conceptIds: ['liquidity-sweeps'] }),
          statement({ at: 2, verb: 'viewed', objectType: 'concept', conceptIds: ['order-blocks'] }),
          statement({
            at: 3,
            verb: 'answered',
            objectType: 'question',
            result: { score: 1, success: true, durationMs: 1, response: null },
          }),
        ],
        attempts: [attempt({ responses: [answer('q1', true), answer('q2', true), answer('q3', true)] })],
        playbookVersions: 2,
      }),
      [],
      streak,
      (id) => (id === 'order-blocks' ? 'price-action' : 'liquidity'),
    );
    expect(facts).toMatchObject({
      conceptsViewed: 2,
      librariesViewed: 2,
      questionsAnswered: 1,
      practiceAttempts: 1,
      perfectPractice: 0,
      playbookVersions: 2,
      streakDays: 1,
      longestStreak: 1,
      goalDays: 1,
    });
    const unlocked = newlyUnlocked(facts, new Set(['rulebook'])).map((definition) => definition.id);
    expect(unlocked).toEqual(['first-concept', 'first-answer']);
    const statuses = achievementStatuses(
      facts,
      new Map([
        ['rulebook', 5],
        ['first-concept', 6],
        ['first-answer', 6],
      ]),
    );
    expect(statuses.find((status) => status.definition.id === 'rulebook')).toMatchObject({
      unlocked: true,
      unlockedAt: 5,
    });
    expect(statuses.find((status) => status.definition.id === 'explorer')?.progress).toBeCloseTo(2 / 25);
    // Nearest first: two of five libraries opened beats one day of a three-day streak.
    expect(nextAchievements(statuses, 2).map((status) => status.definition.id)).toEqual(['five-libraries', 'streak-3']);
  });

  it('has unique ids and reachable targets', () => {
    expect(new Set(ACHIEVEMENTS.map((definition) => definition.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.every((definition) => definition.rule.target > 0)).toBe(true);
  });
});
