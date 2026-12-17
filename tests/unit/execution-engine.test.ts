/**
 * The simulator's execution engine: sizing, bracket validation, the fill walk inside bars (the OHLC path, the
 * conservative path, gaps, touch and through fills, stop-limits), partial targets and stop moves, prop rules, day
 * orders, the chart's forming bar, session costs, and a folded log that equals the live state.
 */

import { describe, expect, it } from 'vitest';
import type { BarColumns, InstrumentSymbol } from '@/engines/core';
import {
  advance,
  breakEven,
  cancelOrder,
  closePosition,
  coalesceClock,
  costsAt,
  drawdownFloor,
  fillModelFor,
  foldEvents,
  initialState,
  marketFromBars,
  moveStop,
  moveTarget,
  openMarket,
  placeOrder,
  positionOrders,
  replaceEntry,
  ruleGauges,
  RULE_PRESETS,
  sizeByRisk,
  splitQuantity,
  viewBars,
  windowStart,
  type CommandResult,
  type FillModelConfig,
  type OrderIntent,
  type PropRuleSet,
  type SimContext,
  type SimEventEnvelope,
  type SimMarketRef,
  type SimSessionConfig,
  type SimState,
  type StampedEvent,
} from '@/engines/execution';
import { emptyColumns } from '@/engines/scenario/bars';
import { getInstrument } from '@/engines/scenario/instruments';

const MIN = 60_000;
/** 09:30 New York on a Tuesday in January (UTC−5). */
const OPEN = Date.UTC(2025, 0, 14, 14, 30);
type Row = [open: number, high: number, low: number, close: number];

function columns(rows: Row[], times?: number[]): BarColumns {
  const out = emptyColumns(rows.length);
  rows.forEach(([o, h, l, c], index) => {
    out.t[index] = times?.[index] ?? OPEN + index * MIN;
    out.o[index] = o;
    out.h[index] = h;
    out.l[index] = l;
    out.c[index] = c;
    out.v[index] = 100;
  });
  return out;
}

/** Two quiet bars of history before the clock starts; the bid is 20,000. */
const HISTORY: Row[] = [
  [20000, 20002, 19998, 20000],
  [20000, 20002, 19998, 20000],
];

interface HarnessOptions {
  symbol?: InstrumentSymbol;
  fill?: FillModelConfig | 'ideal' | 'realistic' | 'conservative';
  rules?: PropRuleSet | null;
  mode?: SimSessionConfig['mode'];
  markets?: number;
  times?: number[];
  history?: Row[];
}

function harness(rows: Row[], options: HarnessOptions = {}) {
  const symbol = options.symbol ?? 'NAS100';
  const instrument = getInstrument(symbol);
  const fillModel = typeof options.fill === 'object' ? options.fill : fillModelFor(options.fill ?? 'ideal', instrument);
  const history = options.history ?? HISTORY;
  const base = columns([...history, ...rows], options.times);
  const refs = Array.from({ length: options.markets ?? 1 }, (_, index): Extract<SimMarketRef, { type: 'dataset' }> => ({
    type: 'dataset',
    datasetId: `data-${index}`,
    name: 'Test bars',
    instrument: symbol,
    start: base.t[history.length]!,
    end: base.t[base.length - 1]!,
  }));
  const config: SimSessionConfig = {
    mode: options.mode ?? 'backtest',
    name: 'Test',
    markets: refs,
    chartTimeframe: 'M1',
    account: { currency: 'USD', startingBalance: 100_000 },
    fillPreset: 'ideal',
    rules: options.rules ?? null,
    defaultRiskPercent: 1,
    playback: { pausable: true, guided: false, speed: 4 },
    level: null,
    scope: null,
    condition: null,
    seed: 1,
  };
  const markets = refs.map((ref, index) => marketFromBars(index, ref, instrument, base, 'M1', fillModel));
  let next = 0;
  const newId = () => `id-${++next}`;
  let ctx: SimContext = { market: markets[0]!, newId };
  let state: SimState = initialState(config);
  const log: StampedEvent[] = [{ event: { type: 'session-started', config }, at: base.t[0]! }];
  const apply = (result: CommandResult) => {
    state = result.state;
    log.push(...result.events);
    return result;
  };
  apply(openMarket(state, ctx));
  return {
    instrument,
    markets,
    log,
    get state() {
      return state;
    },
    get ctx() {
      return ctx;
    },
    apply,
    nextMarket() {
      ctx = { market: markets[state.marketIndex + 1]!, newId };
      return apply(openMarket(state, ctx));
    },
    play(bars = 1) {
      return apply(advance(state, ctx, state.revealed + bars));
    },
    place(patch: Partial<OrderIntent> = {}) {
      return apply(placeOrder(state, ctx, intent(patch)));
    },
  };
}

