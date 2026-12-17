/**
 * Instrument arithmetic: ticks, rounding and money. P&L is ticks × tick value × quantity, in the instrument's quote
 * currency, which is the account currency for every instrument the academy generates (USD).
 */

import type { Direction, InstrumentSpec, Price, Side } from '../core';
import type { RiskSizingResult } from './types';

/** Decimals that show a tick exactly. */
function tickDecimals(tickSize: number): number {
  return Math.max(0, Math.ceil(-Math.log10(tickSize) - 1e-9));
}

/** The price rounded to the nearest tick. */
export function roundToTick(price: number, instrument: Pick<InstrumentSpec, 'tickSize'>): Price {
  const ticks = Math.round(price / instrument.tickSize);
  return Number((ticks * instrument.tickSize).toFixed(tickDecimals(instrument.tickSize) + 1));
}

/** Whole ticks between two prices. */
export function ticksBetween(a: number, b: number, instrument: Pick<InstrumentSpec, 'tickSize'>): number {
  return Math.round(Math.abs(a - b) / instrument.tickSize);
}

/** The value of a price move of `distance` for `quantity` lots or contracts. */
export function moneyFor(distance: number, quantity: number, instrument: InstrumentSpec): number {
  return (distance / instrument.tickSize) * instrument.tickValue * quantity;
}

/** Gross P&L of closing `quantity` bought or sold at `entry` at `exit`. */
export function pnl(direction: Direction, entry: number, exit: number, quantity: number, instrument: InstrumentSpec) {
  return moneyFor((exit - entry) * (direction === 'long' ? 1 : -1), quantity, instrument);
}

export const directionOf = (side: Side): Direction => (side === 'buy' ? 'long' : 'short');
export const entrySide = (direction: Direction): Side => (direction === 'long' ? 'buy' : 'sell');
export const exitSide = (direction: Direction): Side => (direction === 'long' ? 'sell' : 'buy');
export const sign = (direction: Direction) => (direction === 'long' ? 1 : -1);

/** The quantity rounded down to the instrument's step (never below zero). */
export function floorQuantity(quantity: number, instrument: InstrumentSpec): number {
  const steps = Math.floor(quantity / instrument.quantityStep + 1e-9);
  return Math.max(0, Number((steps * instrument.quantityStep).toFixed(6)));
}

/**
 * The size whose stop costs `riskPercent` of the balance: rounded down to the quantity step, so the risk never
 * exceeds the plan, with warnings when the minimum size forces more risk or the stop is too tight to size.
 */
export function sizeByRisk(
  balance: number,
  riskPercent: number,
  entry: number,
  stop: number,
  instrument: InstrumentSpec,
): RiskSizingResult {
  const stopTicks = ticksBetween(entry, stop, instrument);
  const warnings: string[] = [];
  if (stopTicks === 0)
    return { quantity: 0, riskAmount: 0, riskPercent: 0, stopTicks, warnings: ['The stop is on the entry.'] };
  const budget = (balance * riskPercent) / 100;
  const perUnit = stopTicks * instrument.tickValue;
  let quantity = floorQuantity(budget / perUnit, instrument);
  if (quantity < instrument.minQuantity) {
    quantity = instrument.minQuantity;
    warnings.push(
      `The smallest size, ${instrument.minQuantity}, risks more than ${riskPercent}% with this stop: ${((perUnit * quantity * 100) / balance).toFixed(2)}%.`,
    );
  }
  const riskAmount = perUnit * quantity;
  return { quantity, riskAmount, riskPercent: (riskAmount * 100) / balance, stopTicks, warnings };
}

/** Splits a position into target quantities: each rounded down to the step, the last takes what is left. */
export function splitQuantity(total: number, fractions: readonly number[], instrument: InstrumentSpec): number[] {
  const parts: number[] = [];
  let left = total;
  fractions.forEach((fraction, index) => {
    const part = index === fractions.length - 1 ? left : floorQuantity(total * fraction, instrument);
    parts.push(Number(part.toFixed(6)));
    left = Number((left - part).toFixed(6));
  });
  return parts;
}
