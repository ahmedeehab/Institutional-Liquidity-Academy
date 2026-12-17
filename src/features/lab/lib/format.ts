/** Text for the lab's rounds: prices, times, class definitions from the rulebook, and the chart's description. */

import { CLASS_LABELS, timeframeLabel } from '@/config/labels';
import { formatPrice, LIQUIDITY_CLASSES, type LiquidityClass, type Rulebook } from '@/engines/core';
import type { LabPool, LabTask } from '@/engines/lab/types';

/** Prices at the instrument's precision, as the lab engine's own summaries write them. */
export { formatPrice } from '@/engines/core';

/** A typed price: digits with one decimal point (or comma); null when it is not a positive number. */
export function parsePrice(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Rounds a price to the instrument's precision. */
export function roundPrice(value: number, precision: number): number {
  return Number(value.toFixed(precision));
}

const NY_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/New_York',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "Tue 13 Jan, 09:45" in New York time. */
export function nyTime(utc: number): string {
  return NY_TIME.format(utc);
}

/** The chart's accessible name: what it shows and up to when. */
export function chartLabel(symbol: string, task: Pick<LabTask, 'timeframe'>, cursor: number, hint?: string): string {
  return `${symbol} ${timeframeLabel(task.timeframe)} chart up to ${nyTime(cursor)} New York time.${hint ? ` ${hint}` : ''}`;
}

/** "Buy-side · internal equal highs · 1.08520", with where it sits from price. */
export function poolText(pool: LabPool, precision: number, lastClose?: number): string {
  const where = lastClose === undefined ? '' : pool.price > lastClose ? ' (above price)' : ' (below price)';
  return `${pool.name.charAt(0).toUpperCase()}${pool.name.slice(1)} at ${formatPrice(pool.price, precision)}${where}`;
}

/** The house definition of each class, with the rulebook's own thresholds. */
export function classDefinitions(rulebook: Rulebook): Record<LiquidityClass, string> {
  const rules = rulebook.classification;
  return {
    sweep: `Runs an external level by up to ${rules.sweep.maxPenetrationAtr} ATR and closes back inside within ${rules.sweep.maxBarsToReject} bars, with displacement or a structure shift.`,
    grab: `Pokes an internal level by at most ${rules.grab.maxPenetrationAtr} ATR and is back inside within ${rules.grab.maxBars} bars.`,
    reclaim: `Closes beyond the level ${rules.reclaim.minClosesBeyond} to ${rules.reclaim.maxClosesBeyond} times, comes back inside within ${rules.reclaim.maxBarsToReturn} bars and holds the retest.`,
    breakout: `Closes beyond the level with displacement and does not come back within ${rules.breakout.noReturnWithinBars} bars.`,
    hybrid: `One take that turns into another within ${rules.hybrid.maxSequenceGapBars} bars: a grab that becomes a breakout, say.`,
  };
}

export const CLASS_OPTIONS = LIQUIDITY_CLASSES.map((id) => ({ id, label: CLASS_LABELS[id] }));
