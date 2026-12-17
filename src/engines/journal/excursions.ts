/**
 * Maximum adverse and favourable excursion in R, read from bars that cover the trade (an imported dataset of the same
 * instrument). Bars are coarse: the bar the trade opened in counts whole, so a move before the fill inside that bar
 * counts too, and the figures can only be as fine as the bars.
 */

import type { BarColumns, Direction, UtcMs } from '../core';

export interface ExcursionInput {
  direction: Direction;
  entry: number;
  stop: number;
  openedAt: UtcMs;
  closedAt: UtcMs;
}

export interface Excursions {
  /** How far price went against the trade, in R (0 or more). */
  maeR: number;
  /** How far it went in the trade's favour, in R (0 or more). */
  mfeR: number;
  /** Bars read. */
  bars: number;
}

/** The first index whose bar opens at or after `time` (binary search over sorted open times). */
function firstAtOrAfter(times: Float64Array, length: number, time: number): number {
  let low = 0;
  let high = length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (times[middle]! < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Excursions over the bars from the one the trade opened in to the one it closed in; null when the bars do not cover
 * the trade or the stop gives no risk to measure in.
 */
export function excursionsFromBars(bars: BarColumns, input: ExcursionInput, barMs: number): Excursions | null {
  const sign = input.direction === 'long' ? 1 : -1;
  const risk = (input.entry - input.stop) * sign;
  if (!(risk > 0) || bars.length === 0 || input.closedAt < input.openedAt) return null;
  const first = Math.max(0, firstAtOrAfter(bars.t, bars.length, input.openedAt - barMs + 1));
  if (first >= bars.length || bars.t[first]! > input.openedAt) return null;
  if (bars.t[bars.length - 1]! + barMs < input.closedAt) return null;
  let adverse = input.entry;
  let favourable = input.entry;
  let count = 0;
  for (let index = first; index < bars.length && bars.t[index]! <= input.closedAt; index++) {
    count++;
    if (sign > 0) {
      adverse = Math.min(adverse, bars.l[index]!);
      favourable = Math.max(favourable, bars.h[index]!);
    } else {
      adverse = Math.max(adverse, bars.h[index]!);
      favourable = Math.min(favourable, bars.l[index]!);
    }
  }
  if (count === 0) return null;
  const inR = (distance: number) => Math.round((Math.max(0, distance) / risk) * 100) / 100;
  return { maeR: inR((input.entry - adverse) * sign), mfeR: inR((favourable - input.entry) * sign), bars: count };
}
