/**
 * The fold: a session's state from its events. Every change to orders, the position and the account happens here,
 * from facts the events carry, so the live state and a resumed one are the same.
 */

import type { InstrumentSpec } from '../core';
import { getInstrument } from '../scenario/instruments';
import type { SimEvent, SimEventEnvelope, SimSessionConfig, SimState } from './events';
import { directionOf, moneyFor, pnl } from './instrument';
import type { Order, Position } from './types';

export function initialState(config: SimSessionConfig): SimState {
  const balance = config.account.startingBalance;
  return {
    config,
    status: 'running',
    endReason: null,
    marketIndex: -1,
    instrument: null,
    marketOpen: false,
    revealed: 0,
    now: 0,
    account: {
      balance,
      day: '',
      dayStartBalance: balance,
      dayStartEquity: balance,
      highWaterMark: balance,
      maxDrawdown: 0,
      tradingDays: [],
      tradesToday: 0,
      fees: 0,
    },
    orders: [],
    position: null,
    trades: [],
    breaches: [],
    challenge: config.rules && config.mode === 'challenge' ? 'active' : null,
    challengeReason: null,
    notes: [],
    lastRejection: null,
    pendingNote: null,
    seq: 0,
  };
}

/** The current market's instrument (the first market's, for a dataset session not yet opened). */
export function stateInstrument(state: SimState): InstrumentSpec {
  const first = state.config.markets[0];
  const symbol = state.instrument ?? (first?.type === 'dataset' ? first.instrument : 'EURUSD');
  return getInstrument(symbol);
}

const updateOrder = (orders: Order[], id: string, patch: (order: Order) => Order) =>
  orders.map((order) => (order.id === id ? patch(order) : order));

/** Applies one event that happened at market time `at`. */
export function applyEvent(state: SimState, event: SimEvent, at: number): SimState {
  const next: SimState = { ...state };
  switch (event.type) {
    case 'session-started':
      return initialState(event.config);
    case 'market-opened':
      return {
        ...next,
        marketIndex: event.index,
        instrument: event.instrument,
        marketOpen: true,
        revealed: event.revealed,
        now: event.at,
        orders: [],
        pendingNote: null,
      };
    case 'day-started':
      return {
        ...next,
        account: {
          ...next.account,
          day: event.day,
          dayStartBalance: next.account.balance,
          dayStartEquity: event.equity,
          tradesToday: 0,
        },
      };
    case 'clock-advanced':
      return {
        ...next,
        revealed: event.revealed,
        now: event.to,
        account: { ...next.account, highWaterMark: event.highWaterMark, maxDrawdown: event.maxDrawdown },
      };
    case 'order-placed':
      return {
        ...next,
        orders: [...next.orders, event.order],
        lastRejection: null,
        pendingNote: event.order.role === 'entry' ? (event.intent?.note ?? null) : next.pendingNote,
      };
    case 'order-modified':
      return {
        ...next,
        orders: updateOrder(next.orders, event.orderId, (order) => ({
          ...order,
          price: event.price ?? order.price,
          limitPrice: event.limitPrice ?? order.limitPrice,
          updatedAt: at,
        })),
      };
    case 'order-cancelled':
      return {
        ...next,
        orders: updateOrder(next.orders, event.orderId, (order) => ({ ...order, status: 'cancelled', updatedAt: at })),
      };
    case 'order-rejected':
      return { ...next, lastRejection: { at, reason: event.reason } };
    case 'order-triggered':
      return {
        ...next,
        orders: updateOrder(next.orders, event.orderId, (order) => ({ ...order, triggered: true, updatedAt: at })),
      };
    case 'order-filled':
      return applyFill(next, event);
    case 'stop-moved': {
      const position = next.position;
      if (!position) return next;
      const stopOrder = next.orders.find(
        (order) => order.role === 'stop-loss' && order.parentId === position.entryOrderId && order.status === 'working',
      );
      return {
        ...next,
        orders: stopOrder
          ? updateOrder(next.orders, stopOrder.id, (order) => ({ ...order, price: event.to, updatedAt: at }))
          : next.orders,
        position: {
          ...position,
          stopLoss: event.to,
          stopMoves: [...position.stopMoves, { at, from: position.stopLoss, to: event.to, reason: event.reason }],
        },
      };
    }
    case 'position-closed':
      return { ...next, position: null, trades: [...next.trades, event.trade] };
    case 'rule-breached':
      return { ...next, breaches: [...next.breaches, event.breach] };
    case 'challenge-changed':
      return { ...next, challenge: event.status, challengeReason: event.reason };
    case 'note-added':
      return { ...next, notes: [...next.notes, { at, text: event.text }] };
    case 'market-closed':
      return { ...next, marketOpen: false };
    case 'session-ended':
      return { ...next, status: 'ended', endReason: event.reason, marketOpen: false };
  }
}

