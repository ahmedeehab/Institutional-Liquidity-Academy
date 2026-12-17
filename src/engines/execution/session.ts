/**
 * Session commands (Blueprint §14.2). Each reads the state and the market, decides what happens and returns the
 * events, applying each as it is emitted so later steps see earlier ones. The clock plays the finest bars one at a
 * time; inside each bar the fill engine (§14.3) walks a price path and fills whatever the path crosses, in order.
 *
 * Prices on the chart are bids. A buy fills at the ask (bid plus the spread), so a buy stop triggers when the bid
 * reaches its price minus the spread and a buy limit when the bid falls to its price minus the spread.
 */

import type { OrderId, Price, UtcMs } from '../core';
import type { CancelReason, SimEndReason, SimEvent, SimState } from './events';
import { directionOf, exitSide, moneyFor, roundToTick, sign } from './instrument';
import { closeTime, costsAt, excursion, newsNear, priceAt, type BarCosts, type Market } from './market';
import { buildBracket, plannedEntry } from './orders';
import { dailyLossFloor, drawdownFloor, passCheck } from './rules';
import { applyEvent, positionOrders, positionPnl, workingEntry } from './state';
import type { ClosedTrade, ExitReason, Fill, Order, OrderIntent, Position } from './types';

export interface SimContext {
  /** The session's current market. */
  market: Market;
  /** Ids for orders, fills, positions and trades; events record them, so folding is exact. */
  newId: () => string;
}

export interface StampedEvent {
  event: SimEvent;
  /** Market time it happened. */
  at: UtcMs;
}

export interface CommandResult {
  state: SimState;
  events: StampedEvent[];
  /** Why the clock stopped short of its target: the market or the whole session ended. */
  stopped: 'market-end' | 'session-end' | null;
}

class Emitter {
  readonly events: StampedEvent[] = [];
  constructor(public state: SimState) {}
  emit(event: SimEvent, at: UtcMs) {
    this.state = applyEvent(this.state, event, at);
    this.events.push({ event, at });
  }
  result(stopped: CommandResult['stopped'] = null): CommandResult {
    return { state: this.state, events: this.events, stopped };
  }
}

/** A gap between bars longer than this is a weekend. */
const WEEKEND_GAP_MS = 36 * 3_600_000;

/** A challenge counts each market as one trading day; other sessions use the market's New York trading day. */
export function dayKey(state: SimState, market: Market, time: UtcMs): string {
  if (state.config.mode === 'challenge') return `Day ${market.index + 1}`;
  const date = market.clock.dayOf(time);
  return state.config.markets.length > 1 ? `Market ${market.index + 1}, ${date}` : date;
}

/** The current quote: the last close is the bid. */
export function currentQuote(state: SimState, market: Market): { bid: number; ask: number; costs: BarCosts } {
  const costs = costsAt(market, state.revealed - 1);
  const bid = priceAt(market, state.revealed);
  return { bid, ask: bid + costs.spread, costs };
}

/** Equity marked at the close of base bar `index`. */
function equityAtBar(state: SimState, market: Market, index: number): number {
  if (!state.position || index < 0) return state.account.balance;
  const costs = costsAt(market, index);
  return state.account.balance + positionPnl(state.position, market.base.c[index]!, costs.spread, market.instrument);
}

/** Opens a market: the clock starts at its start, with the bars before it as history. */
export function openMarket(state: SimState, ctx: SimContext): CommandResult {
  const em = new Emitter(state);
  if (state.status !== 'running' || state.marketOpen) return em.result();
  const { market } = ctx;
  const at = closeTime(market, market.startIndex - 1);
  em.emit(
    {
      type: 'market-opened',
      index: market.index,
      at,
      revealed: market.startIndex,
      instrument: market.instrument.symbol,
    },
    at,
  );
  em.emit({ type: 'day-started', day: dayKey(em.state, market, at), equity: em.state.account.balance }, at);
  return em.result();
}

function reject(state: SimState, reason: string): CommandResult {
  const em = new Emitter(state);
  em.emit({ type: 'order-rejected', reason }, state.now);
  return em.result();
}

