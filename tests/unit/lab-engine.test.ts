/**
 * The Learning Lab engine: which labs a recipe supports, how runs choose their markets, the tasks built from ground
 * truth, and the scoring of responses (a perfect response scores 100; wrong ones lose the right parts).
 */

import { describe, expect, it } from 'vitest';
import { EXAMPLE_ARCHETYPES, LIBRARY_IDS, MARKET_CONDITIONS, type BarColumns } from '@/engines/core';
import {
  LAB_IDS,
  LEVEL_ARCHETYPES,
  buildTaskOn,
  labArchetypes,
  labsForRecipe,
  perfectResponse,
  roundCell,
  roundTimeframes,
  scopeConcepts,
  scoreResponse,
  simulatePlan,
  type ClassifyTask,
  type DrawTask,
  type LabConceptRef,
  type LabRunSettings,
  type MapTask,
  type PlanTask,
} from '@/engines/lab';
import type { ScenarioBundle } from '@/engines/scenario';
import { mainTake } from '@/engines/scenario/transform';
import { conceptBundle, curatedExample, libraryIndex } from '../helpers/library';

const rubric = libraryIndex.grading!;
const catalog: LabConceptRef[] = libraryIndex.concepts
  .filter((card) => card.library !== null)
  .map((card) => ({ id: card.id, library: card.library!, labs: card.labs }));

const settings = (patch: Partial<LabRunSettings> = {}): LabRunSettings => ({
  lab: 'map',
  scope: { kind: 'all' },
  level: 'standard',
  condition: null,
  rounds: 5,
  seed: 1234,
  ...patch,
});

describe('which labs a concept supports', () => {
  it('reads the labs from the recipe events', () => {
    const events = (...types: string[]) => ({ events: types.map((type) => ({ type })) }) as never;
    expect(labsForRecipe(events('build-liquidity', 'take-liquidity', 'displacement', 'retrace', 'deliver'))).toEqual([
      ...LAB_IDS,
    ]);
    expect(labsForRecipe(events('take-liquidity'))).toEqual(['map', 'classify']);
    expect(labsForRecipe(events('take-liquidity', 'deliver'))).toEqual(['map', 'classify', 'draw']);
    // A setup that takes no liquidity (a mitigation block after a failure swing) still has a move to read.
    expect(labsForRecipe(events('displacement', 'retrace'))).toEqual(['plan', 'grade']);
    expect(labsForRecipe(events('build-liquidity', 'displacement', 'retrace', 'deliver'))).toEqual([
      'draw',
      'plan',
      'grade',
    ]);
    expect(labsForRecipe(events('build-liquidity', 'consolidate'))).toEqual([]);
  });

  it('gives every concept a lab its recipe allows, and every library labs to play', () => {
    for (const library of LIBRARY_IDS) {
      const concepts = catalog.filter((concept) => concept.library === library);
      for (const lab of LAB_IDS)
        expect(scopeConcepts(lab, { kind: 'library', library }, catalog).length).toBeGreaterThan(5);
      expect(concepts.filter((concept) => concept.labs.length === 0).map((concept) => concept.id)).toEqual([]);
    }
    for (const card of libraryIndex.concepts) {
      const allowed = labsForRecipe(conceptBundle(card.id).recipe);
      expect(card.labs.every((lab) => allowed.includes(lab))).toBe(true);
    }
  });
});

