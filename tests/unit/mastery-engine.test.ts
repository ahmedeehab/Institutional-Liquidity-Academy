/**
 * The mastery engine (Blueprint §16.2): knowledge tracing by evidence type, the breadth gates of each level, the
 * levels reached over time, the domain radar's weights and the weak spots.
 */

import { describe, expect, it } from 'vitest';
import type { ExampleArchetype, MarketCondition, TimeframeId } from '@/engines/core';
import {
  bktUpdate,
  computeMastery,
  DEFAULT_MASTERY_CONFIG,
  domainScores,
  emptyMastery,
  evidenceFrom,
  levelOf,
  replayConcept,
  weakSpots,
  type MasteryEvidence,
} from '@/engines/mastery';
import type { LearningStatement } from '@/engines/progress/types';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);

function evidence(
  index: number,
  overrides: Partial<MasteryEvidence> & { archetype?: ExampleArchetype | null } = {},
): MasteryEvidence {
  return {
    conceptId: 'liquidity-sweeps',
    type: 'drill',
    correct: true,
    score: 1,
    archetype: 'clean',
    condition: 'trending',
    timeframe: 'M15',
    at: T0 + index * 60_000,
    ...overrides,
  };
}

/** Right answers on every archetype, enough to pass p 0.8. */
function proficientRun(start = 0): MasteryEvidence[] {
  const archetypes: ExampleArchetype[] = ['clean', 'complex', 'messy', 'failed', 'trap', 'advanced'];
  return Array.from({ length: 18 }, (_, index) => evidence(start + index, { archetype: archetypes[index % 6]! }));
}

describe('knowledge tracing', () => {
  const params = DEFAULT_MASTERY_CONFIG.bkt.drill!;

  it('raises p on a right answer, lowers it on a wrong one, and leaves it at weight 0', () => {
    expect(bktUpdate(0.3, true, params)).toBeGreaterThan(0.3);
    expect(bktUpdate(0.6, false, params)).toBeLessThan(0.6);
    expect(bktUpdate(0.4, true, params, 0)).toBe(0.4);
  });

  it('moves p further on a trap than on a clean example', () => {
    const clean = replayConcept('x', [evidence(0, { archetype: 'clean' })]).mastery.p;
    const trap = replayConcept('x', [evidence(0, { archetype: 'trap' })]).mastery.p;
    expect(trap).toBeGreaterThan(clean);
  });

  it('counts chart recognition above multiple choice', () => {
    const choice = replayConcept('x', [evidence(0, { type: 'quiz-choice', archetype: null })]).mastery.p;
    const chart = replayConcept('x', [evidence(0, { type: 'quiz-chart', archetype: null })]).mastery.p;
    expect(chart).toBeGreaterThan(choice);
  });
});

describe('levels', () => {
  it('starts unseen, is introduced by a view, and practising with any answer', () => {
    expect(replayConcept('x', []).mastery.level).toBe('unseen');
    expect(replayConcept('x', [evidence(0, { type: 'lesson-view' })]).mastery.level).toBe('introduced');
    expect(replayConcept('x', [evidence(0, { correct: false })]).mastery.level).toBe('practising');
  });

  it('needs failed and trap examples among five archetypes to be proficient', () => {
    const withoutTrap = proficientRun().filter((item) => item.archetype !== 'trap');
    const lacking = replayConcept('x', withoutTrap).mastery;
    expect(lacking.p).toBeGreaterThan(0.8);
    expect(lacking.level).toBe('practising');
    expect(replayConcept('x', proficientRun()).mastery.level).toBe('proficient');
  });

  it('needs four conditions, three timeframes and three weeks of retention to be mastered', () => {
    const conditions: MarketCondition[] = ['trending', 'sideways', 'news', 'volatile'];
    const timeframes: TimeframeId[] = ['M15', 'H1', 'H4'];
    const broad = proficientRun().map((item, index) => ({
      ...item,
      condition: conditions[index % 4]!,
      timeframe: timeframes[index % 3]!,
    }));
    expect(replayConcept('x', broad).mastery.level).toBe('proficient');
    const later = broad.map((item, index) => (index >= 12 ? { ...item, at: item.at + 22 * DAY } : item));
    const { mastery, reached } = replayConcept('x', later);
    expect(mastery.retentionSpanDays).toBeGreaterThanOrEqual(21);
    expect(mastery.level).toBe('mastered');
    // A level skipped on the way (no view before the first answer) is reached at the same moment.
    expect(reached.map((item) => item.level)).toEqual(['introduced', 'practising', 'proficient', 'mastered']);
    // Flashcard stability, when it exists, is the retention read instead.
    expect(replayConcept('x', broad, DEFAULT_MASTERY_CONFIG, 30).mastery.level).toBe('mastered');
  });

  it('needs ten simulator trades at a process of 80 for the institutional level', () => {
    const conditions: MarketCondition[] = ['trending', 'sideways', 'news', 'volatile'];
    const timeframes: TimeframeId[] = ['M15', 'H1', 'H4'];
    const base = proficientRun().map((item, index) => ({
      ...item,
      condition: conditions[index % 4]!,
      timeframe: timeframes[index % 3]!,
      at: item.at + (index >= 12 ? 22 * DAY : 0),
    }));
    const trades = (score: number) =>
      Array.from({ length: 10 }, (_, index) =>
        evidence(100 + index, { type: 'simulator-trade', score, at: T0 + 23 * DAY + index }),
      );
    expect(replayConcept('x', [...base, ...trades(0.85)]).mastery.level).toBe('institutional');
    const weak = replayConcept('x', [...base, ...trades(0.72)]).mastery;
    expect(weak.simTrades).toBe(10);
    expect(weak.simAverageProcess).toBe(72);
    expect(weak.level).toBe('mastered');
  });

  it('drops back when lapses pull p under the gate', () => {
    const lapses = Array.from({ length: 6 }, (_, index) => evidence(50 + index, { correct: false, archetype: 'trap' }));
    expect(replayConcept('x', [...proficientRun(), ...lapses]).mastery.level).toBe('practising');
    expect(levelOf(emptyMastery('x'), DEFAULT_MASTERY_CONFIG, false)).toBe('unseen');
  });
});

