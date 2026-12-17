/**
 * Timeframes.
 *
 * Internal ids follow the unambiguous MetaTrader convention, so "1M" can never mean both
 * one minute and one month. Labels match the specification: Monthly, Weekly, Daily, 4H, 1H, 15M, 5M, 1M.
 */

/** Ordered from the highest timeframe to the lowest. */
export const TIMEFRAME_IDS = ['MN1', 'W1', 'D1', 'H4', 'H1', 'M15', 'M5', 'M1'] as const;
export type TimeframeId = (typeof TIMEFRAME_IDS)[number];

export type TimeframeKind = 'monthly' | 'weekly' | 'daily' | 'intraday';

export interface TimeframeSpec {
  id: TimeframeId;
  /** Label used in lessons and settings, e.g. "Monthly", "4H". */
  label: string;
  /** Compact label for chips and toolbars, e.g. "M", "4H". */
  shortLabel: string;
  kind: TimeframeKind;
  /** Fixed bar duration; null for monthly bars, which follow calendar months. */
  durationMs: number | null;
  /** 0 = highest timeframe. */
  rank: number;
}

const MINUTE = 60_000;

export const TIMEFRAMES: Record<TimeframeId, TimeframeSpec> = {
  MN1: { id: 'MN1', label: 'Monthly', shortLabel: 'M', kind: 'monthly', durationMs: null, rank: 0 },
  W1: { id: 'W1', label: 'Weekly', shortLabel: 'W', kind: 'weekly', durationMs: 7 * 24 * 60 * MINUTE, rank: 1 },
  D1: { id: 'D1', label: 'Daily', shortLabel: 'D', kind: 'daily', durationMs: 24 * 60 * MINUTE, rank: 2 },
  H4: { id: 'H4', label: '4H', shortLabel: '4H', kind: 'intraday', durationMs: 240 * MINUTE, rank: 3 },
  H1: { id: 'H1', label: '1H', shortLabel: '1H', kind: 'intraday', durationMs: 60 * MINUTE, rank: 4 },
  M15: { id: 'M15', label: '15M', shortLabel: '15M', kind: 'intraday', durationMs: 15 * MINUTE, rank: 5 },
  M5: { id: 'M5', label: '5M', shortLabel: '5M', kind: 'intraday', durationMs: 5 * MINUTE, rank: 6 },
  M1: { id: 'M1', label: '1M', shortLabel: '1M', kind: 'intraday', durationMs: MINUTE, rank: 7 },
};