describe('choosing a run’s markets', () => {
  it('draws from the level’s archetypes, and never a failed setup when calling the draw', () => {
    expect(labArchetypes('map', 'foundation')).toEqual([...LEVEL_ARCHETYPES.foundation]);
    expect(labArchetypes('draw', 'institutional')).not.toContain('failed');
    expect(labArchetypes('plan', 'institutional')).toContain('failed');
  });

  it('limits the concepts to the scope and the lab', () => {
    const library = scopeConcepts('plan', { kind: 'library', library: 'entry-models' }, catalog);
    expect(library.length).toBeGreaterThan(0);
    expect(library.every((concept) => concept.library === 'entry-models' && concept.labs.includes('plan'))).toBe(true);
    const one = scopeConcepts('map', { kind: 'concept', concept: library[0]!.id }, catalog);
    expect(one.map((concept) => concept.id)).toEqual([library[0]!.id]);
  });

  it('is deterministic from the seed, spreads rounds across concepts and honours a fixed condition', () => {
    const concepts = scopeConcepts('map', { kind: 'all' }, catalog);
    const run = settings();
    const cells = Array.from({ length: 10 }, (_, round) => roundCell(run, concepts, round, 0)!);
    expect(Array.from({ length: 10 }, (_, round) => roundCell(run, concepts, round, 0))).toEqual(cells);
    expect(new Set(cells.map((cell) => cell.conceptId)).size).toBe(10);
    for (const cell of cells) {
      expect(LEVEL_ARCHETYPES.standard).toContain(cell.archetype);
      expect(MARKET_CONDITIONS).toContain(cell.condition);
      expect(cell.seed).toBeGreaterThanOrEqual(0);
    }
    expect(roundCell(settings({ seed: 99 }), concepts, 0, 0)).not.toEqual(cells[0]);
    // A retry moves on to another market.
    expect(roundCell(run, concepts, 0, 1)).not.toEqual(cells[0]);
    const fixed = settings({ condition: 'high-volatility' });
    for (let round = 0; round < 5; round++)
      expect(roundCell(fixed, concepts, round, 0)!.condition).toBe('high-volatility');
    expect(roundCell(run, [], 0, 0)).toBeNull();
  });

  it('plays a higher-timeframe market on the concept’s execution chart when it must', () => {
    expect(roundTimeframes({ clean: 'M15', 'multi-timeframe': 'H4' }, 'multi-timeframe')).toEqual(['H4', 'M15']);
    expect(roundTimeframes({ clean: 'M15', trap: 'M5' }, 'trap')).toEqual(['M5', 'M15']);
    expect(roundTimeframes({ clean: 'M15' }, 'clean')).toEqual(['M15']);
  });
});

/** One concept per library that supports all five labs, played on its nine curated markets. */
const sampled = LIBRARY_IDS.map((library) =>
  libraryIndex.concepts.find((card) => card.library === library && LAB_IDS.every((lab) => card.labs.includes(lab)))!,
);

describe('tasks from curated markets', () => {
  it.each(sampled.map((card) => [card.id]))('%s: every lab builds and a perfect response scores 100', (id) => {
    const bundle = conceptBundle(id);
    const timeframes = Object.fromEntries(
      bundle.concept.examples.map((slot) => [slot.archetype, slot.primaryTimeframe]),
    );
    const context = { mainTakeId: mainTake(bundle.recipe.events)?.id ?? null, rubric, model: bundle.grading ?? null };
    const built = Object.fromEntries(LAB_IDS.map((lab) => [lab, 0]));
    for (const archetype of EXAMPLE_ARCHETYPES) {
      const scenario = curatedExample(id, archetype);
      for (const lab of LAB_IDS) {
        const task = buildTaskOn(lab, scenario, roundTimeframes(timeframes, archetype), context);
        if (!task) continue;
        built[lab]!++;
        expect(task.cursor).toBeLessThanOrEqual(scenario.bars[task.timeframe]!.t.at(-1)!);
        expect(task.atr).toBeGreaterThan(0);
        expect(scoreResponse(task, perfectResponse(task), { bundle: scenario, rubric }).score).toBe(100);
      }
    }
    for (const lab of LAB_IDS) expect(built[lab], `${id} ${lab}`).toBeGreaterThanOrEqual(4);
  });

  it('plays a setup that takes no liquidity from its structure break: the mitigation block', () => {
    const id = 'engineered-mitigation-blocks';
    const bundle = conceptBundle(id);
    expect(mainTake(bundle.recipe.events)).toBeNull();
    expect(libraryIndex.concepts.find((card) => card.id === id)!.labs).toEqual(['draw', 'plan', 'grade']);
    const timeframes = Object.fromEntries(
      bundle.concept.examples.map((slot) => [slot.archetype, slot.primaryTimeframe]),
    );
    const context = { mainTakeId: null, rubric, model: bundle.grading ?? null };
    const built = { map: 0, classify: 0, draw: 0, plan: 0, grade: 0 };
    for (const archetype of EXAMPLE_ARCHETYPES) {
      const scenario = curatedExample(id, archetype);
      for (const lab of LAB_IDS) {
        const task = buildTaskOn(lab, scenario, roundTimeframes(timeframes, archetype), context);
        if (!task) continue;
        built[lab]++;
        expect(task.takeSpecId).toBeNull();
        expect(scoreResponse(task, perfectResponse(task), { bundle: scenario, rubric }).score).toBe(100);
      }
    }
    expect(built.map + built.classify).toBe(0);
    for (const lab of ['draw', 'plan', 'grade'] as const) expect(built[lab], lab).toBeGreaterThanOrEqual(4);
  });

  it('builds the same task from the same market', () => {
    const card = sampled[0]!;
    const bundle = conceptBundle(card.id);
    const context = { mainTakeId: mainTake(bundle.recipe.events)?.id ?? null, rubric, model: null };
    const tf = bundle.concept.examples[0]!.primaryTimeframe;
    const first = buildTaskOn('plan', curatedExample(card.id), [tf], context);
    expect(buildTaskOn('plan', curatedExample(card.id), [tf], context)).toEqual(first);
  });

  it('marks the levels to protect in a plan on the right sides', () => {
    for (const card of sampled) {
      const bundle = conceptBundle(card.id);
      const tf = bundle.concept.examples[0]!.primaryTimeframe;
      const task = buildTaskOn('plan', curatedExample(card.id), [tf], {
        mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
        rubric,
        model: null,
      }) as PlanTask | null;
      if (!task) continue;
      const sign = task.direction === 'long' ? 1 : -1;
      expect((task.answer.entry - task.answer.stop) * sign).toBeGreaterThan(0);
      expect((task.best.target - task.best.entry) * sign).toBeGreaterThan(0);
      expect(task.rewardGoal).toBeGreaterThan(0);
      expect(task.rewardGoal).toBeLessThanOrEqual(2);
    }
  });
});

