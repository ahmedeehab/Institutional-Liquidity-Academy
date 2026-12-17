/**
 * Which labs a concept supports, read from its recipe, and how a run chooses its rounds: deterministic from the run's
 * seed, so a run can be replayed and reviewed exactly.
 */

import { MARKET_CONDITIONS, type ExampleArchetype } from '../core';
import { createPrng } from '../scenario/prng';
import type { ScenarioRecipe } from '../scenario/recipe';
import {
  LAB_IDS,
  LEVEL_ARCHETYPES,
  type LabCell,
  type LabConceptRef,
  type LabId,
  type LabLevel,
  type LabRunSettings,
  type LabScope,
} from './types';

/**
 * The labs a recipe supports: a take for mapping and classifying; for calling the draw, a move (the take, or a
 * structure break or opening gap when the setup takes no liquidity, as a mitigation block after a failure swing)
 * with a delivery after it; for planning and grading, a move and an entry (a retrace). A round whose market lacks
 * what its lab needs is drawn again, so this only has to be right for most markets the recipe makes.
 */
export function labsForRecipe(recipe: Pick<ScenarioRecipe, 'events'>): LabId[] {
  const types = new Set(recipe.events.map((event) => event.type));
  const take = types.has('take-liquidity');
  const move = take || types.has('displacement') || types.has('opening-gap');
  const supported: Record<LabId, boolean> = {
    map: take,
    classify: take,
    draw: move && types.has('deliver'),
    plan: move && types.has('retrace'),
    grade: move && types.has('retrace'),
  };
  return LAB_IDS.filter((lab) => supported[lab]);
}

/** Archetypes a lab draws from at a level. Calling the draw skips failed setups, where the delivery never comes. */
export function labArchetypes(lab: LabId, level: LabLevel): ExampleArchetype[] {
  return LEVEL_ARCHETYPES[level].filter((archetype) => !(lab === 'draw' && archetype === 'failed'));
}

/** Whether a concept is in a scope: all concepts, one library or one concept. */
export function inScope(scope: LabScope, concept: Pick<LabConceptRef, 'id' | 'library'>): boolean {
  return (
    scope.kind === 'all' ||
    (scope.kind === 'library' && concept.library === scope.library) ||
    (scope.kind === 'concept' && concept.id === scope.concept)
  );
}

/** The concepts a run can use: in scope, and supporting the lab. */
export function scopeConcepts(lab: LabId, scope: LabScope, catalog: readonly LabConceptRef[]): LabConceptRef[] {
  return catalog.filter((concept) => concept.labs.includes(lab) && inScope(scope, concept));
}

/**
 * The market for one attempt at one round. Rounds walk a shuffled order of the concepts in scope, so a run spreads
 * across them; a retry (the market lacked what the lab needs) moves to the next concept and draws a new cell.
 */
export function roundCell(
  settings: LabRunSettings,
  concepts: readonly LabConceptRef[],
  round: number,
  attempt: number,
): LabCell | null {
  if (concepts.length === 0) return null;
  const shuffled = createPrng(settings.seed, 'lab:order').shuffle(concepts);
  const prng = createPrng(settings.seed, `lab:${round}:${attempt}`);
  const concept = shuffled[(round + attempt) % shuffled.length]!;
  const archetypes = labArchetypes(settings.lab, settings.level);
  return {
    conceptId: concept.id,
    archetype: archetypes[prng.int(0, archetypes.length - 1)]!,
    condition: settings.condition ?? MARKET_CONDITIONS[prng.int(0, MARKET_CONDITIONS.length - 1)]!,
    seed: prng.int(0, 99_999),
  };
}