/** Places a bracket. A market entry fills at once: buys at the ask, sells at the bid, both less slippage. */
export function placeOrder(state: SimState, ctx: SimContext, intent: OrderIntent): CommandResult {
  if (state.status !== 'running' || !state.marketOpen) return reject(state, 'The market is closed.');
  if (state.position) return reject(state, 'One position at a time: manage or close the open one first.');
  if (workingEntry(state)) return reject(state, 'An entry order is already working: change or cancel it first.');
  const rules = state.config.rules;
  const { market } = ctx;
  if (rules?.newsRestriction) {
    const { minutesBefore, minutesAfter, impacts } = rules.newsRestriction;
    const near = newsNear(market, state.now, minutesBefore, minutesAfter, impacts);
    if (near.length > 0)
      return reject(
        state,
        `No new trades from ${minutesBefore} minutes before to ${minutesAfter} minutes after a high-impact release (${near[0]!.title}).`,
      );
  }
  const quote = currentQuote(state, market);
  const plan = buildBracket(
    intent,
    quote,
    state.account.balance,
    market.instrument,
    rules,
    state.now,
    market.index,
    ctx.newId,
  );
  if ('problem' in plan) return reject(state, plan.problem);
  const em = new Emitter(state);
  em.emit({ type: 'order-placed', order: plan.entry, intent }, state.now);
  em.emit({ type: 'order-placed', order: plan.stop, intent: null }, state.now);
  for (const target of plan.targets) em.emit({ type: 'order-placed', order: target, intent: null }, state.now);
  if (plan.entry.type === 'market') {
    const buy = plan.entry.side === 'buy';
    const reference = buy ? quote.ask : quote.bid;
    const price = buy ? quote.ask + quote.costs.slippage : quote.bid - quote.costs.slippage;
    executeFill(em, ctx, plan.entry.id, price, state.now, { reference, costs: quote.costs, bar: state.revealed - 1 });
  }
  return em.result();
}

/** Cancels a working entry with its bracket, or one target of the open position (the stop always stays). */
export function cancelOrder(state: SimState, orderId: OrderId): CommandResult {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order || (order.status !== 'working' && order.status !== 'pending'))
    return reject(state, 'That order is no longer working.');
  if (order.role === 'stop-loss') return reject(state, 'A position always keeps its stop: move it instead.');
  const em = new Emitter(state);
  em.emit({ type: 'order-cancelled', orderId, reason: 'user' }, state.now);
  if (order.role === 'entry')
    for (const child of state.orders.filter((item) => item.parentId === orderId && item.status === 'pending'))
      em.emit({ type: 'order-cancelled', orderId: child.id, reason: 'parent-cancelled' }, state.now);
  return em.result();
}

/** Replaces the working entry and its bracket with a new one; a replacement that cannot be placed leaves it alone. */
export function replaceEntry(state: SimState, ctx: SimContext, intent: OrderIntent): CommandResult {
  const entry = workingEntry(state);
  if (!entry) return placeOrder(state, ctx, intent);
  const cancelled = cancelOrder(state, entry.id);
  const placed = placeOrder(cancelled.state, ctx, intent);
  const rejection = placed.events.find((item) => item.event.type === 'order-rejected');
  if (rejection?.event.type === 'order-rejected') return reject(state, rejection.event.reason);
  return { state: placed.state, events: [...cancelled.events, ...placed.events], stopped: null };
}

/** Moves one of the open position's targets; it stays beyond the entry and on the far side of the price. */
export function moveTarget(state: SimState, ctx: SimContext, orderId: OrderId, price: Price): CommandResult {
  const order = state.orders.find((item) => item.id === orderId);
  const position = state.position;
  if (order?.status !== 'working' || order.role !== 'take-profit' || !position)
    return reject(state, 'That target is no longer working.');
  const instrument = ctx.market.instrument;
  const rounded = roundToTick(price, instrument);
  const { bid, ask } = currentQuote(state, ctx.market);
  const p = (value: number) => value.toFixed(instrument.pricePrecision);
  const long = position.direction === 'long';
  if ((rounded - position.averageEntry) * sign(position.direction) <= 0)
    return reject(state, `A target stays ${long ? 'above' : 'below'} the entry at ${p(position.averageEntry)}.`);
  if (long ? rounded <= bid : rounded >= ask)
    return reject(state, `That target would fill at once: it stays ${long ? 'above the bid' : 'below the ask'}.`);
  if (rounded === order.price) return { state, events: [], stopped: null };
  const em = new Emitter(state);
  em.emit({ type: 'order-modified', orderId, price: rounded, limitPrice: null }, state.now);
  return em.result();
}

