/**
 * Simulator evaluation and statistics: the setup read from a generated market's ground truth, process scores for a
 * trade that follows the model and one that fights it, the debrief (opportunities, mistakes, journal draft), and the
 * statistics behind the debrief's numbers.
 */

import { describe, expect, it } from 'vitest';
import {
  advance,
  initialState,
  openMarket,
  placeOrder,
  type CommandResult,
  type Market,
  type OrderIntent,
  type SimContext,
  type SimSessionConfig,
  type SimState,
} from '@/engines/execution';
import { buildDebrief, evaluateTrade, GOOD_PROCESS, setupFacts, tradeSamples } from '@/engines/evaluation';
import { equityCurve, histogram, summarize, wilson, distribution, type TradeSample } from '@/engines/statistics';
import { inTradingWindow, sessionAt, sessionOpenMinutes } from '@/engines/scenario/session-clock';
import { scenarioSession } from '../helpers/simulator';

const CONCEPT = 'ict-2022-model';

function scenarioMarket(): { market: Market; config: SimSessionConfig } {
  const { market, config } = scenarioSession(CONCEPT, { config: { name: 'ICT 2022 model' } });
  return { market, config };
}

/** Plays a market from its start, placing `intent` when the clock reaches `at`, to the end. */
function playTrade(market: Market, config: SimSessionConfig, intent: OrderIntent, at: number): SimState {
  let next = 0;
  const ctx: SimContext = { market, newId: () => `id-${++next}` };
  let state = initialState(config);
  const apply = (result: CommandResult) => (state = result.state);
  apply(openMarket(state, ctx));
  let placeIndex = state.revealed;
  while (placeIndex <= market.endIndex && market.base.t[placeIndex]! < at) placeIndex++;
  apply(advance(state, ctx, placeIndex));
  apply(placeOrder(state, ctx, intent));
  expect(state.lastRejection).toBeNull();
  apply(advance(state, ctx, market.endIndex + 1));
  return state;
}

describe('setup facts', () => {
  it('reads the take, the shift, the model’s plan and the draw from ground truth', () => {
    const { market } = scenarioMarket();
    const setup = setupFacts(market)!;
    expect(setup).not.toBeNull();
    expect(setup.plan).not.toBeNull();
    const plan = setup.plan!;
    expect(setup.direction).toBe(plan.target > plan.entry ? 'long' : 'short');
    // The stop sits beyond the entry, on the side of the take's extreme.
    const s = setup.direction === 'long' ? 1 : -1;
    expect((plan.entry - plan.stop) * s).toBeGreaterThan(0);
    expect(setup.take.completedAt).toBeGreaterThanOrEqual(setup.take.startedAt);
    expect(setup.take.label).toMatch(/^the /);
    expect(setup.moments.length).toBeGreaterThan(2);
    expect(setup.moments.map((moment) => moment.time)).toEqual(
      [...setup.moments.map((moment) => moment.time)].sort((a, b) => a - b),
    );
  });

  it('knows the trading windows', () => {
    expect(inTradingWindow(9 * 60 + 30)).toBe(true);
    expect(inTradingWindow(3 * 60)).toBe(true);
    expect(inTradingWindow(12 * 60 + 30)).toBe(false);
    expect(inTradingWindow(21 * 60)).toBe(false);
    // The clock's session names and opens come from the same profile.
    expect([60, 150, 450, 630, 840, 700 + 60, 21 * 60].map((minute) => sessionAt(minute))).toEqual([
      'Asia',
      'London',
      'New York AM',
      'London close',
      'New York PM',
      'Between sessions',
      'Asia',
    ]);
    expect(sessionOpenMinutes()).toEqual([20 * 60, 2 * 60, 7 * 60, 13 * 60 + 30]);
  });
});