describe('statements as evidence', () => {
  const make = (fields: Partial<LearningStatement>): LearningStatement => ({
    at: T0,
    verb: 'answered',
    objectType: 'question',
    objectId: 'q',
    conceptIds: ['liquidity-sweeps'],
    result: { score: 1, success: true, durationMs: 1, response: null },
    context: { source: 'quiz', archetype: 'trap', condition: 'news', timeframe: 'M15', classification: 'sweep' },
    ...fields,
  });

  it('maps each source to its evidence type', () => {
    const items = evidenceFrom([
      make({ result: { score: 1, success: true, durationMs: 1, response: { type: 'classify-event' } } }),
      make({ result: { score: 0, success: false, durationMs: 1, response: { type: 'single-choice' } } }),
      make({ verb: 'viewed', objectType: 'concept' }),
      make({
        verb: 'scored',
        objectType: 'scenario',
        result: { score: 0.65, success: false, durationMs: 1, response: null },
      }),
      make({
        verb: 'traded',
        objectType: 'trade',
        result: { score: 0.75, success: true, durationMs: 1, response: null },
      }),
      make({
        verb: 'traded',
        objectType: 'trade',
        result: { score: 0.6, success: false, durationMs: 1, response: null },
      }),
      make({
        verb: 'reviewed',
        objectType: 'trade',
        result: { score: 0.9, success: null, durationMs: null, response: null },
      }),
      make({
        verb: 'reviewed',
        objectType: 'card',
        result: { score: 0, success: false, durationMs: null, response: null },
      }),
    ]);
    expect(items.map((item) => [item.type, item.correct])).toEqual([
      ['quiz-chart', true],
      ['quiz-choice', false],
      ['lesson-view', true],
      ['drill', false],
      ['simulator-trade', true],
      ['simulator-trade', false],
      ['journal-trade', true],
      ['flashcard', false],
    ]);
    expect(items[0]).toMatchObject({ archetype: 'trap', condition: 'news', timeframe: 'M15' });
  });

  it('replays the whole record per concept, with the levels reached in time order', () => {
    const { concepts, reached } = computeMastery([
      make({ verb: 'viewed', objectType: 'concept', at: T0 }),
      make({ at: T0 + 1, conceptIds: ['liquidity-sweeps', 'order-blocks'] }),
    ]);
    expect(concepts.get('liquidity-sweeps')).toMatchObject({ level: 'practising', evidenceCount: 1, correctCount: 1 });
    expect(concepts.get('order-blocks')?.level).toBe('practising');
    expect(reached.map((item) => `${item.conceptId}:${item.level}`)).toEqual([
      'liquidity-sweeps:introduced',
      'liquidity-sweeps:practising',
      'order-blocks:introduced',
      'order-blocks:practising',
    ]);
  });
});

describe('across concepts', () => {
  it('weights the domain radar by how many concepts build on each', () => {
    const concepts = [
      { id: 'a', domainIds: ['market-structure'], prerequisites: [] },
      { id: 'b', domainIds: ['market-structure'], prerequisites: ['a'] },
      { id: 'c', domainIds: ['risk-management'], prerequisites: [] },
    ];
    const a = { ...emptyMastery('a'), p: 0.9, evidenceCount: 4, level: 'practising' as const };
    const [structure, risk] = domainScores(concepts, new Map([['a', a]]), ['market-structure', 'risk-management']);
    expect(structure?.score).toBeCloseTo((2 * 0.9) / 3);
    expect(structure).toMatchObject({ conceptCount: 2, practised: 1 });
    expect(risk?.score).toBe(0);
  });

  it('flags low accuracy, missing archetypes, staleness and concepts never practised', () => {
    const now = T0 + 60 * DAY;
    const low = { ...emptyMastery('low'), level: 'practising' as const, p: 0.3, evidenceCount: 5, lastEvidenceAt: now };
    const narrow = replayConcept(
      'narrow',
      proficientRun().filter((item) => item.archetype !== 'trap'),
    ).mastery;
    const stale = {
      ...emptyMastery('stale'),
      level: 'practising' as const,
      p: 0.6,
      evidenceCount: 3,
      lastEvidenceAt: T0,
    };
    const opened = { ...emptyMastery('opened'), level: 'introduced' as const };
    const spots = weakSpots([opened, stale, { ...narrow, lastEvidenceAt: now }, low], now);
    expect(spots.map((spot) => [spot.conceptId, spot.reason])).toEqual([
      ['low', 'low-accuracy'],
      ['narrow', 'missing-archetypes'],
      ['stale', 'stale'],
      ['opened', 'not-practised'],
    ]);
    expect(spots[1]?.missing).toEqual(['trap']);
  });
});