const intent = (patch: Partial<OrderIntent> = {}): OrderIntent => ({
  side: 'buy',
  type: 'limit',
  price: 19990,
  limitPrice: null,
  stopLoss: 19980,
  targets: [{ price: 20010, fraction: 1 }],
  sizing: { mode: 'risk-percent', riskPercent: 1 },
  tif: 'gtc',
  note: null,
  ...patch,
});

/** Bars that fill a buy limit at 19,990 (the second one trades exactly there). */
const TO_ENTRY: Row[] = [
  [20000, 20001, 19995, 19996],
  [19996, 19997, 19990, 19992],
];

/** A bar that fills nothing, so the market does not end with the bar under test. */
const QUIET: Row = [20005, 20006, 20004, 20005];

const lastRejection = (result: CommandResult) =>
  result.events.flatMap((item) => (item.event.type === 'order-rejected' ? [item.event.reason] : []))[0] ?? null;

describe('risk sizing', () => {
  it('sizes from the risk and the stop, rounding down to the step', () => {
    const nas = sizeByRisk(100_000, 1, 19990, 19980, getInstrument('NAS100'));
    expect(nas).toMatchObject({ quantity: 5, riskAmount: 1000, stopTicks: 40, warnings: [] });
    const eur = sizeByRisk(10_000, 1, 1.085, 1.083, getInstrument('EURUSD'));
    expect(eur.quantity).toBe(0.5);
    expect(eur.riskAmount).toBeCloseTo(100, 6);
  });

  it('warns when the smallest size risks more than planned', () => {
    const result = sizeByRisk(1_000, 0.25, 20000, 19900, getInstrument('NAS100'));
    expect(result.quantity).toBe(1);
    expect(result.warnings[0]).toMatch(/smallest size/);
  });

  it('splits a position across targets, the last taking the rest', () => {
    expect(splitQuantity(5, [0.5, 0.5], getInstrument('NAS100'))).toEqual([2, 3]);
    expect(splitQuantity(0.5, [0.34, 0.33, 0.33], getInstrument('EURUSD'))).toEqual([0.17, 0.16, 0.17]);
  });
});

describe('brackets', () => {
  it('rejects orders on the wrong side of the market, stops and targets', () => {
    const h = harness(TO_ENTRY);
    expect(lastRejection(h.place({ price: 20005 }))).toMatch(/buy limit goes below the ask/);
    expect(lastRejection(h.place({ stopLoss: 19995 }))).toMatch(/stop goes below the entry/);
    expect(lastRejection(h.place({ targets: [{ price: 19985, fraction: 1 }] }))).toMatch(/Target 1 goes above/);
    expect(
      lastRejection(
        h.place({
          targets: [
            { price: 20010, fraction: 0.5 },
            { price: 20020, fraction: 0.2 },
          ],
        }),
      ),
    ).toMatch(/add up to 100%/);
    expect(h.state.orders).toHaveLength(0);
    expect(h.state.lastRejection?.reason).toMatch(/add up to 100%/);
  });

  it('places the entry working and its stop and targets pending', () => {
    const h = harness(TO_ENTRY);
    h.place();
    const roles = h.state.orders.map((order) => [order.role, order.status, order.quantity]);
    expect(roles).toEqual([
      ['entry', 'working', 5],
      ['stop-loss', 'pending', 5],
      ['take-profit', 'pending', 5],
    ]);
  });

  it('cancels an entry with its bracket, but never a position’s stop', () => {
    const h = harness(TO_ENTRY);
    h.place();
    const entry = h.state.orders[0]!;
    h.apply(cancelOrder(h.state, entry.id));
    expect(h.state.orders.every((order) => order.status === 'cancelled')).toBe(true);

    const g = harness([...TO_ENTRY, [19992, 19995, 19991, 19994]]);
    g.place();
    g.play(2);
    const { stop } = positionOrders(g.state);
    expect(lastRejection(g.apply(cancelOrder(g.state, stop!.id)))).toMatch(/always keeps its stop/);
  });

  it('replaces a working entry, and keeps it when the replacement is invalid', () => {
    const h = harness(TO_ENTRY);
    h.place();
    h.apply(replaceEntry(h.state, h.ctx, intent({ price: 19992 })));
    const working = h.state.orders.filter((order) => order.status !== 'cancelled');
    expect(working.map((order) => order.price)).toEqual([19992, 19980, 20010]);
    const before = h.state.orders;
    expect(lastRejection(h.apply(replaceEntry(h.state, h.ctx, intent({ price: 20050 }))))).toMatch(/buy limit/);
    expect(h.state.orders).toEqual(before);
  });

  it('enforces a maximum risk per trade on entries and on stop moves', () => {
    const rules: PropRuleSet = { ...RULE_PRESETS.funded, newsRestriction: null };
    const h = harness([...TO_ENTRY, [19992, 19995, 19991, 19994]], { rules });
    expect(lastRejection(h.place({ sizing: { mode: 'risk-percent', riskPercent: 2 } }))).toMatch(/rules allow 1%/);
    h.place();
    h.play(2);
    expect(h.state.position).not.toBeNull();
    expect(lastRejection(h.apply(moveStop(h.state, h.ctx, 19900)))).toMatch(/rules allow 1%/);
    expect(lastRejection(h.apply(moveStop(h.state, h.ctx, 19985)))).toBeNull();
  });
});

