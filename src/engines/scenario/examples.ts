/**
 * One rule for turning a concept's example cell (recipe × condition × archetype × seed) into a generation
 * request, shared by the content compiler's QA and the browser, so both always produce the same chart.
 */

import type { ExampleArchetype, MarketCondition, Rulebook } from '../core';
import { GENERATOR_VERSION } from './version';
import type { GenerationRequest } from './generator';
import { getInstrument, PROFILE_INSTRUMENTS } from './instruments';
import type { ArchetypeModifier, ConditionOverlay, ScenarioRecipe } from './recipe';
import { DEFAULT_SESSION_PROFILE } from './session-clock';

export interface ExampleCell {
  recipe: ScenarioRecipe;
  condition: MarketCondition;
  archetype: ExampleArchetype;
  seed: number;
}

export interface ScenarioInputs {
  rulebook: Rulebook;
  overlays: Partial<Record<MarketCondition, ConditionOverlay>>;
  modifiers: Partial<Record<ExampleArchetype, ArchetypeModifier>>;
}

/** What the compiled library index holds for generation: the rulebook and each condition's and archetype's settings. */
export interface ScenarioInputSource {
  rulebook: Rulebook;
  conditions: readonly { id: MarketCondition; overlay: ConditionOverlay }[];
  archetypes: readonly { id: ExampleArchetype; modifier: ArchetypeModifier }[];
}

/** The generation inputs from a library index; one helper for pages, the compiler's QA and the tests. */
export function scenarioInputsFrom(source: ScenarioInputSource): ScenarioInputs {
  return {
    rulebook: source.rulebook,
    overlays: Object.fromEntries(source.conditions.map((definition) => [definition.id, definition.overlay])),
    modifiers: Object.fromEntries(source.archetypes.map((definition) => [definition.id, definition.modifier])),
  };
}

/** The instrument a seed is shown on: one of the recipe profile's instruments, chosen by the seed. */
export function exampleInstrument(recipe: ScenarioRecipe, seed: number) {
  const symbols = PROFILE_INSTRUMENTS[recipe.instrumentProfile] ?? PROFILE_INSTRUMENTS['fx-major'] ?? ['EURUSD'];
  return getInstrument(symbols[Math.abs(seed) % symbols.length]!);
}

export function exampleRequest(cell: ExampleCell, inputs: ScenarioInputs): GenerationRequest {
  const instrument = exampleInstrument(cell.recipe, cell.seed);
  return {
    ref: {
      recipeId: cell.recipe.id,
      seed: cell.seed,
      condition: cell.condition,
      archetype: cell.archetype,
      generatorVersion: GENERATOR_VERSION,
    },
    recipe: cell.recipe,
    overlay: inputs.overlays[cell.condition] ?? null,
    modifier: inputs.modifiers[cell.archetype] ?? null,
    instrument,
    correlatedInstrument: instrument.correlatedWith ? getInstrument(instrument.correlatedWith) : null,
    sessionProfile: DEFAULT_SESSION_PROFILE,
    rulebook: inputs.rulebook,
    options: null,
  };
}

/** Stable cache key for an example cell. */
export function exampleKey(
  cell: Pick<ExampleCell, 'condition' | 'archetype' | 'seed'> & { recipe: { id: string; version: number } },
): string {
  return `${cell.recipe.id}@${cell.recipe.version}|${cell.condition}|${cell.archetype}|${cell.seed}|${GENERATOR_VERSION}`;
}
