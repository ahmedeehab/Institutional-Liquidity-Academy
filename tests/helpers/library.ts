/**
 * The compiled library as the tests see it: the index, one concept bundle by id, every bundle, the scenario inputs
 * the app uses, and curated examples. Run `npm run content` (or `npm test`, which runs it first) to produce the files.
 * Paths are resolved from the working directory, so unit tests (Node) and component tests (happy-dom, which has no
 * file URLs) share these helpers.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CompiledConceptBundle, LibraryIndex } from '@/content-runtime/library-types';
import type { ExampleArchetype } from '@/engines/core';
import { exampleRequest, scenarioInputsFrom, type ExampleCell } from '@/engines/scenario/examples';
import { generateScenario } from '@/engines/scenario/generate';

const root = join(process.cwd(), 'src', 'generated', 'content');

export const libraryIndex = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')) as LibraryIndex;

const bundles = new Map<string, CompiledConceptBundle>();

export function conceptBundle(id: string): CompiledConceptBundle {
  let bundle = bundles.get(id);
  if (!bundle) {
    bundle = JSON.parse(readFileSync(join(root, 'concepts', `${id}.json`), 'utf8')) as CompiledConceptBundle;
    bundles.set(id, bundle);
  }
  return bundle;
}

export const allBundles = (): CompiledConceptBundle[] => libraryIndex.concepts.map((card) => conceptBundle(card.id));

export const scenarioInputs = scenarioInputsFrom(libraryIndex);

/** Generates one example cell of a concept, throwing on a generation error. */
export function generateCell(conceptId: string, cell: Omit<ExampleCell, 'recipe'>) {
  const result = generateScenario(exampleRequest({ recipe: conceptBundle(conceptId).recipe, ...cell }, scenarioInputs));
  if (!result.ok) throw new Error(`${conceptId}: ${result.error.message}`);
  return result.value;
}

/** A concept's curated example of one archetype, generated with its curated condition and seed. */
export function curatedExample(conceptId: string, archetype: ExampleArchetype = 'clean') {
  const slot = conceptBundle(conceptId).concept.examples.find((item) => item.archetype === archetype);
  if (!slot) throw new Error(`${conceptId} has no ${archetype} example`);
  return generateCell(conceptId, { condition: slot.condition, archetype, seed: slot.seeds[0]! });
}