/**
 * Moves the open position's stop. It must stay on the far side of the price (or it would fill at once), and under a
 * maximum risk per trade it may not be widened past that risk.
 */
export function moveStop(
  state: SimState,
  ctx: SimContext,
  price: Price,
  reason: 'user' | 'break-even' = 'user',
): CommandResult {
  const position = state.position;
  if (!position) return reject(state, 'There is no open position.');
  const instrument = ctx.market.instrument;
  const rounded = roundToTick(price, instrument);
  const { bid, ask } = currentQuote(state, ctx.market);
  const long = position.direction === 'long';
  const p = (value: number) => value.toFixed(instrument.pricePrecision);
  if (long ? rounded >= bid : rounded <= ask)
    return reject(
      state,
      `The stop would fill at once: a ${long ? 'long' : 'short'}’s stop stays ${long ? 'below the bid' : 'above the ask'} (${p(long ? bid : ask)}).`,
    );
  const maxRisk = state.config.rules?.maxRiskPerTrade ?? null;
  if (maxRisk !== null) {
    const risk = moneyFor(
      Math.max(0, (position.averageEntry - rounded) * sign(position.direction)),
      position.quantity,
      instrument,
    );
    const percent = (risk * 100) / state.account.balance;
    if (percent > maxRisk + 1e-9)
      return reject(
        state,
        `A stop there risks ${percent.toFixed(2)}% of the balance; the rules allow ${maxRisk}% a trade.`,
      );
  }
  if (rounded === position.stopLoss) return { state, events: [], stopped: null };
  const em = new Emitter(state);
  em.emit({ type: 'stop-moved', to: rounded, reason }, state.now);
  return em.result();
}

/** Moves the stop to the entry price. */
export function breakEven(state: SimState, ctx: SimContext): CommandResult {
  if (!state.position) return reject(state, 'There is no open position.');
  return moveStop(state, ctx, state.position.averageEntry, 'break-even');
}

/** Closes the open position at the market. */
export function closePosition(state: SimState, ctx: SimContext): CommandResult {
  if (!state.position) return reject(state, 'There is no open position.');
  const em = new Emitter(state);
  const { bid, costs } = currentQuote(state, ctx.market);
  marketExit(em, ctx, bid, state.now, costs, 'manual', 'user', state.revealed - 1);
  return em.result();
}

export function addNote(state: SimState, text: string): CommandResult {
  const trimmed = text.trim();
  if (!trimmed) return { state, events: [], stopped: null };
  const em = new Emitter(state);
  em.emit({ type: 'note-added', text: trimmed.slice(0, 2000) }, state.now);
  return em.result();
}

/** Ends the session now: the position closes at the market and working orders are cancelled. */
export function endSession(state: SimState, ctx: SimContext | null, reason: SimEndReason = 'user'): CommandResult {
  const em = new Emitter(state);
  if (state.status === 'ended') return em.result('session-end');
  if (ctx && state.marketOpen) closeMarketNow(em, ctx, state.now, 'session-end');
  if (em.state.challenge === 'active')
    em.emit(
      { type: 'challenge-changed', status: 'abandoned', reason: 'The challenge was ended before its last day.' },
      em.state.now,
    );
  em.emit({ type: 'session-ended', reason }, em.state.now);
  return em.result('session-end');
}

/**
 * Plays base bars until `targetRevealed` bars of the market are out, or the market or session ends: the day roll,
 * fills, the rules, the high-water mark and drawdown, a passed challenge and the market's end.
 */
