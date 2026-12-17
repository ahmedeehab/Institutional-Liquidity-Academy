/**
 * Running a scan in the page (Blueprint §18.4, R60): the markets are generated in the scenario worker one at a time
 * (uncached), and each is read and traded here, between frames, so the page stays responsive and the scan can be
 * stopped. The recipes come from the Learning Lab's runtime chunks, like the simulator's markets.
 */

import { requestScenarioOnce } from '@/components/charts/scenario-request';
import { loadLabInputs, loadLabLibrary } from '@/content-runtime/chunks';
import type { LabConceptChunk } from '@/content-runtime/library-types';
import type { ConceptId, LibraryId, MarketCondition } from '@/engines/core';
import { marketFromScenario } from '@/engines/execution/market';
import { fillModelFor } from '@/engines/execution/presets';
import { MODE_WINDOWS } from '@/engines/execution/select';
import { scanCells, scanMarket, summarizeScan } from '@/engines/playbook/scan';
import type { PlaybookDefinition, ScanMiss, ScanOccurrence, ScanSummary } from '@/engines/playbook/types';
import type { PlaybooksPageData } from '../types';

export interface ScanOptions {
  conceptIds: readonly ConceptId[];
  count: number;
  seed: number;
  condition: MarketCondition | null;
}

export interface ScanProgress {
  done: number;
  total: number;
  occurrences: number;
}

export class ScanStopped extends Error {
  constructor() {
    super('The scan was stopped.');
    this.name = 'ScanStopped';
  }
}

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Plays a definition on generated markets of the chosen setups. */
export async function runScan(
  definition: PlaybookDefinition,
  versionId: string | null,
  options: ScanOptions,
  data: Pick<PlaybooksPageData, 'concepts' | 'labChunks' | 'gradingParams' | 'generatorVersion'>,
  onProgress: (progress: ScanProgress) => void,
  signal: AbortSignal,
): Promise<ScanSummary> {
  if (!data.labChunks) throw new Error('The library was built without its market recipes, so nothing can be scanned.');
  const chunks = data.labChunks;
  const libraries = [
    ...new Set(
      options.conceptIds.flatMap((id) => {
        const library = data.concepts.find((concept) => concept.id === id)?.library;
        return library ? [library] : [];
      }),
    ),
  ] as LibraryId[];
  const [inputs, loaded] = await Promise.all([
    loadLabInputs(chunks.inputs),
    Promise.all(libraries.map((library) => loadLabLibrary(chunks.libraries[library]))),
  ]);
  const recipes = new Map<string, LabConceptChunk>(
    loaded.flatMap((chunk) => chunk.concepts.map((concept) => [concept.id, concept] as const)),
  );
  const conceptIds = options.conceptIds.filter((id) => recipes.has(id));
  if (conceptIds.length === 0) throw new Error('None of the chosen setups has markets to scan.');
  const cells = scanCells({
    conceptIds,
    count: options.count,
    seed: options.seed,
    generatorVersion: inputs.generatorVersion,
    condition: options.condition,
  });
  const results: (ScanOccurrence | ScanMiss)[] = [];
  let occurrences = 0;
  onProgress({ done: 0, total: cells.length, occurrences });
  for (const [index, cell] of cells.entries()) {
    if (signal.aborted) throw new ScanStopped();
    const concept = recipes.get(cell.conceptId)!;
    const bundle = await requestScenarioOnce(
      { recipe: concept.recipe, condition: cell.condition, archetype: cell.archetype, seed: cell.seed },
      inputs.inputs,
    );
    if (signal.aborted) throw new ScanStopped();
    const market = marketFromScenario(
      0,
      {
        type: 'scenario',
        conceptId: cell.conceptId,
        condition: cell.condition,
        archetype: cell.archetype,
        seed: cell.seed,
        generatorVersion: cell.generatorVersion,
        window: MODE_WINDOWS['free-replay'],
      },
      bundle,
      fillModelFor('realistic', bundle.instrument),
      concept.mainTakeId,
    );
    const result = scanMarket(market, cell, definition, data.gradingParams);
    results.push(result);
    if ('session' in result) occurrences++;
    onProgress({ done: index + 1, total: cells.length, occurrences });
    await nextFrame();
  }
  return summarizeScan(results, {
    versionId,
    scannedAt: Date.now(),
    generatorVersion: inputs.generatorVersion,
    seed: options.seed,
  });
}
