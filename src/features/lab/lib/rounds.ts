/**
 * Turns a run's settings into playable rounds: the market for each round (from the engine's deterministic choice),
 * generated and checked, and the lab task built from its ground truth. A market that cannot hold the task (or fails
 * the generator's QA) is skipped for the next one the engine draws.
 */

import type { LabConceptChunk, LabInputsChunk, LabLibraryChunk } from '@/content-runtime/library-types';
import type { ConceptId } from '@/engines/core';
import type { GradingRubric } from '@/engines/grading/types';
import { roundCell, scopeConcepts } from '@/engines/lab/select';
import { buildTaskOn, roundTimeframes } from '@/engines/lab/tasks';
import type { LabCell, LabConceptRef, LabRunSettings, LabTask } from '@/engines/lab/types';
import type { ScenarioBundle } from '@/engines/scenario';
import type { ExampleCell, ScenarioInputs } from '@/engines/scenario/examples';

/** The lab content a run plays from: the scenario inputs, the rubric and the concepts with their recipes. */
export interface LabCatalog {
  inputs: ScenarioInputs;
  rubric: GradingRubric | null;
  generatorVersion: string;
  contentVersion: string;
  concepts: Map<ConceptId, LabConceptChunk>;
  refs: LabConceptRef[];
}

export function labCatalog(inputs: LabInputsChunk, libraries: readonly LabLibraryChunk[]): LabCatalog {
  const concepts = new Map(
    libraries.flatMap((chunk) => chunk.concepts.map((concept) => [concept.id, concept] as const)),
  );
  return {
    inputs: inputs.inputs,
    rubric: inputs.rubric,
    generatorVersion: inputs.generatorVersion,
    contentVersion: inputs.contentVersion,
    concepts,
    refs: [...concepts.values()].map((concept) => ({ id: concept.id, library: concept.library, labs: concept.labs })),
  };
}

export interface PreparedRound {
  cell: LabCell;
  attempt: number;
  concept: LabConceptChunk;
  bundle: ScenarioBundle;
  task: LabTask;
}

/** Markets tried for one round before giving up (nearly every round builds on the first). */
export const MAX_ATTEMPTS = 8;

export type Generate = (cell: ExampleCell, inputs: ScenarioInputs) => Promise<ScenarioBundle>;

/** Builds the task for one cell, or null when its market cannot hold it. */
export async function playCell(
  lab: LabRunSettings['lab'],
  cell: LabCell,
  catalog: LabCatalog,
  generate: Generate,
): Promise<Omit<PreparedRound, 'attempt'> | null> {
  const concept = catalog.concepts.get(cell.conceptId);
  if (!concept) return null;
  let bundle: ScenarioBundle;
  try {
    bundle = await generate(
      { recipe: concept.recipe, condition: cell.condition, archetype: cell.archetype, seed: cell.seed },
      catalog.inputs,
    );
  } catch {
    return null;
  }
  if (!bundle.qa.passed) return null;
  const task = buildTaskOn(lab, bundle, roundTimeframes(concept.timeframes, cell.archetype), {
    mainTakeId: concept.mainTakeId,
    rubric: catalog.rubric,
    model: concept.grading,
  });
  return task ? { cell, concept, bundle, task } : null;
}

/** The concepts a run's rounds come from. */
export function runConcepts(settings: LabRunSettings, catalog: LabCatalog): LabConceptRef[] {
  return scopeConcepts(settings.lab, settings.scope, catalog.refs);
}

/** Prepares round `round` (0-based): the first market the engine draws that holds the task. */
export async function prepareRound(
  settings: LabRunSettings,
  catalog: LabCatalog,
  round: number,
  generate: Generate,
): Promise<PreparedRound | null> {
  const concepts = runConcepts(settings, catalog);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const cell = roundCell(settings, concepts, round, attempt);
    if (!cell) return null;
    const played = await playCell(settings.lab, cell, catalog, generate);
    if (played) return { ...played, attempt };
  }
  return null;
}