describe('the fill walk', () => {
  it('fills a limit at its price and a target in a later bar', () => {
    const h = harness([...TO_ENTRY, [19992, 20011, 19991, 20010]]);
    h.place();
    h.play(2);
    expect(h.state.position).toMatchObject({ direction: 'long', quantity: 5, averageEntry: 19990 });
    h.play();
    const [trade] = h.state.trades;
    expect(trade).toMatchObject({ exitReason: 'take-profit', averageExit: 20010, netPnl: 2000, rMultiple: 2 });
    expect(trade!.mfeR).toBeCloseTo(2.1, 6);
    expect(trade!.maeR).toBe(0);
    expect(h.state.account.balance).toBe(102_000);
    expect(h.state.orders.find((order) => order.role === 'stop-loss')?.status).toBe('cancelled');
  });

  it('needs a tick through the limit when fills are “through”', () => {
    const fill = { ...fillModelFor('ideal', getInstrument('NAS100')), limitFill: 'through' as const };
    const h = harness([...TO_ENTRY, [19992, 19993, 19989.75, 19991], QUIET], { fill });
    h.place();
    h.play(2);
    expect(h.state.position).toBeNull();
    h.play();
    expect(h.state.position?.averageEntry).toBe(19990);
  });

  it('walks an up bar low first and a down bar high first', () => {
    const up = harness([...TO_ENTRY, [19995, 20015, 19975, 20005]]);
    up.place();
    up.play(3);
    expect(up.state.trades[0]?.exitReason).toBe('stop-loss');

    const down = harness([...TO_ENTRY, [19995, 20015, 19975, 19985]]);
    down.place();
    down.play(3);
    expect(down.state.trades[0]?.exitReason).toBe('take-profit');
  });

  it('visits the adverse extreme first in the conservative model', () => {
    const fill: FillModelConfig = { ...fillModelFor('ideal', getInstrument('NAS100')), intrabarPath: 'conservative' };
    const h = harness([...TO_ENTRY, [19995, 20015, 19975, 19985]], { fill });
    h.place();
    h.play(3);
    expect(h.state.trades[0]).toMatchObject({ exitReason: 'stop-loss', averageExit: 19980, rMultiple: -1 });
  });

  it('fills a stop gapped through at the open', () => {
    const h = harness([...TO_ENTRY, [19970, 19975, 19965, 19972]]);
    h.place();
    h.play(3);
    const [trade] = h.state.trades;
    expect(trade).toMatchObject({ exitReason: 'stop-loss', averageExit: 19970, rMultiple: -2 });
    expect(trade!.exits[0]!.slippageTicks).toBe(40);
  });

  it('closes part of the position at each target and shrinks the stop', () => {
    const targets = [
      { price: 20000, fraction: 0.5 },
      { price: 20010, fraction: 0.5 },
    ];
    const h = harness([...TO_ENTRY, [19992, 20001, 19991, 20000], [20000, 20011, 19999, 20010]]);
    h.place({ targets });
    h.play(3);
    expect(h.state.position?.quantity).toBe(3);
    expect(positionOrders(h.state).stop?.quantity).toBe(3);
    h.play();
    const [trade] = h.state.trades;
    expect(trade).toMatchObject({ exitReason: 'take-profit', quantity: 5, netPnl: 1600 });
    expect(trade!.rMultiple).toBeCloseTo(1.6, 9);
    expect(trade!.averageExit).toBe(20006);
  });

  it('moves the stop to break-even and names the exit', () => {
    const h = harness([...TO_ENTRY, [19992, 20001, 19991, 20000], [20000, 20001, 19985, 19986]]);
    h.place({ targets: [{ price: 20020, fraction: 1 }] });
    h.play(3);
    h.apply(breakEven(h.state, h.ctx));
    expect(h.state.position?.stopLoss).toBe(19990);
    h.play();
    expect(h.state.trades[0]).toMatchObject({ exitReason: 'break-even', netPnl: 0, finalStop: 19990 });
  });

  it('keeps stops and targets on the far side of the price', () => {
    const h = harness([...TO_ENTRY, [19992, 20001, 19991, 20000], QUIET]);
    h.place();
    h.play(3);
    expect(lastRejection(h.apply(moveStop(h.state, h.ctx, 20001)))).toMatch(/would fill at once/);
    const target = positionOrders(h.state).targets[0]!;
    expect(lastRejection(h.apply(moveTarget(h.state, h.ctx, target.id, 19995)))).toMatch(/would fill at once/);
    h.apply(moveTarget(h.state, h.ctx, target.id, 20020));
    expect(positionOrders(h.state).targets[0]?.price).toBe(20020);
  });

  it('triggers a stop-limit, and works it as a limit after a gap past the limit', () => {
    const order = { type: 'stop-limit' as const, price: 20005, limitPrice: 20006, stopLoss: 19995 };
    const targets = [{ price: 20020, fraction: 1 }];
    const sizing = { mode: 'quantity' as const, quantity: 1 };
    const h = harness([[20000, 20005.5, 19999, 20005], QUIET]);
    h.place({ ...order, targets, sizing });
    h.play();
    expect(h.state.position?.averageEntry).toBe(20005);

    const gap = harness([[20008, 20009, 20004, 20005], QUIET]);
    gap.place({ ...order, targets, sizing });
    gap.play();
    expect(gap.state.orders[0]?.triggered).toBe(true);
    expect(gap.state.position?.averageEntry).toBe(20006);
  });

  it('fills market orders at the ask plus slippage and charges commission', () => {
    const h = harness([[20000, 20003, 19999, 20002]], { fill: 'realistic' });
    const costs = costsAt(h.ctx.market, 1);
    h.place({ type: 'market', price: null });
    const position = h.state.position!;
    const fill = position.entries[0]!;
    expect(fill.price).toBe(20000 + costs.spread + costs.slippage);
    expect(fill.spreadTicks).toBe(costs.spreadTicks);
    expect(fill.slippageTicks).toBe(costs.slippageTicks);
    expect(fill.commission).toBe(2 * position.quantity);
    expect(h.state.account.balance).toBe(100_000 - fill.commission);
    h.apply(closePosition(h.state, h.ctx));
    expect(h.state.trades[0]?.exitReason).toBe('manual');
    expect(h.state.trades[0]!.netPnl).toBeLessThan(0);
  });
});

