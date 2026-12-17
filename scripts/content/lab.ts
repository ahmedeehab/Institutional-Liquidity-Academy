/**
 * Compiler stage for the Interactive Learning Lab (Phase 9): which labs each concept supports, the lab catalogue for
 * the index, and the runtime chunks the lab player loads from public/generated/lab. A module of its own, so build.ts
 * only calls it (review item PE9: new stages stay out of the main script).
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIBRARY_IDS, type ExampleArchetype, type LibraryId, type TimeframeId } from '../../src/engines/core';
import { GRADER_VERSION } from '../../src/engines/grading/grade';
import type { GradingRubric, ModelGrading } from '../../src/engines/grading/types';
import { LAB_VERSION, buildTaskOn, labsForRecipe, roundTimeframes, type LabId } from '../../src/engines/lab';
import type { ScenarioBundle } from '../../src/engines/scenario/bundle';
import type { ScenarioInputs } from '../../src/engines/scenario/examples';
import { mainTake } from '../../src/engines/scenario/transform';
import type {
  CompiledConceptBundle,
  ConceptCard,
  LabCatalog,
  LabChunkIndex,
  LabConceptChunk,
  LabInputsChunk,
  LabLibraryChunk,
} from '../../src/content-runtime/library-types';
import type { LabsFile } from '../../src/schemas/content/lab';

/** A lab applies to a concept when at least this many of its nine curated examples build the lab's task. */
export const MIN_LAB_SLOTS = 4;

function modelOf(bundle: CompiledConceptBundle): ModelGrading | null {
  return bundle.grading
    ? { upgrades: bundle.grading.upgrades, requires: bundle.grading.requires, windows: bundle.grading.windows }
    : null;
}

/** A hash of the lab engine's source, so a change to how tasks are built recomputes every slot's labs. */
function labCodeHash(root: string): string {
  const dir = join(root, 'src', 'engines', 'lab');
  const hash = createHash('sha256');
  for (const name of readdirSync(dir).sort()) hash.update(`${name}\n${readFileSync(join(dir, name), 'utf8')}\n`);
  return hash.digest('hex').slice(0, 16);
}
let codeHash: string | undefined;

/**
 * What a curated slot's lab list depends on beyond its scenario, for the QA cache key: the lab engine, the charts the
 * player uses, and the grader and rubric (the grade lab grades every setup).
 */
export function labCacheKey(root: string, bundle: CompiledConceptBundle, rubric: GradingRubric | null): unknown[] {
  codeHash ??= labCodeHash(root);
  return [LAB_VERSION, codeHash, conceptTimeframes(bundle), GRADER_VERSION, rubric?.version ?? null];
}

/** The chart timeframe of each archetype: its curated example's primary timeframe. */
export function conceptTimeframes(bundle: CompiledConceptBundle): Partial<Record<ExampleArchetype, TimeframeId>> {
  return Object.fromEntries(bundle.concept.examples.map((slot) => [slot.archetype, slot.primaryTimeframe]));
}

/** The labs one curated example builds, on the charts the player would use; cached with the example's QA result. */
export function slotLabs(
  scenario: ScenarioBundle,
  bundle: CompiledConceptBundle,
  archetype: ExampleArchetype,
  rubric: GradingRubric | null,
): LabId[] {
  const context = { mainTakeId: mainTake(bundle.recipe.events)?.id ?? null, rubric, model: modelOf(bundle) };
  const timeframes = roundTimeframes(conceptTimeframes(bundle), archetype);
  return labsForRecipe(bundle.recipe).filter((lab) => buildTaskOn(lab, scenario, timeframes, context) !== null);
}

/** The labs a concept supports: allowed by its recipe and built by enough of its curated examples. */
export function conceptLabs(bundle: CompiledConceptBundle, perSlot: LabId[][]): LabId[] {
  return labsForRecipe(bundle.recipe).filter(
    (lab) => perSlot.filter((labs) => labs.includes(lab)).length >= MIN_LAB_SLOTS,
  );
}

/** The index's lab catalogue; instructions, scoring and tips go to the Markdown map. */
export function labCatalog(
  file: LabsFile,
  setMarkdown: (key: string, path: string, text: string) => void,
  chunks: LabChunkIndex,
): LabCatalog {
  for (const lab of file.labs) {
    setMarkdown(`lab.${lab.id}.instructions`, `labs.${lab.id}.instructions`, lab.instructions);
    setMarkdown(`lab.${lab.id}.scoring`, `labs.${lab.id}.scoring`, lab.scoring);
    setMarkdown(`lab.${lab.id}.tip`, `labs.${lab.id}.tip`, lab.tip);
  }
  return {
    version: file.version,
    labs: file.labs.map(({ id, title, verb, summary }) => ({ id, title, verb, summary })),
    levels: file.levels.map(({ id, title, summary }) => ({ id, title, summary })),
    chunks,
  };
}

/**
 * Writes the lab chunks under content-hashed names, after clearing the folder, and returns their public paths: one
 * file of scenario inputs and the rubric, and one file of concepts per library (only concepts with a lab).
 */
export function writeLabChunks(
  outDir: string,
  publicPath: string,
  data: {
    contentVersion: string;
    generatorVersion: string;
    inputs: ScenarioInputs;
    rubric: GradingRubric | null;
    bundles: CompiledConceptBundle[];
    cards: ConceptCard[];
  },
): LabChunkIndex {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const write = (name: string, value: unknown) => {
    const json = JSON.stringify(value);
    const hash = createHash('sha256').update(json).digest('hex').slice(0, 12);
    const file = `${name}.${hash}.json`;
    writeFileSync(join(outDir, file), json);
    return `${publicPath}/${file}`;
  };
  const inputs: LabInputsChunk = {
    contentVersion: data.contentVersion,
    generatorVersion: data.generatorVersion,
    inputs: data.inputs,
    rubric: data.rubric,
  };
  const bundles = new Map(data.bundles.map((bundle) => [bundle.concept.id, bundle]));
  const library = (id: LibraryId): LabLibraryChunk => ({
    library: id,
    concepts: data.cards
      .filter((card) => card.library === id && card.labs.length > 0)
      .map((card): LabConceptChunk => {
        const bundle = bundles.get(card.id)!;
        return {
          id: card.id,
          title: card.title,
          library: id,
          family: card.family,
          classification: card.classification,
          labs: card.labs,
          recipe: bundle.recipe,
          mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
          timeframes: conceptTimeframes(bundle),
          grading: modelOf(bundle),
        };
      }),
  });
  return {
    inputs: write('inputs', inputs),
    libraries: Object.fromEntries(LIBRARY_IDS.map((id) => [id, write(id, library(id))])) as Record<LibraryId, string>,
  };
}
