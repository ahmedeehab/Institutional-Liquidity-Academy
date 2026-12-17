/**
 * Scenario engine invariants (Blueprint §14.1): determinism, QA, orientation and timeframe nesting.
 * Uses the compiled library so the tests exercise the same recipes, overlays and modifiers as the app.
 */

import { describe, expect, it } from 'vitest';
import {
  TIMEFRAMES,
  type BarColumns,
  type ExampleArchetype,
  type MarketCondition,
  type TimeframeId,
} from '@/engines/core';
import { aggregate } from '@/engines/scenario/bars';
import { PathBuilder } from '@/engines/scenario/builder';
import { createPrng } from '@/engines/scenario/prng';
import { exampleInstrument } from '@/engines/scenario/examples';
import { mainTake } from '@/engines/scenario/transform';
import { conceptBundle as bundle, generateCell } from '../helpers/library';

function generate(conceptId: string, condition: string, archetype: string, seed: number) {
  return generateCell(conceptId, {
    condition: condition as MarketCondition,
    archetype: archetype as ExampleArchetype,
    seed,
  });
}

function checksum(columns: BarColumns): number {
  let sum = 0;
  for (let index = 0; index < columns.length; index++)
    sum +=
      (columns.o[index] ?? 0) + (columns.h[index] ?? 0) * 2 + (columns.l[index] ?? 0) * 3 + (columns.c[index] ?? 0) * 4;
  return sum;
}