describe('prop rules', () => {
  const base: PropRuleSet = {
    id: 'test',
    name: 'Test rules',
    dailyLoss: { limit: { mode: 'percent', value: 2 }, basis: 'balance' },
    maxDrawdown: null,
    profitTarget: { mode: 'percent', value: 10 },
    minTradingDays: null,
    newsRestriction: null,
    weekendHolding: true,
    consistency: null,
    maxRiskPerTrade: null,
  };

  it('closes the position at the daily loss limit and fails the challenge', () => {
    const h = harness([...TO_ENTRY, [19985, 19986, 19960, 19962], [19962, 19970, 19950, 19960]], {
      rules: base,
      mode: 'challenge',
    });
    h.place({ stopLoss: 19900, targets: [{ price: 20100, fraction: 1 }], sizing: { mode: 'quantity', quantity: 5 } });
    h.play(2);
    const result = h.play(2);
    expect(result.stopped).toBe('session-end');
    expect(h.state).toMatchObject({ status: 'ended', endReason: 'rule-failure', challenge: 'failed' });
    expect(h.state.breaches[0]).toMatchObject({ ruleId: 'daily-loss', severity: 'violation' });
    expect(h.state.trades[0]).toMatchObject({ exitReason: 'rule-breach', averageExit: 19970 });
    expect(h.state.account.balance).toBe(98_000);
  });

  it('trails a drawdown floor that locks at the starting balance', () => {
    const state = initialState({ ...harness(TO_ENTRY).state.config, rules: RULE_PRESETS['one-step'] });
    const rules = RULE_PRESETS['one-step'];
    expect(drawdownFloor(state, rules, 100_000)).toBe(94_000);
    expect(drawdownFloor(state, rules, 103_000)).toBe(97_000);
    expect(drawdownFloor(state, rules, 107_000)).toBe(100_000);
    expect(drawdownFloor(state, RULE_PRESETS['two-step-1'], 120_000)).toBe(90_000);
    const gauges = ruleGauges(state, rules, 97_000);
    expect(gauges.map((gauge) => gauge.id)).toEqual([
      'daily-loss',
      'max-drawdown',
      'profit-target',
      'min-trading-days',
    ]);
    expect(gauges[0]).toMatchObject({ used: 0.75, tone: 'warning' });
  });

  it('passes a challenge once the target, the trading days and a flat book line up', () => {
    const rules: PropRuleSet = {
      ...base,
      dailyLoss: null,
      profitTarget: { mode: 'percent', value: 1 },
      minTradingDays: 2,
    };
    const h = harness([...TO_ENTRY, [19992, 20011, 19991, 20010], [20010, 20012, 20008, 20010]], {
      rules,
      mode: 'challenge',
      markets: 2,
    });
    h.place();
    h.play(3);
    expect(h.state.account.balance).toBe(102_000);
    expect(h.state.challenge).toBe('active');
    expect(h.play().stopped).toBe('market-end');
    h.nextMarket();
    expect(h.state.account.day).toBe('Day 2');
    h.place();
    expect(h.play(3).stopped).toBe('session-end');
    expect(h.state).toMatchObject({ challenge: 'passed', endReason: 'target-reached' });
    expect(h.state.account.tradingDays).toEqual(['Day 1', 'Day 2']);
  });

  it('fails a challenge whose last day ends short of the target', () => {
    const h = harness([[20000, 20001, 19999, 20000]], { rules: base, mode: 'challenge' });
    expect(h.play().stopped).toBe('session-end');
    expect(h.state.challenge).toBe('failed');
    expect(h.state.challengeReason).toMatch(/not reached in 1 trading days/);
  });

  it('closes positions before the weekend when holding is not allowed', () => {
    const friday = Date.UTC(2025, 0, 17, 21, 57);
    const times = [friday, friday + MIN, friday + 2 * MIN, Date.UTC(2025, 0, 19, 23, 0)];
    const h = harness(
      [
        [20000, 20001, 19999, 20001],
        [20010, 20011, 20009, 20010],
      ],
      { rules: { ...base, weekendHolding: false }, times },
    );
    h.place({ type: 'market', price: null });
    h.play(2);
    expect(h.state.breaches[0]?.ruleId).toBe('weekend-holding');
    expect(h.state.trades[0]).toMatchObject({ exitReason: 'rule-breach', averageExit: 20001 });
  });
});

