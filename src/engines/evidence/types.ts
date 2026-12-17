/**
 * Evidence engine: probability and reliability computed from data, never typed in (decision D3).
 */

import type { AtrMultiple, ConceptId, LiquidityClass, ReliabilityTier, RMultiple, TimeframeId, UtcMs } from '../core';
import type { DistributionSummary, RateEstimate } from '../statistics';

export const EVIDENCE_SOURCES = ['simulated', 'imported', 'personal'] as const;
/** simulated = scenario runs (model assumptions); imported = user's real data; personal = user's trades. */
export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

export type OutcomeCondition =
  | {
      type: 'reach-target-before-invalidation';
      target: 'opposing-pool' | 'next-external-pool' | 'engineered-target';
      invalidation: 'beyond-extreme' | 'structure';
    }
  | { type: 'reach-r-multiple'; r: RMultiple }
  | { type: 'continuation-atr'; atr: AtrMultiple };

/** What counts as success for a concept's expected outcome. */
export interface OutcomeSpec {
  success: OutcomeCondition;
  horizonBars: number;
  /** Timeframe the horizon is measured on; the event's reference timeframe when "reference". */
  timeframe: TimeframeId | 'reference';
}

export const EVIDENCE_STRATA = ['condition', 'session', 'timeframe', 'instrument', 'archetype'] as const;
export type EvidenceStratum = (typeof EVIDENCE_STRATA)[number];

/** Authored per concept: a qualitative tier plus the recipe for computing real numbers. */
export interface EvidenceBinding {
  /** Shown as "author's assessment", never as a number. */
  authorTier: ReliabilityTier;
  outcome: OutcomeSpec;
  strata: EvidenceStratum[];
  minSample: number;
}

/** One observed event with its outcome, from any source. */
export interface EvidenceObservation {
  id: string;
  source: EvidenceSource;
  conceptId: ConceptId;
  classification: LiquidityClass;
  success: boolean;
  strata: Partial<Record<EvidenceStratum, string>>;
  features: Record<string, number | boolean | null>;
  penetrationAtr: AtrMultiple | null;
  resolutionBars: number | null;
  followThroughAtr: AtrMultiple | null;
  observedAt: UtcMs;
}

export interface StatResult {
  source: EvidenceSource;
  status: 'ok' | 'insufficient-data';
  n: number;
  minSample: number;
  estimate: RateEstimate | null;
  computedAt: UtcMs;
}

export interface StratumResult {
  stratum: EvidenceStratum;
  key: string;
  n: number;
  estimate: RateEstimate | null;
}

export interface ReliabilityResult {
  source: EvidenceSource;
  status: 'ok' | 'insufficient-data';
  tier: ReliabilityTier | null;
  /** Weighted spread of per-stratum rates. */
  spread: number | null;
  strata: StratumResult[];
}

export interface VolatilityProfileResult {
  penetrationAtr: DistributionSummary | null;
  resolutionBars: DistributionSummary | null;
  followThroughAtr: DistributionSummary | null;
}

export interface FailureFeatureStat {
  feature: string;
  inFailures: number;
  inSuccesses: number;
  /** Share in failures ÷ share in successes; null when undefined. */
  lift: number | null;
}

export interface EvidenceReport {
  conceptId: ConceptId;
  classification: LiquidityClass;
  authorTier: ReliabilityTier;
  probability: Record<EvidenceSource, StatResult>;
  reliability: Record<EvidenceSource, ReliabilityResult>;
  volatility: VolatilityProfileResult;
  failureFeatures: FailureFeatureStat[];
}