describe('scenario generator', () => {
  it('is deterministic: the same cell gives the same bars, annotations and narrative', () => {
    const a = generate('liquidity-sweeps', 'sideways', 'clean', 4242);
    const b = generate('liquidity-sweeps', 'sideways', 'clean', 4242);
    expect(checksum(a.bars.M1!)).toBe(checksum(b.bars.M1!));
    expect(a.groundTruth.annotations.map((annotation) => annotation.id)).toEqual(
      b.groundTruth.annotations.map((annotation) => annotation.id),
    );
    expect(a.groundTruth.narrative.map((step) => step.text)).toEqual(b.groundTruth.narrative.map((step) => step.text));
  });

  it('changes with the seed', () => {
    const a = generate('liquidity-sweeps', 'sideways', 'clean', 1);
    const b = generate('liquidity-sweeps', 'sideways', 'clean', 2);
    expect(checksum(a.bars.M1!)).not.toBe(checksum(b.bars.M1!));
  });

  it.each([
    ['liquidity-sweeps', 'sweep'],
    ['liquidity-grabs', 'grab'],
    ['liquidity-reclaims', 'reclaim'],
    ['liquidity-breakouts', 'breakout'],
    ['false-breakouts', 'hybrid'],
    ['accumulation-campaigns', 'hybrid'],
    ['engineered-inducement', 'hybrid'],
  ])('%s: the main take is engineered as a %s and passes QA', (conceptId, expected) => {
    const { recipe } = bundle(conceptId);
    const take = mainTake(recipe.events);
    expect(take?.resolution).toBe(expected);
    const scenario = generate(conceptId, 'sideways', 'clean', 7);
    expect(scenario.qa.passed).toBe(true);
    const event = scenario.groundTruth.events.find((candidate) => candidate.specId === take?.id);
    expect(event?.resolution).toBe(expected);
  });

  it('mirrors follow-condition recipes: bull and bear examples take opposite sides', () => {
    const side = (condition: string) => {
      const scenario = generate('engineered-range-liquidity', condition, 'clean', 11);
      const interaction = scenario.groundTruth.annotations.find(
        (annotation) => annotation.kind === 'event' && annotation.eventType === 'liquidity-interaction',
      );
      const pool = scenario.groundTruth.annotations.find(
        (annotation) =>
          annotation.kind === 'pool' &&
          interaction?.kind === 'event' &&
          interaction.eventType === 'liquidity-interaction' &&
          annotation.id === interaction.poolId,
      );
      return pool?.kind === 'pool' ? pool.side : null;
    };
    expect(side('bull')).toBe('sell-side');
    expect(side('bear')).toBe('buy-side');
  });

  it('keeps fixed recipes on their side in every condition', () => {
    for (const condition of ['bull', 'bear']) {
      const scenario = generate('engineered-equal-highs', condition, 'clean', 3);
      const pool = scenario.groundTruth.annotations.find(
        (annotation) => annotation.kind === 'pool' && annotation.poolType === 'equal-highs',
      );
      expect(pool).toBeDefined();
    }
  });

  it('nests timeframes: every higher-timeframe bar equals the aggregate of the M1 bars', () => {
    const scenario = generate('engineered-session-liquidity', 'session-open', 'clean', 5);
    const m1 = scenario.bars.M1!;
    for (const tf of ['M5', 'M15', 'H1', 'H4'] as TimeframeId[]) {
      const expected = aggregate(m1, tf);
      const actual = scenario.bars[tf]!;
      // The emitted series may start earlier (context history); compare the overlapping buckets.
      const offset = actual.length - expected.length;
      expect(offset).toBeGreaterThanOrEqual(0);
      for (let index = 1; index < expected.length - 1; index++) {
        expect(actual.t[index + offset]).toBe(expected.t[index]);
        expect(actual.h[index + offset]).toBeCloseTo(expected.h[index]!, 10);
        expect(actual.l[index + offset]).toBeCloseTo(expected.l[index]!, 10);
      }
      expect(TIMEFRAMES[tf].durationMs).toBeGreaterThan(0);
    }
  });

  it('shows the example on an instrument of the recipe profile, chosen by the seed', () => {
    const { recipe } = bundle('liquidity-sweeps');
    expect(exampleInstrument(recipe, 0).symbol).not.toBe(exampleInstrument(recipe, 1).symbol);
    expect(exampleInstrument(recipe, 2).symbol).toBe(exampleInstrument(recipe, 0).symbol);
  });

  it('lets a flat floor give way to a falling trendline instead of pinning price between them', () => {
    const builder = new PathBuilder(
      {
        startDay: '2026-01-12',
        startPrice: 1.1,
        sigma: 0.0001,
        wickMultiplier: 1,
        bodyJitter: 0,
        garch: { alpha: 0.05, beta: 0.9 },
        degreesOfFreedom: 5,
        tickSize: 0.00001,
      },
      createPrng(7, 'noise'),
    );
    builder.squeezeGap = 0.0005;
    // Lower highs: a ceiling line 0.002 above price, falling 0.00001 a minute; support 0.001 below.
    builder.setGuard('line', { ceiling: 1.102, floor: null, slope: -0.00001, anchorIndex: 0 });
    builder.setGuard('support', { ceiling: null, floor: 1.099 });
    builder.walk(600);
    expect(builder.yielded.map((entry) => entry.id)).toEqual(['support']);
    // The floor went once the line came within the gap (line − floor < 0.0005 after 250 minutes).
    expect(builder.yielded[0]!.index).toBeGreaterThanOrEqual(250);
    expect(builder.yielded[0]!.index).toBeLessThanOrEqual(251);
    // Price stays under the line and trades below the old support instead of sitting on it.
    let below = false;
    for (let index = 0; index < builder.index; index++) {
      expect(builder.high[index]!).toBeLessThanOrEqual(1.102 - 0.00001 * index + 1e-12);
      if (builder.low[index]! < 1.099) below = true;
    }
    expect(below).toBe(true);
  });

  it('breaks squeezed stair-step pools where price crosses them, and passes QA (trendline in a liquidity crisis)', () => {
    const scenario = generate('engineered-trendline-liquidity', 'liquidity-crisis', 'multi-inducement', 46882);
    expect(scenario.qa.passed).toBe(true);
    const m1 = scenario.bars.M1!;
    for (const annotation of scenario.groundTruth.annotations) {
      if (annotation.kind !== 'pool' || annotation.geometry.type !== 'level') continue;
      // A pool drawn as resting until some time must not have been traded through before that time.
      const end = annotation.lifecycle.invalidatedAt ?? annotation.lifecycle.mitigatedAt;
      if (end !== null) continue;
      const { price, to } = annotation.geometry;
      for (let index = 0; index < m1.length; index++) {
        const time = m1.t[index]!;
        if (time <= annotation.lifecycle.formedAt || (to !== null && time >= to)) continue;
        if (annotation.side === 'sell-side') expect(m1.l[index]!).toBeGreaterThanOrEqual(price - 1e-9);
        else expect(m1.h[index]!).toBeLessThanOrEqual(price + 1e-9);
      }
    }
  });

  it('only reveals annotations that are knowable: confirmation never precedes formation', () => {
    const scenario = generate('engineered-fair-value-gaps', 'trending', 'clean', 9);
    for (const annotation of scenario.groundTruth.annotations) {
      if (annotation.lifecycle.confirmedAt !== null)
        expect(annotation.lifecycle.confirmedAt).toBeGreaterThanOrEqual(annotation.lifecycle.formedAt);
    }
  });
});