export function advance(state: SimState, ctx: SimContext, targetRevealed: number): CommandResult {
  const em = new Emitter(state);
  if (state.status !== 'running' || !state.marketOpen) return em.result('session-end');
  const { market } = ctx;
  const instrument = market.instrument;
  const rules = state.config.rules;
  const last = Math.min(targetRevealed, market.endIndex + 1);
  let highWaterMark = state.account.highWaterMark;
  let maxDrawdown = state.account.maxDrawdown;
  const reveal = (revealed: number) => {
    const account = em.state.account;
    if (
      revealed === em.state.revealed &&
      highWaterMark === account.highWaterMark &&
      maxDrawdown === account.maxDrawdown
    )
      return;
    const at = closeTime(market, revealed - 1);
    em.emit({ type: 'clock-advanced', to: at, revealed, highWaterMark, maxDrawdown }, at);
  };

  for (let index = state.revealed; index < last; index++) {
    const time = market.base.t[index]!;
    if (
      rules &&
      !rules.weekendHolding &&
      em.state.position &&
      index > 0 &&
      time - market.base.t[index - 1]! > WEEKEND_GAP_MS
    )
      closeForWeekend(em, ctx, index - 1);
    const day = dayKey(em.state, market, time);
    if (day !== em.state.account.day) {
      expireDayOrders(em, time);
      em.emit({ type: 'day-started', day, equity: equityAtBar(em.state, market, index - 1) }, time);
    }

    const costs = costsAt(market, index);
    const { entryRange } = walkBar(em, ctx, index, costs);

    // Equity at the bar's worst point for the position (after its entry, if it opened in this bar) and at its close.
    const position = em.state.position;
    const balance = em.state.account.balance;
    const close = market.base.c[index]!;
    let worstEquity = balance;
    let closeEquity = balance;
    if (position) {
      const long = position.direction === 'long';
      const worstBid = entryRange
        ? long
          ? entryRange.low
          : entryRange.high
        : long
          ? market.base.l[index]!
          : market.base.h[index]!;
      worstEquity = balance + positionPnl(position, worstBid, costs.spread, instrument);
      closeEquity = balance + positionPnl(position, close, costs.spread, instrument);
    }

    if (rules) {
      const floors = [
        { id: 'daily-loss' as const, floor: dailyLossFloor(em.state, rules), label: 'daily loss limit' },
        {
          id: 'max-drawdown' as const,
          floor: drawdownFloor(em.state, rules, highWaterMark),
          label: 'maximum drawdown',
        },
      ];
      const hit = floors.find((item) => item.floor !== null && worstEquity <= item.floor + 1e-9);
      if (hit && hit.floor !== null) {
        maxDrawdown = Math.max(maxDrawdown, highWaterMark - hit.floor);
        reveal(index + 1);
        failOnRule(em, ctx, index, hit.id, hit.floor, hit.label, costs);
        return em.result('session-end');
      }
    }
    highWaterMark = Math.max(highWaterMark, closeEquity);
    maxDrawdown = Math.max(maxDrawdown, highWaterMark - worstEquity, highWaterMark - closeEquity);

    if (
      em.state.challenge === 'active' &&
      rules?.profitTarget &&
      !em.state.position &&
      passCheck(em.state, rules).passed
    ) {
      reveal(index + 1);
      const at = closeTime(market, index);
      em.emit(
        { type: 'challenge-changed', status: 'passed', reason: 'The profit target was reached within the rules.' },
        at,
      );
      closeMarketNow(em, ctx, at, 'session-end');
      em.emit({ type: 'session-ended', reason: 'target-reached' }, at);
      return em.result('session-end');
    }

    if (index === market.endIndex) {
      reveal(index + 1);
      const at = closeTime(market, index);
      closeMarketNow(em, ctx, at, 'market-end');
      if (market.index < em.state.config.markets.length - 1) return em.result('market-end');
      finishSession(em, at);
      return em.result('session-end');
    }
  }
  reveal(Math.max(state.revealed, last));
  return em.result();
}

/** At the end of the last market a challenge that has not passed has failed. */
function finishSession(em: Emitter, at: UtcMs) {
  const rules = em.state.config.rules;
  if (em.state.challenge === 'active') {
    const check = rules ? passCheck(em.state, rules) : { passed: false, missing: [] };
    const days = em.state.config.markets.length;
    em.emit(
      check.passed
        ? { type: 'challenge-changed', status: 'passed', reason: 'The profit target was reached within the rules.' }
        : {
            type: 'challenge-changed',
            status: 'failed',
            reason: check.missing.length
              ? `The profit target was reached, but not ${check.missing.join(' or ')}.`
              : `The profit target was not reached in ${days} trading days.`,
          },
      at,
    );
  }
  em.emit({ type: 'session-ended', reason: 'data-end' }, at);
}

function cancelAll(em: Emitter, at: UtcMs, reason: CancelReason) {
  for (const order of em.state.orders)
    if (order.status === 'working' || order.status === 'pending')
      em.emit({ type: 'order-cancelled', orderId: order.id, reason }, at);
}

