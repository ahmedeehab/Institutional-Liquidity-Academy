/**
 * Which generated markets a session plays (Blueprint §14.5): drawn from the concepts in scope with the session's
 * seed, so the same settings always give the same markets. Sessions that trade a setup draw only concepts whose
 * recipe has an entry (a retrace after the take), and each mode plays its own window of the market.
 */

import { MARKET_CONDITIONS, type MarketCondition } from '../core';
import { inScope } from '../lab/select';
import { LEVEL_ARCHETYPES, type LabConceptRef, type LabLevel, type LabScope } from '../lab/types';
import { createPrng } from '../scenario/prng';
import type { ScenarioWindow, SimMarketRef } from './events';
import type { SimulatorMode } from './types';

/** The part of each market a mode plays. */
export const MODE_WINDOWS: Record<Exclude<SimulatorMode, 'backtest' | 'decision-drill'>, ScenarioWindow> = {
  'free-replay': { start: 'day-open', end: 'data-end' },
  'guided-scenario': { start: 'day-open', end: 'data-end' },
  challenge: { start: 'day-open', end: 'day-end' },
  gauntlet: { start: { minutesBeforeTake: 90 }, end: { minutesAfterSetup: 60 } },
};

/** A concept gives a setup to trade when its recipe has an entry: a retrace after the take. */
export const hasSetup = (concept: Pick<LabConceptRef, 'labs'>) => concept.labs.includes('plan');

/** The concepts a session can draw: in scope and, when `setupsOnly`, with a setup to trade. */
export function sessionConcepts(
  scope: LabScope,
  catalog: readonly LabConceptRef[],
  setupsOnly: boolean,
): LabConceptRef[] {
  return catalog.filter((concept) => (!setupsOnly || hasSetup(concept)) && inScope(scope, concept));
}

export interface MarketDraw {
  level: LabLevel;
  /** One market condition for every market, or null for a random one each. */
  condition: MarketCondition | null;
  count: number;
  seed: number;
  window: ScenarioWindow;
  generatorVersion: string;
}

/**
 * The session's markets: the concepts in a shuffled order (so a session spreads across them), each with an archetype
 * of the level, a condition and a market seed, all from the session's seed.
 */
export function drawMarkets(
  draw: MarketDraw,
  concepts: readonly LabConceptRef[],
): Extract<SimMarketRef, { type: 'scenario' }>[] {
  if (concepts.length === 0) return [];
  const shuffled = createPrng(draw.seed, 'sim:order').shuffle(concepts);
  const archetypes = LEVEL_ARCHETYPES[draw.level];
  return Array.from({ length: draw.count }, (_, index) => {
    const prng = createPrng(draw.seed, `sim:market:${index}`);
    return {
      type: 'scenario' as const,
      conceptId: shuffled[index % shuffled.length]!.id,
      archetype: archetypes[prng.int(0, archetypes.length - 1)]!,
      condition: draw.condition ?? MARKET_CONDITIONS[prng.int(0, MARKET_CONDITIONS.length - 1)]!,
      seed: prng.int(0, 99_999),
      generatorVersion: draw.generatorVersion,
      window: draw.window,
    };
  });
}