function applyFill(state: SimState, event: Extract<SimEvent, { type: 'order-filled' }>): SimState {
  const { fill } = event;
  const order = state.orders.find((item) => item.id === fill.orderId);
  if (!order) return state;
  const instrument = stateInstrument(state);
  let orders = updateOrder(state.orders, order.id, (item) => ({
    ...item,
    status: 'filled',
    filledQuantity: fill.quantity,
    averageFillPrice: fill.price,
    updatedAt: fill.time,
  }));
  const account = {
    ...state.account,
    balance: state.account.balance - fill.commission,
    fees: state.account.fees + fill.commission,
  };

  if (order.role === 'entry') {
    const direction = directionOf(order.side);
    const stopOrder = orders.find((item) => item.parentId === order.id && item.role === 'stop-loss');
    const stopPrice = stopOrder?.price ?? fill.price;
    // The bracket's stop and targets go live with the entry.
    orders = orders.map((item) =>
      item.parentId === order.id && item.status === 'pending'
        ? { ...item, status: 'working', updatedAt: fill.time }
        : item,
    );
    const initialRiskAmount = moneyFor(Math.abs(fill.price - stopPrice), fill.quantity, instrument);
    const position: Position = {
      id: event.positionId,
      market: order.market,
      direction,
      quantity: fill.quantity,
      initialQuantity: fill.quantity,
      averageEntry: fill.price,
      openedAt: fill.time,
      stopLoss: stopPrice,
      initialStop: stopPrice,
      realizedPnl: 0,
      fees: fill.commission,
      initialRiskAmount,
      riskPercent: state.account.balance > 0 ? (initialRiskAmount * 100) / state.account.balance : null,
      entryOrderId: order.id,
      entries: [fill],
      exits: [],
      stopMoves: [],
      note: state.pendingNote,
    };
    const day = account.day;
    return {
      ...state,
      orders,
      position,
      pendingNote: null,
      account: {
        ...account,
        tradesToday: account.tradesToday + 1,
        tradingDays: account.tradingDays.includes(day) ? account.tradingDays : [...account.tradingDays, day],
      },
    };
  }

  const position = state.position;
  if (!position) return { ...state, orders, account };
  const gross = pnl(position.direction, position.averageEntry, fill.price, fill.quantity, instrument);
  const quantity = Number((position.quantity - fill.quantity).toFixed(6));
  if (order.role === 'take-profit' && quantity > 0) {
    // The stop protects what is left.
    orders = orders.map((item) =>
      item.parentId === position.entryOrderId && item.role === 'stop-loss' && item.status === 'working'
        ? { ...item, quantity }
        : item,
    );
  }
  return {
    ...state,
    orders,
    account: { ...account, balance: account.balance + gross },
    position: {
      ...position,
      quantity,
      realizedPnl: position.realizedPnl + gross,
      fees: position.fees + fill.commission,
      exits: [...position.exits, fill],
    },
  };
}

/** Folds a log, optionally from a snapshot; the state's `seq` is the last envelope's. */
export function foldEvents(envelopes: readonly SimEventEnvelope[], from: SimState | null = null): SimState | null {
  let state = from;
  for (const envelope of envelopes) {
    if (envelope.event.type === 'session-started') state = initialState(envelope.event.config);
    else if (state) state = applyEvent(state, envelope.event, envelope.cursorTime);
    if (state) state = { ...state, seq: envelope.seq };
  }
  return state;
}

/** Open P&L of a position at a bid price: a long closes at the bid, a short at the ask. */
export function positionPnl(position: Position, bid: number, spread: number, instrument: InstrumentSpec): number {
  const exit = position.direction === 'long' ? bid : bid + spread;
  return pnl(position.direction, position.averageEntry, exit, position.quantity, instrument);
}

/** Open P&L of the session's position at a bid price. */
export function openPnl(state: SimState, bid: number, spread: number): number {
  if (!state.position) return 0;
  return positionPnl(state.position, bid, spread, stateInstrument(state));
}

export function equityAt(state: SimState, bid: number, spread: number): number {
  return state.account.balance + openPnl(state, bid, spread);
}

/** Working and pending orders of the current market. */
export function workingOrders(state: SimState): Order[] {
  return state.orders.filter((order) => order.status === 'working' || order.status === 'pending');
}

/** The working entry, if any. */
export function workingEntry(state: SimState): Order | null {
  return state.orders.find((order) => order.role === 'entry' && order.status === 'working') ?? null;
}

/** The position's working stop and targets. */
export function positionOrders(state: SimState): { stop: Order | null; targets: Order[] } {
  const position = state.position;
  if (!position) return { stop: null, targets: [] };
  const children = state.orders.filter(
    (order) => order.parentId === position.entryOrderId && order.status === 'working',
  );
  return {
    stop: children.find((order) => order.role === 'stop-loss') ?? null,
    targets: children.filter((order) => order.role === 'take-profit').sort((a, b) => (a.target ?? 0) - (b.target ?? 0)),
  };
}
