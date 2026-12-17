/**
 * Classification engine: labels each price–pool interaction Sweep, Grab, Reclaim, Breakout or Hybrid
 * using the rulebook (Blueprint §13.3), and recognizes manipulation and delivery models (§13.4).
 */

import type {
  AnnotationId,
  AtrMultiple,
  BaseLiquidityClass,
  LiquidityClass,
  LiquiditySide,
  LiquidityTier,
  MarketCondition,
  ModelId,
  Price,
  Probability,
  RuleId,
  Rulebook,
  StructureBreakKind,
  TimeframeId,
  UtcMs,
  VerticalDirection,
} from '../core';

export const INTERACTION_PHASES = ['approach', 'penetrate', 'close-beyond', 'return', 'retest', 'accept'] as const;
export type InteractionPhase = (typeof INTERACTION_PHASES)[number];

export interface InteractionStep {
  phase: InteractionPhase;
  time: UtcMs;
  barIndex: number;
  price: Price;
}

/** Measured features of one interaction on the reference timeframe. */
export interface InteractionFeatures {
  referenceTimeframe: TimeframeId;
  /** `pen` in the rulebook. */
  penetrationAtr: AtrMultiple;
  closesBeyond: number;
  /** Bars until a close back inside; null when price never returned within the window. */
  returnBars: number | null;
  retestHold: boolean | null;
  acceptHold: boolean | null;
  displacementAfter: { direction: VerticalDirection; barsAfter: number } | null;
  mssAfter: boolean;
  tier: LiquidityTier;
  side: LiquiditySide;
  speedBars: number;
  sessionId: string | null;
  conditions: MarketCondition[];
}

export interface ClassificationResult {
  class: LiquidityClass;
  hybridSequence: BaseLiquidityClass[] | null;
  confidence: Probability;
  ambiguous: boolean;
  /** Normalized distance of the features from each class's rule; 0 = fully satisfies. */
  distances: Record<BaseLiquidityClass, number>;
  rulebookVersion: string;
  /** Rules that decided the label. */
  ruleIds: RuleId[];
}

export interface LiquidityInteraction {
  id: AnnotationId;
  poolId: AnnotationId;
  timeframe: TimeframeId;
  startedAt: UtcMs;
  resolvedAt: UtcMs | null;
  steps: InteractionStep[];
  features: InteractionFeatures;
  classification: ClassificationResult | null;
}

/** The same interaction can be a 1M breakout and a 1H sweep; labels are stored per timeframe. */
export interface TimeframeClassification {
  timeframe: TimeframeId;
  interactionId: AnnotationId;
  result: ClassificationResult;
}

export interface ClassifierInput {
  interactions: LiquidityInteraction[];
  rulebook: Rulebook;
}

// ---- Sequence recognizers (manipulation and delivery models) -------------------------------------

export const EVENT_MATCH_KINDS = [
  'interaction',
  'displacement',
  'structure-break',
  'pool-formed',
  'pd-array-formed',
  'pd-array-tapped',
  'session-open',
] as const;
export type EventMatchKind = (typeof EVENT_MATCH_KINDS)[number];

export interface EventMatcher {
  kind: EventMatchKind;
  classes: LiquidityClass[] | null;
  tiers: LiquidityTier[] | null;
  sessions: string[] | null;
  breakKinds: StructureBreakKind[] | null;
  /** Direction relative to the previous matched step. */
  direction: 'same' | 'opposite' | 'any';
}

export interface PatternStep {
  id: string;
  match: EventMatcher;
  optional: boolean;
  maxGapBars: number;
}

export interface SequencePattern {
  modelId: ModelId;
  description: string;
  steps: PatternStep[];
  withinBars: number;
  timeframes: TimeframeId[];
}

export interface ModelRecognition {
  modelId: ModelId;
  stepAnnotationIds: AnnotationId[];
  startedAt: UtcMs;
  completedAt: UtcMs;
  direction: VerticalDirection;
  confidence: Probability;
}
