/**
 * Trade analytics (Blueprint §15.3): the summary, breakdowns by every dimension, the equity curve in R and money, the
 * R histogram, the calendar and the cost of each mistake. Every rate carries its sample: a breakdown cell with fewer
 * trades than the minimum shows its count but no rates.
 */

import type { IsoDate } from '../core';
import { zoneOffsetAt } from '../core/zones';
import { tradeInsights, type InsightOptions } from './insights';
import { equityCurve, histogram, outcomeOf, summarize } from './summary';
import {
  BREAKDOWN_DIMENSIONS,
  type Breakdown,
  type BreakdownDimension,
  type BreakdownRow,
  type CalendarDay,
  type MistakeCost,
  type TradeAnalytics,
  type TradeSample,
} from './types';

/** Cells with fewer trades show counts only (Blueprint §15.3). */
export const MIN_SAMPLE = 10;
/** Width of the R histogram's bins. */
export const R_BIN_WIDTH = 0.5;
/** Results beyond these count in the histogram's end bins, so one outlier cannot stretch it. */
export const R_HISTOGRAM_MIN = -5;
export const R_HISTOGRAM_MAX = 10;

const DAY = 86_400_000;

export const WEEKDAY_LABELS: Record<string, string> = {
  '1': 'Monday',
  '2': 'Tuesday',
  '3': 'Wednesday',
  '4': 'Thursday',
  '5': 'Friday',
  '6': 'Saturday',
  '7': 'Sunday',
};

const words = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replace(/-/g, ' ');

/** Natural order for dimensions that have one (weekdays and hours), else by trades, most first. */
const ORDERED: Partial<Record<BreakdownDimension, true>> = { weekday: true, hour: true };

const DEFAULT_LABELS: Partial<Record<BreakdownDimension, (key: string) => string>> = {
  weekday: (key) => WEEKDAY_LABELS[key] ?? key,
  hour: (key) => `${key}:00`,
  direction: words,
  classification: words,
  condition: words,
  archetype: words,
};

export type DimensionLabels = Partial<Record<BreakdownDimension, (key: string) => string>>;

/** Samples grouped by one dimension; a trade with several values (two conditions) counts under each. */
export function breakdown(
  samples: readonly TradeSample[],
  dimension: BreakdownDimension,
  minSample: number = MIN_SAMPLE,
  labels: DimensionLabels = {},
): Breakdown {
  const groups = new Map<string, TradeSample[]>();
  for (const sample of samples) {
    const value = sample.dimensions[dimension];
    if (value === undefined) continue;
    const keys = typeof value === 'string' ? [value] : [...new Set(value)];
    for (const key of keys) {
      const group = groups.get(key);
      if (group) group.push(sample);
      else groups.set(key, [sample]);
    }
  }
  const label = labels[dimension] ?? DEFAULT_LABELS[dimension] ?? ((key: string) => key);
  const rows: BreakdownRow[] = [...groups.entries()].map(([key, group]) => ({
    key,
    label: label(key),
    n: group.length,
    stats: group.length >= minSample ? summarize(group) : null,
  }));
  rows.sort(
    ORDERED[dimension]
      ? (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
      : (a, b) => b.n - a.n || a.label.localeCompare(b.label),
  );
  return { dimension, minSample, rows };
}

/** The local date of an instant in a zone. */
export function dateInZone(time: number, timeZone: string): IsoDate {
  return new Date(Math.floor((time + zoneOffsetAt(time, timeZone)) / DAY) * DAY).toISOString().slice(0, 10);
}

/** Trades and results by the local day they closed on. */
export function calendarDays(samples: readonly TradeSample[], timeZone: string): CalendarDay[] {
  const days = new Map<IsoDate, CalendarDay>();
  for (const sample of samples) {
    const date = dateInZone(sample.closedAt, timeZone);
    const day = days.get(date) ?? { date, trades: 0, wins: 0, losses: 0, netR: 0, netPnl: 0 };
    day.trades++;
    const outcome = outcomeOf(sample.rMultiple);
    if (outcome === 'win') day.wins++;
    else if (outcome === 'loss') day.losses++;
    day.netR += sample.rMultiple;
    day.netPnl += sample.netPnl;
    days.set(date, day);
  }
  return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** How often each mistake was tagged and the R of the trades it was tagged on, costliest first. */
export function mistakeCosts(samples: readonly TradeSample[]): MistakeCost[] {
  const costs = new Map<string, MistakeCost>();
  for (const sample of samples)
    for (const tag of new Set(sample.mistakes)) {
      const cost = costs.get(tag) ?? { tag, count: 0, costR: 0 };
      cost.count++;
      cost.costR += sample.rMultiple;
      costs.set(tag, cost);
    }
  return [...costs.values()].sort((a, b) => a.costR - b.costR || b.count - a.count);
}

export interface AnalyticsOptions extends InsightOptions {
  timeZone: string;
  labels?: DimensionLabels;
  dimensions?: readonly BreakdownDimension[];
}

/** Everything the analytics page shows, from samples already filtered. */
export function tradeAnalytics(samples: readonly TradeSample[], options: AnalyticsOptions): TradeAnalytics {
  const minSample = options.minSample ?? MIN_SAMPLE;
  const ordered = [...samples].sort((a, b) => a.closedAt - b.closedAt);
  return {
    summary: summarize(ordered),
    breakdowns: (options.dimensions ?? BREAKDOWN_DIMENSIONS).map((dimension) =>
      breakdown(ordered, dimension, minSample, options.labels),
    ),
    equity: equityCurve(ordered),
    rHistogram: histogram(
      ordered.map((sample) => Math.min(R_HISTOGRAM_MAX, Math.max(R_HISTOGRAM_MIN, sample.rMultiple))),
      R_BIN_WIDTH,
    ),
    calendar: calendarDays(ordered, options.timeZone),
    mistakes: mistakeCosts(ordered),
    insights: tradeInsights(ordered, { ...options, minSample }),
  };
}
