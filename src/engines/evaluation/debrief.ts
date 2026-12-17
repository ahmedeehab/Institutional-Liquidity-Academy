/**
 * The session debrief (Blueprint §14.2): every trade evaluated, the setups each market offered (taken or missed), the
 * costliest habits, a summary in a few sentences and a journal draft in Markdown.
 */

import { formatR } from '../core';
import type { SimState } from '../execution/events';
import type { Market } from '../execution/market';
import { SIMULATOR_MODE_INFO } from '../execution/presets';
import type { ClosedTrade } from '../execution/types';
import type { TradeSample } from '../statistics/types';
import { evaluateTrade, GOOD_PROCESS } from './process';
import { sessionAt } from '../scenario/session-clock';
import { setupFacts } from './setup';
import type {
  Debrief,
  MistakeCost,
  MistakeTag,
  OutcomeQuadrant,
  ProcessComponent,
  SetupFacts,
  SetupOpportunity,
  TradeEvaluation,
} from './types';

export const MISTAKE_LABELS: Record<MistakeTag, string> = {
  'against-setup': 'trading against the setup',
  'entered-before-confirmation': 'entering before confirmation',
  'against-htf-bias': 'trading against the higher-timeframe bias',
  'outside-session-window': 'trading outside the killzones',
  'stop-inside-sweep': 'stops inside the setup',
  'target-before-liquidity': 'targets short of the liquidity',
  'target-past-liquidity': 'targets past the liquidity',
  oversized: 'oversizing',
  'moved-stop-away': 'moving the stop away',
  'early-break-even': 'break-even too early',
  'no-invalidation-defined': 'no invalidation',
  'chased-displacement': 'chasing the move',
  'ignored-news-window': 'trading into news',
  'revenge-trade': 'revenge trading',
  'early-exit': 'cutting winners short',
};

export const COMPONENT_LABELS: Record<ProcessComponent, string> = {
  context: 'Context',
  timing: 'Timing',
  location: 'Location',
  'stop-logic': 'Stop',
  'target-logic': 'Target',
  risk: 'Risk',
  management: 'Management',
};

export const QUADRANT_INFO: Record<OutcomeQuadrant, { title: string; note: string }> = {
  'good-process-win': { title: 'Good process, win', note: 'Earned. Repeat it.' },
  'good-process-loss': { title: 'Good process, loss', note: 'A normal loss: the plan was sound.' },
  'poor-process-win': { title: 'Poor process, win', note: 'Lucky. The result hides the habit.' },
  'poor-process-loss': { title: 'Poor process, loss', note: 'Fix the process before the result.' },
};

