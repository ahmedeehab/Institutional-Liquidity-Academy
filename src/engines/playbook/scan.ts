/**
 * The scanner (Blueprint §18.4): a playbook version played on a set of generated markets. Each market's setup is
 * traded the playbook's way (its entry model, stop, targets and management); the setups whose readings pass every rule
 * are the playbook's occurrences, and the rest say which section turned them away. Every setup traded the same way,
 * rules or not, is the baseline: the difference is what the rules add.
 *
 * Imported datasets cannot be scanned yet: finding setups in arbitrary bars needs the detection engine.
 */

import { EXAMPLE_ARCHETYPES, MARKET_CONDITIONS, type ConceptId, type MarketCondition } from '../core';
import type { Market } from '../execution/market';
import { setupFacts } from '../evaluation/setup';
import type { GradingParams } from '../grading/types';
import { createPrng } from '../scenario/prng';
import { sessionAt } from '../scenario/session-clock';
import { wilson } from '../statistics/summary';
import { describeCondition, describeNegated } from './describe';
import { effectiveVerdict, evaluatePlaybook, firstFailingSection } from './evaluate';
import { readMarket } from './reading';
import { placeEntry, placeStop, placeTargets, walkTrade } from './trade';
import type {
  PlaybookDefinition,
  EvaluatedSection,
  PlaybookTrade,
  ScanCell,
  ScanMiss,
  ScanOccurrence,
  ScanStats,
  ScanSummary,
} from './types';

/** Markets a scan can play; the page offers these sizes. */
export const SCAN_SIZES = [24, 48, 96, 192] as const;

export interface ScanDraw {
  conceptIds: readonly ConceptId[];
  count: number;
  seed: number;
  generatorVersion: string;
  /** One condition for every market, or null for a random one each. */
  condition: MarketCondition | null;
}

/** The markets a scan plays: the concepts in turn (shuffled by the seed), each with an archetype, condition and seed. */
export function scanCells(draw: ScanDraw): ScanCell[] {
  if (draw.conceptIds.length === 0) return [];
  const order = createPrng(draw.seed, 'scan:order').shuffle([...draw.conceptIds]);
  return Array.from({ length: draw.count }, (_, index) => {
    const prng = createPrng(draw.seed, `scan:market:${index}`);
    return {
      conceptId: order[index % order.length]!,
      archetype: EXAMPLE_ARCHETYPES[prng.int(0, EXAMPLE_ARCHETYPES.length - 1)]!,
      condition: draw.condition ?? MARKET_CONDITIONS[prng.int(0, MARKET_CONDITIONS.length - 1)]!,
      seed: prng.int(0, 99_999),
      generatorVersion: draw.generatorVersion,
    };
  });
}