/** Closes the current market: the position at the last price, working orders cancelled. */
function closeMarketNow(em: Emitter, ctx: SimContext, at: UtcMs, reason: 'market-end' | 'session-end') {
  const { market } = ctx;
  if (em.state.position) {
    const index = Math.max(0, Math.min(em.state.revealed, market.endIndex + 1) - 1);
    marketExit(em, ctx, market.base.c[index]!, at, costsAt(market, index), 'session-end', reason, index);
  }
  cancelAll(em, at, reason);
  em.emit({ type: 'market-closed', index: market.index }, at);
}

/** Day orders that have not filled expire when their trading day ends. */
function expireDayOrders(em: Emitter, at: UtcMs) {
  const entry = workingEntry(em.state);
  if (entry?.tif !== 'day') return;
  em.emit({ type: 'order-cancelled', orderId: entry.id, reason: 'expired' }, at);
  for (const child of em.state.orders.filter((item) => item.parentId === entry.id && item.status === 'pending'))
    em.emit({ type: 'order-cancelled', orderId: child.id, reason: 'parent-cancelled' }, at);
}

/** No holding over the weekend: the position closes at the last price before the break. */
function closeForWeekend(em: Emitter, ctx: SimContext, lastIndex: number) {
  const { market } = ctx;
  const at = closeTime(market, lastIndex);
  em.emit(
    {
      type: 'rule-breached',
      breach: {
        ruleId: 'weekend-holding',
        at,
        severity: 'warning',
        message: 'Positions may not be held over the weekend: it was closed at the last price before the break.',
        values: {},
      },
    },
    at,
  );
  marketExit(
    em,
    ctx,
    market.base.c[lastIndex]!,
    at,
    costsAt(market, lastIndex),
    'rule-breach',
    'rule-breach',
    lastIndex,
  );
}

/** A rule's floor was reached: the position is closed where equity met the floor, and the session fails. */
function failOnRule(
  em: Emitter,
  ctx: SimContext,
  index: number,
  ruleId: 'daily-loss' | 'max-drawdown',
  floor: number,
  label: string,
  costs: BarCosts,
) {
  const { market } = ctx;
  const at = market.base.t[index]!;
  const balance = em.state.account.balance;
  em.emit(
    {
      type: 'rule-breached',
      breach: {
        ruleId,
        at,
        severity: 'violation',
        message: `Equity reached the ${label} of ${floor.toFixed(2)}${em.state.position ? ': the position was closed there' : ''}.`,
        values: { floor, balance },
      },
    },
    at,
  );
  const position = em.state.position;
  if (position) {
    const instrument = market.instrument;
    const long = position.direction === 'long';
    // The price at which equity meets the floor, held inside the bar.
    const exit =
      position.averageEntry +
      (sign(position.direction) * (floor - balance) * instrument.tickSize) / (position.quantity * instrument.tickValue);
    const bid = long ? exit : exit - costs.spread;
    const open = market.base.o[index]!;
    const held = long
      ? Math.min(open, Math.max(market.base.l[index]!, bid))
      : Math.max(open, Math.min(market.base.h[index]!, bid));
    marketExit(em, ctx, held, at, costs, 'rule-breach', 'rule-breach', index);
  }
  cancelAll(em, at, 'rule-breach');
  if (em.state.challenge === 'active')
    em.emit({ type: 'challenge-changed', status: 'failed', reason: `The ${label} was breached.` }, at);
  em.emit({ type: 'market-closed', index: market.index }, at);
  em.emit({ type: 'session-ended', reason: 'rule-failure' }, at);
}

/** Exits the whole position with a market order at a bid price (a short buys back at the ask). */
function marketExit(
  em: Emitter,
  ctx: SimContext,
  bid: number,
  at: UtcMs,
  costs: BarCosts,
  exitReason: ExitReason,
  cancelReason: CancelReason,
  bar: number,
) {
  const position = em.state.position;
  if (!position) return;
  const side = exitSide(position.direction);
  const order: Order = {
    id: ctx.newId(),
    market: ctx.market.index,
    side,
    type: 'market',
    role: 'close',
    quantity: position.quantity,
    price: null,
    limitPrice: null,
    triggered: false,
    status: 'working',
    tif: 'gtc',
    createdAt: at,
    updatedAt: at,
    filledQuantity: 0,
    averageFillPrice: null,
    parentId: position.entryOrderId,
    target: null,
  };
  em.emit({ type: 'order-placed', order, intent: null }, at);
  const buy = side === 'buy';
  const reference = buy ? bid + costs.spread : bid;
  executeFill(em, ctx, order.id, buy ? reference + costs.slippage : reference - costs.slippage, at, {
    reference,
    costs,
    bar,
    exitReason,
    cancelReason,
  });
}

