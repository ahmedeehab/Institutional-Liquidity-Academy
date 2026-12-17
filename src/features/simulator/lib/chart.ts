/** What the session's chart draws: order and position levels as price lines, and fills as markers on their bars. */

import type { ChartMark, ChartMarker } from '@/components/charts/lazy-scenario-chart';
import type { SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { currentQuote } from '@/engines/execution/session';
import { positionOrders, workingEntry } from '@/engines/execution/state';
import type { Fill, Order } from '@/engines/execution/types';
import { formatQuantity } from './format';

export const ORDER_TYPE_LABELS: Record<Order['type'], string> = {
  market: 'Market',
  limit: 'Limit',
  stop: 'Stop',
  'stop-limit': 'Stop-limit',
};

export function orderName(order: Pick<Order, 'side' | 'type'>): string {
  return `${order.side === 'buy' ? 'Buy' : 'Sell'} ${ORDER_TYPE_LABELS[order.type].toLowerCase()}`;
}

/** The working order, the position and their stop and targets, and the ask when there is a spread. */
export function sessionMarks(state: SimState, market: Market): ChartMark[] {
  const marks: ChartMark[] = [];
  if (state.revealed > 0) {
    const quote = currentQuote(state, market);
    if (quote.costs.spread > 0) marks.push({ id: 'ask', price: quote.ask, label: 'Ask', tone: 'ask' });
  }
  const entry = workingEntry(state);
  if (entry && entry.price !== null) {
    marks.push({ id: entry.id, price: entry.price, label: orderName(entry), tone: 'entry' });
    if (entry.type === 'stop-limit' && entry.limitPrice !== null)
      marks.push({ id: `${entry.id}-limit`, price: entry.limitPrice, label: 'Limit', tone: 'entry' });
    for (const child of state.orders)
      if (child.parentId === entry.id && child.status === 'pending' && child.price !== null)
        marks.push({
          id: child.id,
          price: child.price,
          label: child.role === 'stop-loss' ? 'Stop' : `TP${child.target ?? ''}`,
          tone: child.role === 'stop-loss' ? 'stop' : 'target',
        });
  }
  const position = state.position;
  if (position) {
    marks.push({
      id: 'position',
      price: position.averageEntry,
      label: `${position.direction === 'long' ? 'Long' : 'Short'} ${formatQuantity(position.quantity)}`,
      tone: 'entry',
    });
    const { stop, targets } = positionOrders(state);
    if (stop && stop.price !== null) marks.push({ id: stop.id, price: stop.price, label: 'Stop', tone: 'stop' });
    for (const target of targets)
      if (target.price !== null)
        marks.push({ id: target.id, price: target.price, label: `TP${target.target ?? ''}`, tone: 'target' });
  }
  return marks;
}

const fillText = (fill: Fill) =>
  fill.role === 'entry'
    ? fill.side === 'buy'
      ? 'Buy'
      : 'Sell'
    : fill.role === 'stop-loss'
      ? 'Stop'
      : fill.role === 'take-profit'
        ? 'Target'
        : 'Exit';

/** Every fill of the current market: closed trades' and the open position's. */
export function fillMarkers(state: SimState): ChartMarker[] {
  const fills: Fill[] = [];
  for (const trade of state.trades)
    if (trade.market === state.marketIndex) fills.push(...trade.entries, ...trade.exits);
  if (state.position) fills.push(...state.position.entries, ...state.position.exits);
  return fills.map((fill) => ({ id: fill.id, time: fill.time, side: fill.side, text: fillText(fill) }));
}
