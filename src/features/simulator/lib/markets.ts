/**
 * Loading a session's markets: a generated market is regenerated from its cell in the scenario worker (the recipes
 * and scenario inputs come from the Learning Lab's runtime chunks); an imported dataset's range is read from storage
 * with three days of history before it.
 */

import { loadLabInputs, loadLabLibrary } from '@/content-runtime/chunks';
import type { LabChunkIndex, LabConceptChunk } from '@/content-runtime/library-types';
import { getRepositories } from '@/db/client';
import type { ConceptId, LibraryId } from '@/engines/core';
import type { SimSessionConfig } from '@/engines/execution/events';
import { marketFromBars, marketFromScenario, type Market } from '@/engines/execution/market';
import { fillModelFor } from '@/engines/execution/presets';
import type { ScenarioInputs } from '@/engines/scenario/examples';
import { getInstrument } from '@/engines/scenario/instruments';
import { requestScenario } from '@/components/charts/scenario-request';

export interface SimCatalog {
  inputs: ScenarioInputs;
  generatorVersion: string;
  concepts: Map<ConceptId, LabConceptChunk>;
}

/** The libraries a session's generated markets come from. */
export function sessionLibraries(config: SimSessionConfig, conceptLibrary: (id: ConceptId) => LibraryId | null) {
  const libraries = new Set<LibraryId>();
  for (const ref of config.markets)
    if (ref.type === 'scenario') {
      const library = conceptLibrary(ref.conceptId);
      if (library) libraries.add(library);
    }
  return [...libraries];
}

export async function loadCatalog(chunks: LabChunkIndex, libraries: readonly LibraryId[]): Promise<SimCatalog> {
  const [inputs, loaded] = await Promise.all([
    loadLabInputs(chunks.inputs),
    Promise.all(libraries.map((id) => loadLabLibrary(chunks.libraries[id]))),
  ]);
  return {
    inputs: inputs.inputs,
    generatorVersion: inputs.generatorVersion,
    concepts: new Map(loaded.flatMap((chunk) => chunk.concepts.map((concept) => [concept.id, concept] as const))),
  };
}

/** History loaded before an imported range starts. */
const DATASET_HISTORY_MS = 3 * 86_400_000;

export class MarketLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarketLoadError';
  }
}

export async function loadMarket(config: SimSessionConfig, index: number, catalog: SimCatalog | null): Promise<Market> {
  const ref = config.markets[index];
  if (!ref) throw new MarketLoadError(`The session has no market ${index + 1}.`);
  if (ref.type === 'scenario') {
    const concept = catalog?.concepts.get(ref.conceptId);
    if (!catalog || !concept) throw new MarketLoadError('This market’s concept is no longer in the library.');
    const bundle = await requestScenario(
      { recipe: concept.recipe, condition: ref.condition, archetype: ref.archetype, seed: ref.seed },
      catalog.inputs,
    );
    return marketFromScenario(
      index,
      ref,
      bundle,
      fillModelFor(config.fillPreset, bundle.instrument),
      concept.mainTakeId,
    );
  }
  const repositories = getRepositories();
  const dataset = await repositories.datasets.get(ref.datasetId);
  if (dataset?.deletedAt !== null) throw new MarketLoadError(`The data “${ref.name}” has been deleted.`);
  const bars = await repositories.datasets.readRange(
    ref.datasetId,
    { from: ref.start - DATASET_HISTORY_MS, to: ref.end },
    dataset.baseTimeframe,
  );
  if (bars.length < 3) throw new MarketLoadError(`The data “${ref.name}” has no bars in this range.`);
  const instrument = getInstrument(ref.instrument);
  return marketFromBars(
    index,
    ref,
    instrument,
    bars,
    dataset.baseTimeframe,
    fillModelFor(config.fillPreset, instrument),
  );
}
