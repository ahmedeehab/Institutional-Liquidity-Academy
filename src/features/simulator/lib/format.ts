/**
 * Text for the simulator: the market clock and quantities. Money, R multiples and percents are the shared
 * formatters' (`lib/format`, the house style the engines' texts use too); these names only fix the simulator's
 * defaults (two decimals for money, whole units for balances).
 */

import type { Market } from '@/engines/execution/market';
import { formatCurrency } from '@/lib/format';

export { formatPercent, formatR } from '@/lib/format';

/** "$1,234.50"; signed, "+$12.00" and "−$12.00". */
export function formatMoney(value: number, currency = 'USD', signed = false): string {
  return formatCurrency(value, currency, { showSign: signed });
}

/** Whole currency units, for balances. */
export function formatBalance(value: number, currency = 'USD'): string {
  return formatCurrency(value, currency, { decimals: 0 });
}

export function formatQuantity(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** "09:41" in New York (the market's clock). */
export function clockTime(market: Pick<Market, 'clock'>, time: number): string {
  const minute = market.clock.minuteOfDay(time);
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Tue 09:41 New York"; imported data adds its date. */
export function clockLabel(market: Pick<Market, 'clock'>, time: number): string {
  const day = WEEKDAYS[market.clock.weekday(time)] ?? '';
  const date = market.clock.kind === 'exchange' ? ` ${market.clock.dayOf(time)}` : '';
  return `${day}${date} ${clockTime(market, time)} New York`;
}
