/**
 * Comparison engine: 6 class pairs × 10 dimensions, concept overrides,
 * live distance readouts and counterfactual twin scenarios (Blueprint §13.5).
 */

import type {
  AnnotationId,
  BaseLiquidityClass,
  ComparisonDimension,
  ComparisonPairId,
  ExampleSlotId,
  LiquidityClass,
  Markdown,
  RuleId,
  ScenarioRef,
  UtcMs,
} from '../core';
import type { ScenarioBundle } from '../scenario';

export interface ComparisonCell {
  dimension: ComparisonDimension;
  /** How class A behaves on this dimension. */
  a: Markdown;
  /** How class B behaves on this dimension. */
  b: Markdown;
  /** Rulebook rules the text depends on; the compiler checks they exist. */
  ruleRefs: RuleId[];
  exampleSlotIds: ExampleSlotId[];
}

export interface ComparisonMatrix {
  pair: ComparisonPairId;
  a: BaseLiquidityClass;
  b: BaseLiquidityClass;
  summary: Markdown;
  cells: Record<ComparisonDimension, ComparisonCell>;
}

/** Concept-specific wording for one cell. */
export interface ComparisonOverride {
  pair: ComparisonPairId;
  dimension: ComparisonDimension;
  a: Markdown | null;
  b: Markdown | null;
  note: Markdown | null;
}

/** How close a classified event came to each class. */
export interface ClassDistanceReadout {
  interactionId: AnnotationId;
  assigned: LiquidityClass;
  distances: Record<BaseLiquidityClass, number>;
  nearestAlternative: BaseLiquidityClass;
  explanation: string;
}

/** Two markets identical up to a decision bar, resolved as two different classes. */
export interface TwinRequest {
  base: ScenarioRef;
  decisionEventId: string;
  resolutions: [BaseLiquidityClass, BaseLiquidityClass];
}

export interface SeparatingSignal {
  dimension: ComparisonDimension;
  time: UtcMs;
  description: string;
}

export interface CounterfactualTwin {
  request: TwinRequest;
  decisionTime: UtcMs;
  a: ScenarioBundle;
  b: ScenarioBundle;
  separatingSignals: SeparatingSignal[];
}