describe('the clock', () => {
  it('expires day orders when the trading day rolls at 17:00 New York', () => {
    const start = Date.UTC(2025, 0, 14, 21, 57);
    const times = [0, 1, 2, 3].map((index) => start + index * MIN);
    const h = harness(
      [
        [20000, 20001, 19999, 20000],
        [20000, 20001, 19999, 20000],
      ],
      { times },
    );
    h.place({ price: 19900, stopLoss: 19890, tif: 'day' });
    h.play();
    expect(h.state.orders[0]?.status).toBe('working');
    h.play();
    expect(h.state.orders[0]?.status).toBe('cancelled');
    expect(h.log.some((item) => item.event.type === 'order-cancelled' && item.event.reason === 'expired')).toBe(true);
  });

  it('shows completed bars and the bar still forming, never later prices', () => {
    const rows: Row[] = Array.from({ length: 8 }, (_, index) => [100 + index, 101 + index, 99 + index, 100.5 + index]);
    const h = harness(rows, { history: [[100, 101, 99, 100]] });
    const market = h.ctx.market;
    const m5 = viewBars(market, 'M5', 7);
    expect(m5.length).toBe(2);
    expect([m5.o[1], m5.h[1], m5.l[1], m5.c[1]]).toEqual([104, 106, 103, 105.5]);
    const full = viewBars(market, 'M5', 9);
    expect(full.length).toBe(2);
    expect(full.c[1]).toBe(107.5);
    expect(viewBars(market, 'M1', 4).length).toBe(4);

    // A window keeps the newest bars, its first bar moving in steps; the forming bar stays last.
    const windowed = viewBars(market, 'M1', 8, { max: 5, step: 2 });
    expect(windowed.length).toBe(4);
    expect(windowed.t[0]).toBe(market.base.t[4]);
    expect(viewBars(market, 'M1', 7, { max: 5, step: 2 }).t[0]).toBe(market.base.t[2]);
    const formingWindow = viewBars(market, 'M5', 7, { max: 1, step: 1 });
    expect(formingWindow.length).toBe(1);
    expect([formingWindow.o[0], formingWindow.h[0], formingWindow.l[0], formingWindow.c[0]]).toEqual([
      104, 106, 103, 105.5,
    ]);
    expect(windowStart(10, { max: 4, step: 3 })).toBe(6);
    expect(windowStart(3, { max: 4, step: 3 })).toBe(0);
  });

  it('prices sessions: base spread in New York, wider in Asia and at rollover, wider again around news', () => {
    const times = [Date.UTC(2025, 0, 14, 14, 30), Date.UTC(2025, 0, 14, 22, 0), Date.UTC(2025, 0, 15, 2, 0)];
    const h = harness([[1.08, 1.0801, 1.0799, 1.08]], {
      symbol: 'EURUSD',
      fill: 'realistic',
      history: [
        [1.08, 1.0801, 1.0799, 1.08],
        [1.08, 1.0801, 1.0799, 1.08],
      ],
      times,
    });
    const market = h.ctx.market;
    expect([0, 1, 2].map((index) => costsAt(market, index).spreadTicks)).toEqual([2, 30, 6]);
    market.news.push({ time: times[0]!, impact: 'high', title: 'CPI' });
    expect(costsAt(market, 0)).toMatchObject({ spreadTicks: 6, inNews: true });
  });
});