// ---- Scoring, on hand-made tasks -------------------------------------------------------------------------------------

const base = {
  timeframe: 'M15' as const,
  cursor: 1_000_000,
  focusTime: 1_000_000,
  atr: 0.001,
  precision: 5,
  lastClose: 1.1,
  takeSpecId: 'take',
};
const pool = (id: string, price: number, side: 'buy-side' | 'sell-side' = price > 1.1 ? 'buy-side' : 'sell-side') => ({
  id,
  price,
  side,
  tier: 'internal' as const,
  label: id,
  name: `pool ${id}`,
});

describe('scoring the map', () => {
  const task: MapTask = {
    lab: 'map',
    ...base,
    viewFrom: 0,
    pools: [pool('a', 1.105), pool('b', 1.102), pool('c', 1.097)],
    keyPoolIds: ['a'],
    tolerance: 0.0004,
  };
  const score = (levels: number[]) => scoreResponse(task, { lab: 'map', levels });

  it('weights the key pools double and pairs each mark once', () => {
    expect(score([1.105, 1.102, 1.097]).score).toBe(100);
    expect(score([1.1051]).score).toBe(50); // the key pool: 2 of 4
    expect(score([1.102]).score).toBe(25);
    expect(score([1.102, 1.1021]).score).toBe(25); // two marks on one pool count once
    expect(score([]).score).toBe(0);
  });

  it('lets two marks away from pools go free, then charges for each', () => {
    const all = [1.105, 1.102, 1.097];
    expect(score([...all, 1.2, 1.3]).score).toBe(100);
    expect(score([...all, 1.2, 1.3, 1.4]).score).toBe(92);
    expect(score([...all, 1.2, 1.3, 1.4, 1.5]).score).toBe(84);
    const result = score([1.102, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7]);
    expect(result.score).toBe(0); // the penalty never takes the score below zero
    expect(result.feedback).toMatchObject({ lab: 'map', found: ['b'], missed: ['a', 'c'] });
  });
});

