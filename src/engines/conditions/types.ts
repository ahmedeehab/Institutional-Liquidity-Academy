/**
 * Market condition engine: labels windows of bars with the 14 conditions (Blueprint §13.6).
 * Thresholds live in the rulebook (`Rulebook.conditions`).
 */

import type {
  BarColumns,
  BarSessionContext,
  Bias,
  ConditionThresholds,
  Fraction,
  MarketCondition,
  NewsImpact,
  Percent,
  TimeRange,
  TimeframeId,
  UtcMs,
} from '../core';

export interface ConditionFeatures {
  /** Net move divided by the sum of bar moves, 0–1. */
  efficiencyRatio: Fraction;
  atrPercentile: Percent;
  atrRatioShortLong: number;
  meanSlope: number;
  structureTrend: Bias;
  minutesToNews: number | null;
  sessionPhase: 'open' | 'transition' | 'mid' | 'closed';
  correlation: number | null;
  divergence: 'high' | 'low' | null;
  gapsPerDay: number;
  spreadMultiplier: number;
}

export interface ConditionLabel {
  condition: MarketCondition;
  strength: Fraction;
  reason: string;
}

export interface ConditionWindowResult {
  window: TimeRange;
  timeframe: TimeframeId;
  features: ConditionFeatures;
  labels: ConditionLabel[];
}

export interface NewsCalendarEvent {
  id: string;
  time: UtcMs;
  title: string;
  region: string;
  impact: NewsImpact;
}

export interface ConditionClassifierInput {
  timeframe: TimeframeId;
  bars: BarColumns;
  atr: Float64Array;
  sessions: BarSessionContext[];
  thresholds: ConditionThresholds;
  news: NewsCalendarEvent[];
  correlated: BarColumns | null;
  windowBars: number;
}
