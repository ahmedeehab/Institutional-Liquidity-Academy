/**
 * Scenario bundles: what the generator returns and what every chart, quiz and simulator consumes.
 */

import type {
  Annotation,
  AnnotationId,
  BarColumns,
  ExampleArchetype,
  Fraction,
  HexHash,
  InstrumentSpec,
  InstrumentSymbol,
  LiquidityClass,
  MarketCondition,
  NewsImpact,
  ScenarioRef,
  TimeRange,
  TimeframeId,
  UtcMs,
} from '../core';
import type { EngineeredEventType } from './recipe';

export interface ScenarioMeta {
  ref: ScenarioRef;
  /** Content-addressed cache key: hash of recipe, seed, overlay, modifier and versions. */
  key: HexHash;
  generatorVersion: string;
  rulebookVersion: string;
  instrument: InstrumentSymbol;
  condition: MarketCondition | null;
  archetype: ExampleArchetype | null;
  contextRange: TimeRange;
  focusRange: TimeRange;
  /** True when a follow-condition recipe was mirrored to suit the market condition. */
  mirrored: boolean;
  generatedAt: UtcMs;
  generationMs: number;
}

export type TimeframeBars = Partial<Record<TimeframeId, BarColumns>>;

export interface NarrativeStep {
  id: string;
  at: UtcMs;
  annotationIds: AnnotationId[];
  text: string;
}

/** One injected event as it actually played out. */
export interface GroundTruthEvent {
  specId: string;
  type: EngineeredEventType;
  startedAt: UtcMs;
  completedAt: UtcMs;
  annotationIds: AnnotationId[];
  resolution: LiquidityClass | null;
}

export interface GroundTruth {
  annotations: Annotation[];
  events: GroundTruthEvent[];
  narrative: NarrativeStep[];
}

export interface ScenarioNewsEvent {
  id: string;
  time: UtcMs;
  title: string;
  impact: NewsImpact;
}

export interface QaMismatch {
  annotationId: AnnotationId;
  expected: string;
  detected: string | null;
  severity: 'warning' | 'error';
}

/** Generator self-check: the detector and condition engine run on the output. */
export interface ScenarioQaReport {
  passed: boolean;
  detectorAgreement: Fraction;
  mismatches: QaMismatch[];
  conditionLabels: MarketCondition[];
}

export interface ScenarioBundle {
  meta: ScenarioMeta;
  instrument: InstrumentSpec;
  bars: TimeframeBars;
  correlated: { instrument: InstrumentSpec; bars: TimeframeBars } | null;
  groundTruth: GroundTruth;
  news: ScenarioNewsEvent[];
  qa: ScenarioQaReport;
}