interface FillOptions {
  /** The price the order meant to fill at (the stop, the limit, or the quote): slippage is measured from it. */
  reference: number;
  costs: BarCosts;
  /** The base bar the fill belongs to (the trade's excursion runs to it). */
  bar: number;
  /** For a market exit: why the trade closed, and why its stop and targets were cancelled. */
  exitReason?: ExitReason;
  cancelReason?: CancelReason;
}

/** Records a fill and what follows from it: the bracket's OCO, and the closed trade once the position is flat. */
function executeFill(
  em: Emitter,
  ctx: SimContext,
  orderId: OrderId,
  rawPrice: number,
  at: UtcMs,
  options: FillOptions,
) {
  const order = em.state.orders.find((item) => item.id === orderId);
  if (!order) return;
  const { market } = ctx;
  const instrument = market.instrument;
  const price = roundToTick(rawPrice, instrument);
  const buy = order.side === 'buy';
  const slipped = buy ? price - options.reference : options.reference - price;
  const fill: Fill = {
    id: ctx.newId(),
    orderId,
    role: order.role,
    time: at,
    price,
    quantity: order.quantity,
    side: order.side,
    slippageTicks: Math.max(0, Math.round(slipped / instrument.tickSize)),
    spreadTicks: buy ? options.costs.spreadTicks : 0,
    commission: market.fillModel.commission.perUnit * order.quantity,
  };
  const before = em.state.position;
  const positionId = order.role === 'entry' || !before ? ctx.newId() : before.id;
  em.emit({ type: 'order-filled', fill, positionId }, at);

  const rules = em.state.config.rules;
  if (rules?.newsRestriction && order.role !== 'close') {
    const { minutesBefore, minutesAfter, impacts } = rules.newsRestriction;
    const near = newsNear(market, at, minutesBefore, minutesAfter, impacts);
    if (near.length > 0)
      em.emit(
        {
          type: 'rule-breached',
          breach: {
            ruleId: 'news-restriction',
            at,
            severity: 'warning',
            message: `An order filled within ${Math.max(minutesBefore, minutesAfter)} minutes of a high-impact release (${near[0]!.title}).`,
            values: {},
          },
        },
        at,
      );
  }

  const position = em.state.position;
  if (order.role === 'entry' || !position) return;
  const { stop, targets } = positionOrders(em.state);
  if (order.role === 'stop-loss') {
    for (const target of targets) em.emit({ type: 'order-cancelled', orderId: target.id, reason: 'oco' }, at);
    closeTrade(em, ctx, at, options.bar, stopExitReason(position, instrument.tickSize));
  } else if (order.role === 'take-profit') {
    if (position.quantity > 1e-9) return;
    if (stop) em.emit({ type: 'order-cancelled', orderId: stop.id, reason: 'oco' }, at);
    for (const target of targets) em.emit({ type: 'order-cancelled', orderId: target.id, reason: 'oco' }, at);
    closeTrade(em, ctx, at, options.bar, 'take-profit');
  } else {
    const reason = options.cancelReason ?? 'user';
    if (stop) em.emit({ type: 'order-cancelled', orderId: stop.id, reason }, at);
    for (const target of targets) em.emit({ type: 'order-cancelled', orderId: target.id, reason }, at);
    closeTrade(em, ctx, at, options.bar, options.exitReason ?? 'manual');
  }
}

/** A stop that was never moved is a stop-loss; moved to the entry it is break-even; moved into profit, a trailing stop. */
function stopExitReason(position: Position, tickSize: number): ExitReason {
  if (position.stopMoves.length === 0) return 'stop-loss';
  const inProfit = (position.stopLoss - position.averageEntry) * sign(position.direction);
  if (Math.abs(inProfit) <= tickSize * 2) return 'break-even';
  return inProfit > 0 ? 'trailing-stop' : 'stop-loss';
}