describe('process scores', () => {
  const { market, config } = scenarioMarket();
  const setup = setupFacts(market)!;
  const plan = setup.plan!;
  const side = setup.direction === 'long' ? 'buy' : 'sell';

  it('scores the model’s own trade as good process', () => {
    const state = playTrade(
      market,
      config,
      {
        side,
        type: 'limit',
        price: plan.entry,
        limitPrice: null,
        stopLoss: plan.stop,
        targets: [{ price: plan.target, fraction: 1 }],
        sizing: { mode: 'risk-percent', riskPercent: 1 },
        tif: 'gtc',
        note: 'The model',
      },
      Math.max(setup.shiftAt ?? setup.take.completedAt, setup.take.completedAt) + 60_000,
    );
    expect(state.trades).toHaveLength(1);
    const trade = state.trades[0]!;
    const evaluation = evaluateTrade(trade, { market, setup, plannedRiskPercent: 1, earlier: [] });
    expect(evaluation.process.basis).toBe('ground-truth');
    const byComponent = Object.fromEntries(evaluation.process.checks.map((check) => [check.component, check]));
    expect(byComponent.context!.result).toBe('pass');
    expect(byComponent['stop-logic']!.result).toBe('pass');
    expect(byComponent.location!.result).toBe('pass');
    expect(byComponent['target-logic']!.score).toBeGreaterThanOrEqual(0.8);
    expect(byComponent.risk!.result).toBe('pass');
    expect(evaluation.process.total).toBeGreaterThanOrEqual(GOOD_PROCESS);
    expect(evaluation.quadrant).toBe(trade.netPnl > 0 ? 'good-process-win' : 'good-process-loss');
    expect(evaluation.keyMoments.some((moment) => moment.kind === 'trade')).toBe(true);
  });

  it('marks a trade against the setup, entered early with a tight stop and double risk', () => {
    const opposite = side === 'buy' ? 'sell' : 'buy';
    // Before the take: price at the time decides where a tight stop and a near target go.
    const index = Math.max(market.startIndex, market.base.t.findIndex((time) => time >= setup.take.startedAt) - 30);
    const bid = market.base.c[index - 1]!;
    const unit = Math.abs(plan.entry - plan.stop) / 4;
    const s = opposite === 'buy' ? 1 : -1;
    const state = playTrade(
      market,
      config,
      {
        side: opposite,
        type: 'market',
        price: null,
        limitPrice: null,
        stopLoss: bid - s * unit,
        targets: [{ price: bid + s * unit, fraction: 1 }],
        sizing: { mode: 'risk-percent', riskPercent: 2 },
        tif: 'gtc',
        note: null,
      },
      market.base.t[index]!,
    );
    const trade = state.trades[0]!;
    const evaluation = evaluateTrade(trade, { market, setup, plannedRiskPercent: 1, earlier: [] });
    expect(evaluation.mistakes).toEqual(
      expect.arrayContaining(['against-setup', 'entered-before-confirmation', 'oversized']),
    );
    expect(evaluation.process.total).toBeLessThan(GOOD_PROCESS);
    expect(evaluation.quadrant.startsWith('poor-process')).toBe(true);
  });

  it('builds a debrief with the setup, its outcome and a journal draft', () => {
    const state = playTrade(
      market,
      config,
      {
        side,
        type: 'limit',
        price: plan.entry,
        limitPrice: null,
        stopLoss: plan.stop,
        targets: [{ price: plan.target, fraction: 1 }],
        sizing: { mode: 'risk-percent', riskPercent: 1 },
        tif: 'gtc',
        note: 'Took the model',
      },
      (setup.shiftAt ?? setup.take.completedAt) + 60_000,
    );
    const debrief = buildDebrief({
      sessionId: 'session',
      state,
      markets: [market],
      conceptTitle: () => 'ICT 2022 model',
    });
    expect(debrief.groundTruthAvailable).toBe(true);
    expect(debrief.evaluations).toHaveLength(1);
    expect(debrief.opportunities).toHaveLength(1);
    expect(debrief.opportunities[0]!.taken).toBe(true);
    expect(debrief.averageProcess).toBe(debrief.evaluations[0]!.process.total);
    expect(debrief.summary).toMatch(/1 trade, net/);
    expect(debrief.journalDraft).toMatch(/^# ICT 2022 model/);
    expect(debrief.journalDraft).toMatch(/Plan: Took the model/);

    const untraded = buildDebrief({ sessionId: 'session', state: { ...state, trades: [] }, markets: [market] });
    expect(untraded.opportunities[0]!.taken).toBe(false);
    expect(untraded.summary).toMatch(/No trades were taken\. 1 of 1 setup went untraded\./);
    expect(untraded.journalDraft).toMatch(/## Setups not taken/);

    const samples = tradeSamples(state.trades, debrief.evaluations, [market]);
    expect(samples[0]).toMatchObject({ kind: 'sim', processScore: debrief.evaluations[0]!.process.total });
    expect(samples[0]!.dimensions.archetype).toBe('clean');
  });
});

describe('statistics', () => {
  const sample = (r: number, closedAt: number): TradeSample => ({
    id: String(closedAt),
    kind: 'sim',
    openedAt: closedAt - 60_000,
    closedAt,
    direction: 'long',
    rMultiple: r,
    netPnl: r * 100,
    win: r > 0,
    dimensions: {},
    mistakes: [],
    processScore: null,
  });

  it('computes Wilson intervals that stay inside 0–1', () => {
    const none = wilson(0, 10);
    expect(none.rate).toBe(0);
    expect(none.interval.lower).toBe(0);
    expect(none.interval.upper).toBeCloseTo(0.2775, 3);
    const half = wilson(5, 10);
    expect(half.interval.lower).toBeCloseTo(0.2366, 3);
    expect(half.interval.upper).toBeCloseTo(0.7634, 3);
    expect(wilson(0, 0).n).toBe(0);
  });

  it('summarises results in R with expectancy, profit factor and drawdown', () => {
    const samples = [sample(2, 1), sample(-1, 2), sample(-1, 3), sample(3, 4), sample(0.01, 5)];
    const stats = summarize(samples);
    expect(stats).toMatchObject({ n: 5, wins: 2, losses: 2, breakeven: 1 });
    expect(stats.averageR).toBeCloseTo(0.602, 9);
    expect(stats.profitFactor).toBeCloseTo(501 / 200, 9);
    expect(stats.maxDrawdownR).toBe(2);
    const curve = equityCurve(samples);
    expect(curve.map((point) => point.cumulativeR)).toEqual([2, 1, 0, 3, 3.01]);
    expect(curve.map((point) => point.drawdownR)).toEqual([0, 1, 2, 0, 0]);
    expect(summarize([sample(1, 1)]).profitFactor).toBeNull();
  });

  it('describes distributions and bins histograms', () => {
    expect(distribution([3, 1, 2, 4])).toMatchObject({ n: 4, min: 1, median: 2.5, max: 4, mean: 2.5 });
    expect(distribution([])).toBeNull();
    expect(histogram([-1.2, -0.4, 0.3, 2.1], 1).map((bin) => [bin.from, bin.count])).toEqual([
      [-2, 1],
      [-1, 1],
      [0, 1],
      [1, 0],
      [2, 1],
    ]);
  });
});