/** Plays one market: an occurrence when the setup passes the rules and the trade can be placed, else why not. */
export function scanMarket(
  market: Market,
  cell: ScanCell,
  definition: PlaybookDefinition,
  params: GradingParams,
): ScanOccurrence | ScanMiss {
  const setup = setupFacts(market);
  if (!setup)
    return { cell, reason: 'no-setup', section: null, detail: 'The market has no setup to trade.', trade: null };
  const entry = placeEntry(market, setup, definition);
  if (!entry.ok) return { cell, reason: entry.reason, section: 'entry', detail: entry.detail, trade: null };
  const stop = placeStop(market, setup, entry.value, definition.risk.stop);
  if (!stop.ok) return { cell, reason: stop.reason, section: null, detail: stop.detail, trade: null };
  const targets = placeTargets(market, setup, entry.value, stop.value, definition.targets);
  if (!targets.ok) return { cell, reason: targets.reason, section: null, detail: targets.detail, trade: null };

  const trade = walkTrade(market, setup.direction, entry.value, stop.value, targets.value, definition.management);
  const { snapshot } = readMarket(
    market,
    {
      direction: setup.direction,
      time: entry.value.time,
      entry: entry.value.price,
      stop: stop.value,
      target: targets.value[targets.value.length - 1]!.price,
      riskPercent: definition.risk.riskPercent,
      tradesToday: 0,
    },
    { params, conceptIds: [cell.conceptId], conditions: [cell.condition], hindsight: true },
  );
  const evaluation = evaluatePlaybook(definition, snapshot);
  if (evaluation.verdict === 'pass') {
    const minute = market.clock.minuteOfDay(entry.value.time);
    return { cell, trade, session: sessionAt(minute), unknown: evaluation.unknowns.length };
  }
  const section: EvaluatedSection | null = firstFailingSection(evaluation) ?? evaluation.unknowns[0]?.section ?? null;
  const failure =
    evaluation.failures.find((leaf) => leaf.section === section) ??
    evaluation.unknowns.find((leaf) => leaf.section === section);
  const detail = !failure
    ? 'The rules could not be read on this market.'
    : failure.verdict === 'unknown'
      ? `Could not read: ${describeCondition(failure.condition)}.`
      : section === 'invalidation'
        ? `Cancelled: ${describeCondition(failure.condition)}.`
        : `${effectiveVerdict(failure) === 'fail' && failure.negated ? describeNegated(failure.condition) : describeCondition(failure.condition)}: not met.`;
  return { cell, reason: section === 'invalidation' ? 'invalidated' : 'rules', section, detail, trade };
}

export function scanStats(trades: readonly PlaybookTrade[]): ScanStats {
  const closed = trades.filter((trade) => trade.outcome !== 'open');
  const wins = closed.filter((trade) => trade.outcome === 'win').length;
  const losses = closed.filter((trade) => trade.outcome === 'loss').length;
  const totalR = Math.round(trades.reduce((sum, trade) => sum + trade.rMultiple, 0) * 100) / 100;
  return {
    n: trades.length,
    wins,
    losses,
    scratches: closed.length - wins - losses,
    open: trades.length - closed.length,
    winRate: closed.length > 0 ? wilson(wins, closed.length) : null,
    expectancyR: trades.length > 0 ? Math.round((totalR / trades.length) * 100) / 100 : null,
    totalR,
  };
}

export const isOccurrence = (result: ScanOccurrence | ScanMiss): result is ScanOccurrence => 'session' in result;

/** A scan's results gathered: the occurrences' figures, the baseline, and what turned setups away. */
export function summarizeScan(
  results: readonly (ScanOccurrence | ScanMiss)[],
  meta: { versionId: string | null; scannedAt: number; generatorVersion: string; seed: number },
): ScanSummary {
  const occurrences = results.filter(isOccurrence);
  const misses = results.filter((result): result is ScanMiss => !isOccurrence(result));
  const traded = [
    ...occurrences.map((item) => item.trade),
    ...misses.flatMap((item) => (item.trade ? [item.trade] : [])),
  ];
  const rejectedBy: Partial<Record<EvaluatedSection, number>> = {};
  for (const miss of misses)
    if ((miss.reason === 'rules' || miss.reason === 'invalidated') && miss.section)
      rejectedBy[miss.section] = (rejectedBy[miss.section] ?? 0) + 1;
  const byCondition: Partial<Record<MarketCondition, ScanStats>> = {};
  for (const condition of new Set(occurrences.map((item) => item.cell.condition)))
    byCondition[condition] = scanStats(
      occurrences.filter((item) => item.cell.condition === condition).map((item) => item.trade),
    );
  const bySession: Record<string, ScanStats> = {};
  for (const session of new Set(occurrences.map((item) => item.session)))
    bySession[session] = scanStats(occurrences.filter((item) => item.session === session).map((item) => item.trade));
  return {
    ...meta,
    markets: results.length,
    setups: traded.length,
    occurrences,
    misses,
    stats: scanStats(occurrences.map((item) => item.trade)),
    baseline: scanStats(traded),
    rejectedBy,
    byCondition,
    bySession,
  };
}
