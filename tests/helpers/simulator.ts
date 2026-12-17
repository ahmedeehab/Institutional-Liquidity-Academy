/**
 * Simulator fixtures: a session config playing one curated example market, and the market itself, built the way the
 * app builds it (the market cell, the fill model, the main take).
 */

import type { ExampleArchetype } from '@/engines/core';
import type { SimMarketRef, SimSessionConfig } from '@/engines/execution/events';
import { marketFromScenario, type Market } from '@/engines/execution/market';
import { fillModelFor } from '@/engines/execution/presets';
import { mainTake } from '@/engines/scenario/transform';
import { conceptBundle, curatedExample } from './library';

export interface ScenarioSession {
  market: Market;
  config: SimSessionConfig;
  ref: Extract<SimMarketRef, { type: 'scenario' }>;
}

/** One curated example of a concept as a free-replay session with ideal fills (or other settings). */
export function scenarioSession(
  conceptId: string,
  options: { archetype?: ExampleArchetype; config?: Partial<SimSessionConfig> } = {},
): ScenarioSession {
  const archetype = options.archetype ?? 'clean';
  const bundle = curatedExample(conceptId, archetype);
  const compiled = conceptBundle(conceptId);
  const slot = compiled.concept.examples.find((item) => item.archetype === archetype)!;
  const ref: Extract<SimMarketRef, { type: 'scenario' }> = {
    type: 'scenario',
    conceptId,
    condition: slot.condition,
    archetype,
    seed: slot.seeds[0]!,
    generatorVersion: bundle.meta.generatorVersion,
    window: { start: 'day-open', end: 'data-end' },
  };
  const config: SimSessionConfig = {
    mode: 'free-replay',
    name: compiled.concept.title,
    markets: [ref],
    chartTimeframe: 'M5',
    account: { currency: 'USD', startingBalance: 100_000 },
    fillPreset: 'ideal',
    rules: null,
    defaultRiskPercent: 1,
    playback: { pausable: true, guided: false, speed: 4 },
    level: null,
    scope: null,
    condition: null,
    seed: 1,
    ...options.config,
  };
  const fillModel = fillModelFor(config.fillPreset, bundle.instrument);
  const market = marketFromScenario(0, ref, bundle, fillModel, mainTake(compiled.recipe.events)?.id ?? null);
  return { market, config, ref };
}