describe('the event log', () => {
  it('folds to the live state, with or without the intermediate clock moves', () => {
    const targets = [
      { price: 20000, fraction: 0.5 },
      { price: 20010, fraction: 0.5 },
    ];
    const h = harness(
      [
        [20000, 20001, 19995, 19996],
        [19996, 19997, 19989, 19992],
        [19992, 20001, 19991, 20000],
        [20000, 20004, 19999, 20003],
        [20003, 20011, 19999, 20010],
      ],
      { fill: 'realistic' },
    );
    h.place({ targets, note: 'Sweep of the Asian low' });
    for (let bar = 0; bar < 5; bar++) h.play();
    expect(h.state.trades).toHaveLength(1);
    expect(h.state.trades[0]?.note).toBe('Sweep of the Asian low');
    const envelopes = (items: StampedEvent[]): SimEventEnvelope[] =>
      items.map(({ event, at }, index) => ({
        id: `event-${index}`,
        sessionId: 'session',
        seq: index + 1,
        cursorTime: at,
        recordedAt: 0,
        event,
      }));
    const folded = foldEvents(envelopes(h.log))!;
    expect({ ...folded, seq: 0 }).toEqual(h.state);
    const coalesced = coalesceClock(h.log);
    expect(coalesced.length).toBeLessThan(h.log.length);
    expect({ ...foldEvents(envelopes(coalesced))!, seq: 0 }).toEqual(h.state);
  });
});
