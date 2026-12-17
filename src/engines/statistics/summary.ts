/**
 * Summary statistics for a set of trades: rates carry their sample size and a Wilson interval, results are in R first
 * and money second, and the equity curve tracks the drawdown from its running peak.
 */

import type {
  ConfidenceInterval,
  DistributionSummary,
  EquityPoint,
  HistogramBin,
  RateEstimate,
  SummaryStats,
  TradeSample,
} from './types';

/** A result within this many R of zero is a scratch, neither a win nor a loss. */
export const BREAKEVEN_BAND_R = 0.05;

/** Wilson score interval for a binomial rate (95% by default); well-behaved for small samples and rates near 0 or 1. */
export function wilson(successes: number, n: number, z = 1.959964): RateEstimate {
  if (n <= 0) {
    const interval: ConfidenceInterval = { lower: 0, upper: 1, level: 0.95, method: 'wilson' };
    return { successes: 0, n: 0, rate: 0, interval };
  }
  const p = successes / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return {
    successes,
    n,
    rate: p,
    interval: { lower: Math.max(0, centre - half), upper: Math.min(1, centre + half), level: 0.95, method: 'wilson' },
  };
}

export function outcomeOf(rMultiple: number): 'win' | 'loss' | 'breakeven' {
  return rMultiple >= BREAKEVEN_BAND_R ? 'win' : rMultiple <= -BREAKEVEN_BAND_R ? 'loss' : 'breakeven';
}

/** Cumulative R and money in closing order, with the drawdown in R from the running peak (which starts at zero). */
export function equityCurve(samples: readonly TradeSample[]): EquityPoint[] {
  const ordered = [...samples].sort((a, b) => a.closedAt - b.closedAt);
  let cumulativeR = 0;
  let cumulativePnl = 0;
  let peak = 0;
  return ordered.map((sample) => {
    cumulativeR += sample.rMultiple;
    cumulativePnl += sample.netPnl;
    peak = Math.max(peak, cumulativeR);
    return { time: sample.closedAt, cumulativeR, cumulativePnl, drawdownR: peak - cumulativeR };
  });
}

export function summarize(samples: readonly TradeSample[]): SummaryStats {
  const n = samples.length;
  let wins = 0;
  let losses = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let totalR = 0;
  let holding = 0;
  for (const sample of samples) {
    const outcome = outcomeOf(sample.rMultiple);
    if (outcome === 'win') wins++;
    else if (outcome === 'loss') losses++;
    if (sample.netPnl > 0) grossWin += sample.netPnl;
    else grossLoss -= sample.netPnl;
    totalR += sample.rMultiple;
    holding += Math.max(0, sample.closedAt - sample.openedAt);
  }
  const curve = equityCurve(samples);
  const averageR = n > 0 ? totalR / n : 0;
  return {
    n,
    wins,
    losses,
    breakeven: n - wins - losses,
    winRate: wilson(wins, n),
    averageR,
    expectancyR: averageR,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    maxDrawdownR: curve.reduce((max, point) => Math.max(max, point.drawdownR), 0),
    averageHoldingMs: n > 0 ? holding / n : 0,
  };
}

/** Five-number summary and mean; null for no values. */
export function distribution(values: readonly number[]): DistributionSummary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => {
    const position = (sorted.length - 1) * q;
    const low = Math.floor(position);
    const high = Math.ceil(position);
    return sorted[low]! + (sorted[high]! - sorted[low]!) * (position - low);
  };
  return {
    n: sorted.length,
    min: sorted[0]!,
    p25: at(0.25),
    median: at(0.5),
    p75: at(0.75),
    max: sorted[sorted.length - 1]!,
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
  };
}

/** Counts in bins of `width`, aligned to multiples of it, covering every value. */
export function histogram(values: readonly number[], width: number): HistogramBin[] {
  if (values.length === 0 || !(width > 0)) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const first = Math.floor(min / width);
  const last = Math.floor(max / width);
  const bins: HistogramBin[] = [];
  for (let bin = first; bin <= last; bin++) bins.push({ from: bin * width, to: (bin + 1) * width, count: 0 });
  for (const value of values) bins[Math.floor(value / width) - first]!.count++;
  return bins;
}