export interface DebriefInput {
  sessionId: string;
  /** The session's final state. */
  state: SimState;
  /** The session's markets by index; a market not loaded is null (its trades are scored on the account alone). */
  markets: readonly (Market | null)[];
  /** Concept titles, for the journal draft. */
  conceptTitle?: (conceptId: string) => string | null;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Setups of the markets that were opened. */
function setupsOf(input: DebriefInput): (SetupFacts | null)[] {
  return input.markets.map((market, index) => (market && index <= input.state.marketIndex ? setupFacts(market) : null));
}

export function evaluateTrades(input: DebriefInput, setups = setupsOf(input)): TradeEvaluation[] {
  const { state } = input;
  return state.trades.map((trade, index) => {
    const market = input.markets[trade.market] ?? null;
    if (!market) return accountOnly(trade);
    return evaluateTrade(trade, {
      market,
      setup: setups[trade.market] ?? null,
      plannedRiskPercent: state.config.defaultRiskPercent,
      earlier: state.trades.slice(0, index),
    });
  });
}

/** A trade whose market could not be loaded: only its outcome is known. */
function accountOnly(trade: ClosedTrade): TradeEvaluation {
  const win = trade.netPnl > 0;
  return {
    tradeId: trade.id,
    market: trade.market,
    process: { total: 0, basis: 'account', checks: [] },
    rMultiple: trade.rMultiple,
    plannedR: null,
    win,
    quadrant: win ? 'poor-process-win' : 'poor-process-loss',
    mistakes: [],
    keyMoments: [],
    conceptIds: [],
  };
}

export function opportunitiesOf(input: DebriefInput, setups = setupsOf(input)): SetupOpportunity[] {
  const out: SetupOpportunity[] = [];
  setups.forEach((setup, index) => {
    const plan = setup?.plan;
    const market = input.markets[index];
    if (!setup || !plan || !market) return;
    const risk = Math.abs(plan.entry - plan.stop);
    const until = setup.draw?.at ?? Infinity;
    out.push({
      market: index,
      conceptId: market.ref.type === 'scenario' ? market.ref.conceptId : null,
      direction: setup.direction,
      entry: plan.entry,
      stop: plan.stop,
      target: plan.target,
      at: plan.at,
      rewardR: risk > 0 ? Math.abs(plan.target - plan.entry) / risk : 0,
      outcome: setup.failed ? 'stop' : 'target',
      taken: input.state.trades.some(
        (trade) =>
          trade.market === index &&
          trade.direction === setup.direction &&
          trade.openedAt >= setup.take.startedAt &&
          trade.openedAt < until,
      ),
    });
  });
  return out;
}

export function mistakeCosts(evaluations: readonly TradeEvaluation[]): MistakeCost[] {
  const costs = new Map<MistakeTag, MistakeCost>();
  for (const evaluation of evaluations)
    for (const tag of evaluation.mistakes) {
      const cost = costs.get(tag) ?? { tag, count: 0, costR: 0 };
      cost.count++;
      cost.costR += evaluation.rMultiple;
      costs.set(tag, cost);
    }
  return [...costs.values()].sort((a, b) => a.costR - b.costR || b.count - a.count);
}

export function buildDebrief(input: DebriefInput): Debrief {
  const setups = setupsOf(input);
  const evaluations = evaluateTrades(input, setups);
  const opportunities = opportunitiesOf(input, setups);
  const mistakes = mistakeCosts(evaluations);
  const scored = evaluations.filter((evaluation) => evaluation.process.checks.length > 0);
  const averageProcess =
    scored.length > 0
      ? Math.round(scored.reduce((sum, evaluation) => sum + evaluation.process.total, 0) / scored.length)
      : null;
  const netR = evaluations.reduce((sum, evaluation) => sum + evaluation.rMultiple, 0);
  const summary = summaryText(input, evaluations, averageProcess, netR, mistakes, opportunities);
  return {
    sessionId: input.sessionId,
    evaluations,
    averageProcess,
    netR,
    summary,
    groundTruthAvailable: setups.some((setup) => setup !== null),
    opportunities,
    mistakes,
    journalDraft: journalDraft(input, evaluations, opportunities, mistakes, summary),
  };
}

function summaryText(
  input: DebriefInput,
  evaluations: readonly TradeEvaluation[],
  averageProcess: number | null,
  netR: number,
  mistakes: readonly MistakeCost[],
  opportunities: readonly SetupOpportunity[],
): string {
  const { state } = input;
  const parts: string[] = [];
  if (state.challenge === 'passed') parts.push('Challenge passed.');
  else if (state.challenge === 'failed')
    parts.push(`Challenge failed: ${state.challengeReason ?? 'a rule was broken'}`);
  if (evaluations.length === 0) parts.push('No trades were taken.');
  else {
    parts.push(
      `${plural(evaluations.length, 'trade')}, net ${formatR(netR)}${averageProcess !== null ? `, average process ${averageProcess}/100` : ''}.`,
    );
    const good = evaluations.filter((evaluation) => evaluation.process.total >= GOOD_PROCESS);
    if (averageProcess !== null)
      parts.push(
        `${good.length} with good process (${good.filter((evaluation) => evaluation.win).length} won), ${evaluations.length - good.length} without (${evaluations.filter((evaluation) => evaluation.process.total < GOOD_PROCESS && evaluation.win).length} won).`,
      );
    const worst = mistakes[0];
    if (worst && worst.costR < 0)
      parts.push(
        `The costliest habit: ${MISTAKE_LABELS[worst.tag]} (${formatR(worst.costR)} over ${plural(worst.count, 'trade')}).`,
      );
  }
  const missed = opportunities.filter((item) => !item.taken);
  if (opportunities.length > 0)
    parts.push(
      missed.length === 0
        ? `Every setup was traded.`
        : `${missed.length} of ${plural(opportunities.length, 'setup')} went untraded.`,
    );
  return parts.join(' ');
}

/** "09:41 New York", with the date for imported data (generated markets have no real dates). */
export function marketClockLabel(market: Market | null, time: number): string {
  if (!market) return new Date(time).toISOString().slice(11, 16) + ' UTC';
  const minute = market.clock.minuteOfDay(time);
  const clock = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  return market.clock.kind === 'exchange' ? `${market.clock.dayOf(time)} ${clock} New York` : `${clock} New York`;
}

function journalDraft(
  input: DebriefInput,
  evaluations: readonly TradeEvaluation[],
  opportunities: readonly SetupOpportunity[],
  mistakes: readonly MistakeCost[],
  summary: string,
): string {
  const { state } = input;
  const { config } = state;
  const lines: string[] = [
    `# ${config.name}`,
    '',
    `${SIMULATOR_MODE_INFO[config.mode].title} · ${plural(state.marketIndex + 1, 'market')} · ${config.fillPreset} fills · ${config.account.startingBalance.toLocaleString('en-US')} ${config.account.currency} account`,
    '',
    summary,
  ];
  state.trades.forEach((trade, index) => {
    const evaluation = evaluations[index]!;
    const market = input.markets[trade.market] ?? null;
    const precision = market?.instrument.pricePrecision ?? 5;
    const price = (value: number) => value.toFixed(precision);
    const concept =
      market?.ref.type === 'scenario' ? (input.conceptTitle?.(market.ref.conceptId) ?? market.ref.conceptId) : null;
    lines.push(
      '',
      `## ${index + 1}. ${trade.direction === 'long' ? 'Long' : 'Short'} ${trade.instrument}: ${formatR(trade.rMultiple)}${evaluation.process.checks.length ? `, process ${evaluation.process.total}` : ''}`,
      '',
    );
    if (concept) lines.push(`- Market ${trade.market + 1}: ${concept}`);
    lines.push(
      `- ${QUADRANT_INFO[evaluation.quadrant].title}. ${QUADRANT_INFO[evaluation.quadrant].note}`,
      `- Entry ${price(trade.averageEntry)} at ${marketClockLabel(market, trade.openedAt)}; stop ${price(trade.initialStop)}; ${trade.targets.length === 1 ? 'target' : 'targets'} ${trade.targets.map(price).join(', ')}${evaluation.plannedR !== null ? ` (${evaluation.plannedR.toFixed(1)} R planned)` : ''}`,
      `- Exit ${price(trade.averageExit)} at ${marketClockLabel(market, trade.closedAt)} (${trade.exitReason.replace('-', ' ')})`,
    );
    if (trade.note) lines.push(`- Plan: ${trade.note}`);
    const worked = evaluation.process.checks.filter((check) => check.result === 'pass');
    const work = evaluation.process.checks.filter((check) => check.result === 'partial' || check.result === 'fail');
    if (worked.length)
      lines.push(
        `- What worked: ${worked.map((check) => `${COMPONENT_LABELS[check.component]}: ${check.reason}`).join(' ')}`,
      );
    if (work.length)
      lines.push(
        `- To work on: ${work.map((check) => `${COMPONENT_LABELS[check.component]}: ${check.reason}`).join(' ')}`,
      );
  });
  const missed = opportunities.filter((item) => !item.taken);
  if (missed.length) {
    lines.push('', '## Setups not taken', '');
    for (const item of missed) {
      const market = input.markets[item.market] ?? null;
      const precision = market?.instrument.pricePrecision ?? 5;
      const concept = item.conceptId ? (input.conceptTitle?.(item.conceptId) ?? item.conceptId) : 'the setup';
      lines.push(
        `- Market ${item.market + 1}, ${concept}: ${item.direction} at ${item.entry.toFixed(precision)} (${marketClockLabel(market, item.at)}), stop ${item.stop.toFixed(precision)}, target ${item.target.toFixed(precision)}: ${item.rewardR.toFixed(1)} R, ${item.outcome === 'target' ? 'which reached its target' : 'which was stopped'}.`,
      );
    }
  }
  const lessons = mistakes.filter((item) => item.count > 0).slice(0, 3);
  if (lessons.length) {
    lines.push('', '## Lessons', '');
    for (const item of lessons)
      lines.push(`- Stop ${MISTAKE_LABELS[item.tag]}: ${plural(item.count, 'trade')}, ${formatR(item.costR)}.`);
  }
  return lines.join('\n');
}

/** Closed trades as statistics samples (simulator trades on generated markets; backtest trades on imported data). */
export function tradeSamples(
  trades: readonly ClosedTrade[],
  evaluations: readonly TradeEvaluation[],
  markets: readonly (Market | null)[],
): TradeSample[] {
  return trades.map((trade, index) => {
    const market = markets[trade.market] ?? null;
    const evaluation = evaluations[index];
    const ref = market?.ref;
    return {
      id: trade.id,
      kind: ref?.type === 'dataset' ? 'backtest' : 'sim',
      openedAt: trade.openedAt,
      closedAt: trade.closedAt,
      direction: trade.direction,
      rMultiple: trade.rMultiple,
      netPnl: trade.netPnl,
      win: trade.netPnl > 0,
      dimensions: {
        instrument: trade.instrument,
        direction: trade.direction,
        ...(market ? { session: sessionAt(market.clock.minuteOfDay(trade.openedAt)) } : {}),
        ...(ref?.type === 'scenario' ? { archetype: ref.archetype, condition: ref.condition } : {}),
      },
      mistakes: evaluation?.mistakes ?? [],
      processScore: evaluation && evaluation.process.checks.length > 0 ? evaluation.process.total : null,
    };
  });
}