/** The flat position becomes a closed trade, with its excursions read from the bars it was open for. */
function closeTrade(em: Emitter, ctx: SimContext, at: UtcMs, bar: number, exitReason: ExitReason) {
  const position = em.state.position;
  if (!position) return;
  const instrument = ctx.market.instrument;
  const exitQuantity = position.exits.reduce((sum, fill) => sum + fill.quantity, 0);
  const averageExit =
    exitQuantity > 0
      ? position.exits.reduce((sum, fill) => sum + fill.price * fill.quantity, 0) / exitQuantity
      : position.averageEntry;
  const netPnl = position.realizedPnl - position.fees;
  const riskDistance = Math.abs(position.averageEntry - position.initialStop);
  const range = excursion(ctx.market, position.openedAt, bar, position.direction);
  const s = sign(position.direction);
  const inR = (distance: number) => (riskDistance > 0 ? Math.max(0, distance) / riskDistance : 0);
  const targets = em.state.orders
    .filter((order) => order.parentId === position.entryOrderId && order.role === 'take-profit' && order.price !== null)
    .sort((a, b) => (a.target ?? 0) - (b.target ?? 0))
    .map((order) => order.price!);
  const trade: ClosedTrade = {
    id: ctx.newId(),
    positionId: position.id,
    market: position.market,
    instrument: instrument.symbol,
    direction: position.direction,
    entries: position.entries,
    exits: position.exits,
    openedAt: position.openedAt,
    closedAt: at,
    quantity: position.initialQuantity,
    averageEntry: position.averageEntry,
    averageExit: roundToTick(averageExit, instrument),
    initialStop: position.initialStop,
    finalStop: position.stopLoss,
    targets,
    grossPnl: position.realizedPnl,
    fees: position.fees,
    netPnl,
    initialRiskAmount: position.initialRiskAmount,
    riskPercent: position.riskPercent,
    rMultiple: position.initialRiskAmount > 0 ? netPnl / position.initialRiskAmount : 0,
    maeR: range ? inR((position.averageEntry - range.adverse) * s) : 0,
    mfeR: range ? inR((range.favourable - position.averageEntry) * s) : 0,
    exitReason,
    stopMoves: position.stopMoves,
    note: position.note,
  };
  em.emit({ type: 'position-closed', trade }, at);
}

// ---- The fill engine ------------------------------------------------------------------------------

interface Trigger {
  order: Order;
  /** Bid level where the order trades. */
  level: number;
  /** Which way the bid must cross the level. */
  dir: 'up' | 'down';
  kind: 'stop' | 'limit';
}

function triggerOf(order: Order, spread: number, through: number): Trigger | null {
  if (order.status !== 'working' || order.type === 'market') return null;
  const buy = order.side === 'buy';
  if (order.type === 'limit' || (order.type === 'stop-limit' && order.triggered)) {
    const limit = order.type === 'limit' ? order.price : order.limitPrice;
    if (limit === null) return null;
    return buy
      ? { order, level: limit - spread - through, dir: 'down', kind: 'limit' }
      : { order, level: limit + through, dir: 'up', kind: 'limit' };
  }
  if (order.price === null) return null;
  return buy
    ? { order, level: order.price - spread, dir: 'up', kind: 'stop' }
    : { order, level: order.price, dir: 'down', kind: 'stop' };
}

/** The first order the bid crosses moving from `a` to `b` (excluding `a`, including `b`). */
function nextHit(state: SimState, a: number, b: number, spread: number, through: number): Trigger | null {
  if (a === b) return null;
  const up = b > a;
  let best: Trigger | null = null;
  for (const order of state.orders) {
    const trigger = triggerOf(order, spread, through);
    if (trigger?.dir !== (up ? 'up' : 'down')) continue;
    const crossed = up ? trigger.level > a && trigger.level <= b : trigger.level < a && trigger.level >= b;
    if (crossed && (!best || (up ? trigger.level < best.level : trigger.level > best.level))) best = trigger;
  }
  return best;
}

/** Orders already through the bid: a gap past a stop, or a bracket that opened beyond its own levels. */
function marketable(state: SimState, bid: number, spread: number, through: number): Trigger | null {
  for (const order of state.orders) {
    const trigger = triggerOf(order, spread, through);
    if (trigger && (trigger.dir === 'up' ? bid >= trigger.level : bid <= trigger.level)) return trigger;
  }
  return null;
}

/**
 * Fills a triggered order with the bid at `bid`. `exact`: the path reached the order's own level, so a limit fills
 * at its price; otherwise (a gap) a stop fills at the market plus slippage and a limit at its price or better.
 */