describe('scoring the take', () => {
  const task: ClassifyTask = {
    lab: 'classify',
    ...base,
    replayTo: 2_000_000,
    answer: { cls: 'hybrid', hybridSequence: ['sweep', 'reclaim'], poolId: 'b' },
    options: [pool('a', 1.105), pool('b', 1.098)],
    interactionId: 'event-1',
  };

  it('gives the class 70 and the pool 30, and half the class for one step of a hybrid', () => {
    expect(scoreResponse(task, { lab: 'classify', cls: 'hybrid', poolId: 'b' }).score).toBe(100);
    expect(scoreResponse(task, { lab: 'classify', cls: 'hybrid', poolId: 'a' }).score).toBe(70);
    expect(scoreResponse(task, { lab: 'classify', cls: 'sweep', poolId: 'b' }).score).toBe(65);
    expect(scoreResponse(task, { lab: 'classify', cls: 'breakout', poolId: null }).score).toBe(0);
  });

  it('scores the class alone out of 100 when the taken pool is not on the chart', () => {
    const noPool: ClassifyTask = { ...task, answer: { cls: 'sweep', hybridSequence: null, poolId: null }, options: [] };
    expect(scoreResponse(noPool, { lab: 'classify', cls: 'sweep', poolId: null }).score).toBe(100);
    expect(scoreResponse(noPool, { lab: 'classify', cls: 'grab', poolId: null }).parts).toHaveLength(1);
  });
});

describe('scoring the draw', () => {
  const task: DrawTask = {
    lab: 'draw',
    ...base,
    options: [pool('far', 1.11), pool('near', 1.105), { ...pool('swept', 1.095), taken: true }],
    answer: { poolId: 'far', side: 'buy-side' },
    revealTo: 2_000_000,
  };

  it('scores the direction from price and the pool exactly', () => {
    expect(scoreResponse(task, { lab: 'draw', poolId: 'far' }).score).toBe(100);
    expect(scoreResponse(task, { lab: 'draw', poolId: 'near' }).score).toBe(50);
    const continuation = scoreResponse(task, { lab: 'draw', poolId: 'swept' });
    expect(continuation.score).toBe(0);
    expect(continuation.parts[0]!.detail).toMatch(/did not carry on/);
    expect(scoreResponse(task, { lab: 'draw', poolId: null }).score).toBe(0);
  });
});

describe('scoring a plan', () => {
  const task: PlanTask = {
    lab: 'plan',
    ...base,
    direction: 'long',
    answer: { entry: 1.1, stop: 1.098, target: 1.104 },
    best: { entry: 1.1, stop: 1.098, target: 1.104 },
    rewardGoal: 2,
    zone: { id: 'fvg-1', top: 1.1005, bottom: 1.0995, label: 'FVG' },
    leg: { from: 1.097, to: 1.106 },
    targets: [pool('t1', 1.104), pool('t2', 1.108)],
    tolerance: 0.0004,
    revealTo: 2_000_000,
  };
  const score = (entry: number | null, stop: number | null, target: number | null) =>
    scoreResponse(task, { lab: 'plan', entry, stop, target });

  it('gives the model’s plan full marks and scores each level on its own', () => {
    expect(score(1.1, 1.098, 1.104).score).toBe(100);
    // Entry in discount but outside the array.
    expect(score(1.0985, 1.098, 1.104).parts.find((part) => part.id === 'entry')!.points).toBe(15);
    // Entry in premium.
    expect(score(1.104, 1.098, 1.108).parts.find((part) => part.id === 'entry')!.points).toBe(0);
  });

  it('gives no stop points inside the move that set the trade up, and fewer for a wide stop', () => {
    const stop = (value: number) => score(1.1, value, 1.104).parts.find((part) => part.id === 'stop')!;
    expect(stop(1.098).points).toBe(30);
    expect(stop(1.0994).points).toBe(0);
    expect(stop(1.0994).detail).toMatch(/Inside the move/);
    expect(stop(1.0975).points).toBe(30);
    expect(stop(1.0965).points).toBe(15);
    expect(stop(1.09).points).toBe(5);
  });

  it('scores a target at liquidity and the reward against the goal', () => {
    const target = (value: number) => score(1.1, 1.098, value).parts.find((part) => part.id === 'target')!.points;
    expect(target(1.108)).toBe(20);
    expect(target(1.1065)).toBe(8);
    expect(target(1.09)).toBe(0);
    const reward = (value: number) => score(1.1, 1.098, value).parts.find((part) => part.id === 'reward')!.points;
    expect(reward(1.104)).toBe(15);
    expect(reward(1.1031)).toBe(8);
    expect(reward(1.101)).toBe(0);
  });

  it('says when the liquidity ahead cannot pay 2 R, and scores against what it can pay', () => {
    const short = { ...task, rewardGoal: 1.5 };
    const result = scoreResponse(short, { lab: 'plan', entry: 1.1, stop: 1.098, target: 1.103 });
    expect(result.parts.find((part) => part.id === 'reward')).toMatchObject({ points: 15 });
    expect(result.parts.find((part) => part.id === 'reward')!.detail).toMatch(/at most 1\.5 R/);
  });

  it('scores levels out of order as no plan to trade', () => {
    const result = score(1.1, 1.102, 1.104);
    expect(result.parts.find((part) => part.id === 'stop')).toMatchObject({ points: 0 });
    expect(result.parts.find((part) => part.id === 'stop')!.detail).toMatch(/wrong side of the entry/);
    expect(result.parts.find((part) => part.id === 'reward')!.points).toBe(0);
    expect(result.feedback).toMatchObject({ lab: 'plan', reward: null, outcome: 'not filled' });
    expect(score(null, null, null).score).toBe(0);
  });
});

