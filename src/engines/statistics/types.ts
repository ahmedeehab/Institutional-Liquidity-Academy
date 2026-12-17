/**
 * Statistics engine: rates with intervals, distributions, trade breakdowns and insights.
 * Every rate carries its sample size; small samples are shown as counts, never as rates.
 */

import type {
  Direction,
  IsoDate,
  LiquidityClass,
  MarketCondition,
  Percent,
  Probability,
  RMultiple,
  UtcMs,
} from '../core';

export interface ConfidenceInterval {
  lower: Probability;
  upper: Probability;
  /** e.g. 0.95 */
  level: number;
  method: 'wilson';
}

export interface RateEstimate {
  successes: number;
  n: number;
  rate: Probability;
  interval: ConfidenceInterval;
}

export interface DistributionSummary {
  n: number;
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  mean: number;
}

export interface HistogramBin {
  from: number;
  to: number;
  count: number;
}

export const TRADE_KINDS = ['live', 'sim', 'backtest', 'idea'] as const;
export type TradeKind = (typeof TRADE_KINDS)[number];

export const BREAKDOWN_DIMENSIONS = [
  'session',
  'playbook-version',
  'classification',
  'condition',
  'instrument',
  'weekday',
  'hour',
  'direction',
  'archetype',
] as const;
export type BreakdownDimension = (typeof BREAKDOWN_DIMENSIONS)[number];

/** Where the stop sat against the liquidity the setup took. */
export const STOP_PLACEMENTS = ['beyond-sweep', 'inside-sweep', 'no-sweep'] as const;
export type StopPlacement = (typeof STOP_PLACEMENTS)[number];

/** Whether the entry waited for the setup's confirmation. */
export const ENTRY_TIMINGS = ['after-confirmation', 'before-confirmation'] as const;
export type EntryTiming = (typeof ENTRY_TIMINGS)[number];

/** Inside or outside the session windows the trader chose to trade. */
export const WINDOW_SIDES = ['inside', 'outside'] as const;
export type WindowSide = (typeof WINDOW_SIDES)[number];

/** What the insights compare (Blueprint §15.4); null where the trade does not say. */
export interface TradeFacts {
  inWindow: boolean | null;
  entryTiming: EntryTiming | null;
  stopPlacement: StopPlacement | null;
  /** Closed by its stop (at the initial stop, or for about a full R lost when the exit reason is unknown). */
  stoppedOut: boolean;
  /** Process compliance, 0–100: the share of the checklist met, or the simulator's process score. */
  compliance: Percent | null;
  playbookVersionId: string | null;
}

/** Minimal trade shape the statistics engine needs; journal entries and simulator trades map onto it. */
export interface TradeSample {
  id: string;
  kind: TradeKind;
  openedAt: UtcMs;
  closedAt: UtcMs;
  direction: Direction;
  rMultiple: RMultiple;
  netPnl: number;
  win: boolean;
  /** A trade counts in each value of a list (an entry tagged with two market conditions counts under both). */
  dimensions: Partial<Record<BreakdownDimension, string | readonly string[]>>;
  mistakes: string[];
  processScore: number | null;
  facts?: TradeFacts;
}

export interface SummaryStats {
  n: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRate: RateEstimate;
  averageR: RMultiple;
  expectancyR: RMultiple;
  /** null when there are no losing trades. */
  profitFactor: number | null;
  maxDrawdownR: RMultiple;
  averageHoldingMs: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  n: number;
  /** null when n is below the breakdown's minimum sample. */
  stats: SummaryStats | null;
}

export interface Breakdown {
  dimension: BreakdownDimension;
  minSample: number;
  rows: BreakdownRow[];
}

export interface EquityPoint {
  time: UtcMs;
  cumulativeR: RMultiple;
  cumulativePnl: number;
  drawdownR: RMultiple;
}

export interface CalendarDay {
  date: IsoDate;
  trades: number;
  wins: number;
  losses: number;
  netR: RMultiple;
  netPnl: number;
}

export interface MistakeCost {
  tag: string;
  count: number;
  costR: RMultiple;
}

export interface TradeFilter {
  from: UtcMs | null;
  to: UtcMs | null;
  kinds: TradeKind[];
  instruments: string[];
  playbookIds: string[];
  sessions: string[];
  classifications: LiquidityClass[];
  conditions: MarketCondition[];
  directions: Direction[];
  tags: string[];
  mistakes: string[];
  text: string | null;
  // ---- Drill-downs behind the insights (optional: absent matches everything) ----
  windows?: WindowSide[];
  entryTimings?: EntryTiming[];
  stopPlacements?: StopPlacement[];
  playbookVersionIds?: string[];
}

export const INSIGHT_KINDS = ['session-leak', 'early-entry', 'stop-placement', 'playbook-drift'] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];

/** `problem`: the numbers show a leak; `ok`: they do not; `insufficient`: too few trades to compare rates. */
export const INSIGHT_VERDICTS = ['problem', 'ok', 'insufficient'] as const;
export type InsightVerdict = (typeof INSIGHT_VERDICTS)[number];

/** One figure behind an insight, shown as it is ("Losses outside your windows: 7 of 12"). */
export interface InsightFigure {
  label: string;
  /** Counts, R or percentages; `kind` says how to show it. */
  value: number | null;
  kind: 'count' | 'r' | 'percent';
  /** Trades behind the figure, shown next to rates and averages. */
  n?: number;
}

export interface Insight {
  id: string;
  kind: InsightKind;
  verdict: InsightVerdict;
  title: string;
  detail: string;
  figures: InsightFigure[];
  sampleSize: number;
  /** Opens the journal filtered to the trades behind the insight. */
  filter: TradeFilter;
}

export interface TradeAnalytics {
  summary: SummaryStats;
  breakdowns: Breakdown[];
  equity: EquityPoint[];
  rHistogram: HistogramBin[];
  calendar: CalendarDay[];
  mistakes: MistakeCost[];
  insights: Insight[];
}