function fillTrigger(
  em: Emitter,
  ctx: SimContext,
  trigger: Trigger,
  bid: number,
  exact: boolean,
  at: UtcMs,
  bar: number,
  costs: BarCosts,
) {
  const { order } = trigger;
  const buy = order.side === 'buy';
  const ask = bid + costs.spread;
  if (order.type === 'stop-limit' && !order.triggered) {
    em.emit({ type: 'order-triggered', orderId: order.id }, at);
    const limit = order.limitPrice!;
    if (buy ? ask <= limit : bid >= limit)
      executeFill(
        em,
        ctx,
        order.id,
        buy ? Math.min(ask + costs.slippage, limit) : Math.max(bid - costs.slippage, limit),
        at,
        { reference: order.price!, costs, bar },
      );
    return;
  }
  if (trigger.kind === 'stop') {
    executeFill(em, ctx, order.id, buy ? ask + costs.slippage : bid - costs.slippage, at, {
      reference: order.price!,
      costs,
      bar,
    });
    return;
  }
  const limit = (order.type === 'limit' ? order.price : order.limitPrice)!;
  const price = exact ? limit : buy ? Math.min(limit, ask) : Math.max(limit, bid);
  executeFill(em, ctx, order.id, price, at, { reference: limit, costs, bar });
}

/**
 * The fill engine for one base bar. The path starts with the gap from the previous close (what it crosses fills at
 * the open), then runs open → low → high → close for an up bar and open → high → low → close for a down bar; the
 * conservative model visits the extreme against the position (or the working entry) first.
 */
function walkBar(
  em: Emitter,
  ctx: SimContext,
  index: number,
  costs: BarCosts,
): { entryRange: { low: number; high: number } | null } {
  const { market } = ctx;
  const { base, fillModel } = market;
  const open = base.o[index]!;
  const high = base.h[index]!;
  const low = base.l[index]!;
  const close = base.c[index]!;
  const previous = index > 0 ? base.c[index - 1]! : open;
  const through = fillModel.limitFill === 'through' ? market.instrument.tickSize : 0;
  const entry = workingEntry(em.state);
  const exposure = em.state.position?.direction ?? (entry ? directionOf(entry.side) : null);
  const lowFirst = fillModel.intrabarPath === 'conservative' && exposure ? exposure === 'long' : close >= open;
  const path = lowFirst ? [open, low, high, close] : [open, high, low, close];
  const at = base.t[index]!;
  let entryRange: { low: number; high: number } | null = null;
  const hadPosition = em.state.position !== null;
  const noteEntry = (bid: number) => {
    if (!hadPosition && !entryRange && em.state.position) entryRange = { low: bid, high: bid };
  };
  const widen = (bid: number) => {
    if (entryRange) entryRange = { low: Math.min(entryRange.low, bid), high: Math.max(entryRange.high, bid) };
  };
  const sweep = (bid: number) => {
    for (let guard = 0; guard < 16; guard++) {
      const trigger = marketable(em.state, bid, costs.spread, through);
      if (!trigger) return;
      fillTrigger(em, ctx, trigger, bid, false, at, index, costs);
      noteEntry(bid);
    }
  };

  if (previous !== open) {
    const hit = nextHit(em.state, previous, open, costs.spread, through);
    if (hit) {
      fillTrigger(em, ctx, hit, open, false, at, index, costs);
      noteEntry(open);
      sweep(open);
    }
  }
  for (let leg = 0; leg < path.length - 1; leg++) {
    let from = path[leg]!;
    const to = path[leg + 1]!;
    for (let guard = 0; guard < 16; guard++) {
      const hit = nextHit(em.state, from, to, costs.spread, through);
      if (!hit) break;
      fillTrigger(em, ctx, hit, hit.level, true, at, index, costs);
      noteEntry(hit.level);
      sweep(hit.level);
      from = hit.level;
    }
    widen(to);
  }
  return { entryRange };
}

/** Consecutive clock moves fold to the last of them (each carries absolute values), so logs can drop the rest. */
export function coalesceClock(events: readonly StampedEvent[]): StampedEvent[] {
  const out: StampedEvent[] = [];
  for (const item of events) {
    const last = out[out.length - 1];
    if (last?.event.type === 'clock-advanced' && item.event.type === 'clock-advanced') out[out.length - 1] = item;
    else out.push(item);
  }
  return out;
}

/** The expected entry price of an intent at the current quote (for the ticket's preview). */
export function previewEntry(state: SimState, market: Market, intent: OrderIntent): number | null {
  return plannedEntry(intent, currentQuote(state, market));
}