describe('how a plan plays out', () => {
  const minute = 60_000;
  const bars = (rows: [number, number][]): BarColumns => {
    const make = (pick: (row: [number, number]) => number) => Float64Array.from(rows.map(pick));
    return {
      t: Float64Array.from(rows.map((_, index) => (index + 1) * minute)),
      o: make(([high, low]) => (high + low) / 2),
      h: make(([high]) => high),
      l: make(([, low]) => low),
      c: make(([high, low]) => (high + low) / 2),
      v: make(() => 1),
      length: rows.length,
    };
  };
  const bundle = (rows: [number, number][]) => ({ bars: { M1: bars(rows) } }) as unknown as ScenarioBundle;
  const plan = { entry: 1.1, stop: 1.098, target: 1.104, long: true };

  it('fills at the entry, then meets the stop or the target first', () => {
    expect(
      simulatePlan(
        bundle([
          [1.102, 1.1005],
          [1.1012, 1.0995],
          [1.1045, 1.1],
        ]),
        0,
        10 * minute,
        plan,
      ),
    ).toBe('target');
    expect(
      simulatePlan(
        bundle([
          [1.101, 1.0995],
          [1.1, 1.0975],
        ]),
        0,
        10 * minute,
        plan,
      ),
    ).toBe('stop');
    expect(
      simulatePlan(
        bundle([
          [1.103, 1.101],
          [1.105, 1.102],
        ]),
        0,
        10 * minute,
        plan,
      ),
    ).toBe('not filled');
    expect(
      simulatePlan(
        bundle([
          [1.101, 1.0995],
          [1.102, 1.099],
        ]),
        0,
        10 * minute,
        plan,
      ),
    ).toBe('open');
    // Bars at or before the cursor do not count.
    expect(
      simulatePlan(
        bundle([
          [1.101, 1.0995],
          [1.103, 1.101],
        ]),
        1 * minute,
        10 * minute,
        plan,
      ),
    ).toBe('not filled');
  });
});

describe('scoring a grade', () => {
  it('scores agreement with the rubric by weight and grades the learner’s ticks', () => {
    const card = libraryIndex.concepts.find((item) => item.library === 'a-plus-models' && item.labs.includes('grade'))!;
    const bundle = conceptBundle(card.id);
    const task = buildTaskOn('grade', curatedExample(card.id), [bundle.concept.examples[0]!.primaryTimeframe], {
      mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
      rubric,
      model: bundle.grading ?? null,
    });
    expect(task?.lab).toBe('grade');
    if (task?.lab !== 'grade') return;
    const perfect = scoreResponse(task, perfectResponse(task), { rubric });
    expect(perfect.score).toBe(100);
    expect(perfect.feedback).toMatchObject({ learnerGrade: task.report.grade, graderGrade: task.report.grade });
    const none = scoreResponse(task, { lab: 'grade', met: [] }, { rubric });
    expect(none.score).toBeLessThan(50);
    expect(none.feedback).toMatchObject({ lab: 'grade', learnerGrade: 'C' });
    expect(task.offChart.map((item) => item.id)).toEqual(expect.arrayContaining(['htf-bias', 'calendar']));
    expect(() => scoreResponse(task, perfectResponse(task))).toThrow(/rubric/);
  });

  it('refuses a response from another lab', () => {
    const task: DrawTask = {
      lab: 'draw',
      ...base,
      options: [pool('a', 1.11), pool('b', 1.09)],
      answer: { poolId: 'a', side: 'buy-side' },
      revealTo: 0,
    };
    expect(() => scoreResponse(task, { lab: 'map', levels: [] })).toThrow();
  });
});
