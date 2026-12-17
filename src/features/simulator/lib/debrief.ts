/**
 * Loading a session's debrief: the saved log folded into the final state, every market the session opened
 * regenerated (or read back from imported data), each trade evaluated against its market's ground truth, and the
 * statistics. A market that cannot be loaded leaves its trades scored on the account alone.
 */

import type { SimSessionRecord } from '@/db/records';
import type { ScenarioRef } from '@/engines/core';
import { buildDebrief, tradeSamples } from '@/engines/evaluation/debrief';
import type { Debrief } from '@/engines/evaluation/types';
import type { SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { foldEvents } from '@/engines/execution/state';
import { equityCurve, summarize } from '@/engines/statistics/summary';
import type { EquityPoint, SummaryStats, TradeSample } from '@/engines/statistics/types';
import { loadCatalog, loadMarket, sessionLibraries, type SimCatalog } from './markets';
import type { SessionStorage } from './storage';
import type { SimulatorPageData } from '../types';

export interface LoadedDebrief {
  record: SimSessionRecord;
  state: SimState;
  markets: (Market | null)[];
  debrief: Debrief;
  samples: TradeSample[];
  stats: SummaryStats;
  equity: EquityPoint[];
  /** Markets that could not be loaded. */
  missing: number[];
  /** The session's generated markets were drawn on an earlier generator, so regenerating them may differ. */
  outdated: boolean;
  conceptTitle: (id: string) => string;
  /** Each generated market's scenario (recipe, seed and cell), for journal entries captured from it. */
  scenarioRefs: (ScenarioRef | null)[];
}

export class DebriefError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DebriefError';
  }
}

export async function loadDebrief(
  sessionId: string,
  storage: SessionStorage,
  data: SimulatorPageData,
  onProgress: (message: string) => void,
): Promise<LoadedDebrief> {
  const stored = await storage.load(sessionId);
  if (!stored)
    throw new DebriefError(
      storage.durable
        ? 'This session is not saved in this profile on this device.'
        : 'This session was kept in this tab only, so it is gone after the page reloaded.',
    );
  const state = foldEvents(stored.events, stored.record.snapshot?.state ?? null);
  if (!state) throw new DebriefError('The session’s log could not be read.');
  const titles = new Map(data.concepts.map((concept) => [concept.id, concept.title] as const));
  const libraries = new Map(data.concepts.map((concept) => [concept.id, concept.library] as const));
  let catalog: SimCatalog | null = null;
  if (state.config.markets.some((ref) => ref.type === 'scenario')) {
    onProgress('Loading the library…');
    catalog = await loadCatalog(
      data.chunks,
      sessionLibraries(state.config, (id) => libraries.get(id) ?? null),
    );
  }
  const opened = Math.min(state.marketIndex + 1, state.config.markets.length);
  const markets: (Market | null)[] = [];
  const missing: number[] = [];
  for (let index = 0; index < opened; index++) {
    onProgress(opened > 1 ? `Regenerating market ${index + 1} of ${opened}…` : 'Regenerating the market…');
    try {
      markets.push(await loadMarket(state.config, index, catalog));
    } catch {
      markets.push(null);
      missing.push(index);
    }
  }
  const conceptTitle = (id: string) => titles.get(id) ?? id;
  const scenarioRefs = state.config.markets.map((ref): ScenarioRef | null => {
    if (ref.type !== 'scenario') return null;
    const recipe = catalog?.concepts.get(ref.conceptId)?.recipe;
    return recipe
      ? {
          recipeId: recipe.id,
          seed: ref.seed,
          condition: ref.condition,
          archetype: ref.archetype,
          generatorVersion: ref.generatorVersion,
        }
      : null;
  });
  const debrief = buildDebrief({ sessionId, state, markets, conceptTitle });
  const samples = tradeSamples(state.trades, debrief.evaluations, markets);
  const record = stored.record;
  // The session saves the scores of the trades it scored; the debrief scores them all, so the list shows its figures.
  const processScores = Object.fromEntries(
    debrief.evaluations.map((evaluation) => [
      evaluation.tradeId,
      evaluation.process.checks.length > 0 ? evaluation.process.total : null,
    ]),
  );
  if (
    record.result &&
    (record.result.averageProcess !== debrief.averageProcess ||
      JSON.stringify(record.result.processScores ?? {}) !== JSON.stringify(processScores))
  )
    storage
      .update(sessionId, { result: { ...record.result, averageProcess: debrief.averageProcess, processScores } })
      .catch(() => {
        // Showing the debrief does not depend on saving the scores.
      });
  return {
    record,
    state,
    markets,
    debrief,
    samples,
    stats: summarize(samples),
    equity: equityCurve(samples),
    missing,
    outdated: state.config.markets.some(
      (ref) => ref.type === 'scenario' && ref.generatorVersion !== data.generatorVersion,
    ),
    conceptTitle,
    scenarioRefs,
  };
}
