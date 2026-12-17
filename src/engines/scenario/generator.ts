/**
 * Generator contracts: models, options and the generator interface.
 */

import type {
  Fraction,
  IanaTimeZone,
  InstrumentSpec,
  NumericRange,
  Result,
  Rulebook,
  ScenarioRef,
  SessionProfile,
  TimeframeId,
} from '../core';
import type { ScenarioBundle } from './bundle';
import type { ArchetypeModifier, ConditionOverlay, ScenarioRecipe } from './recipe';

/** Volatility clustering, GARCH(1,1)-style. */
export interface VolatilityModel {
  type: 'garch11';
  omega: number;
  alpha: number;
  beta: number;
}

/** Fat-tailed innovations. */
export interface ReturnModel {
  distribution: 'student-t';
  degreesOfFreedom: number;
}

export interface SeasonalityPoint {
  /** Minutes after midnight in the curve's time zone. */
  minuteOfDay: number;
  multiplier: number;
}

/** Intraday volatility profile (quiet Asia, open spikes, midday lull). */
export interface SeasonalityCurve {
  timeZone: IanaTimeZone;
  points: SeasonalityPoint[];
}

export interface BridgeOptions {
  /** How the times of a parent bar's high and low are sampled. */
  extremeTimeSampling: 'uniform' | 'beta';
  wickRatio: NumericRange;
}

export interface ConstraintSolverOptions {
  maxAttempts: number;
  maxLocalAdjustments: number;
}

export interface GeneratorOptions {
  volatility: VolatilityModel;
  returns: ReturnModel;
  seasonality: SeasonalityCurve;
  bridge: BridgeOptions;
  solver: ConstraintSolverOptions;
  emitTimeframes: TimeframeId[];
}

export interface GenerationRequest {
  ref: ScenarioRef;
  recipe: ScenarioRecipe;
  overlay: ConditionOverlay | null;
  modifier: ArchetypeModifier | null;
  instrument: InstrumentSpec;
  correlatedInstrument: InstrumentSpec | null;
  sessionProfile: SessionProfile;
  rulebook: Rulebook;
  options: Partial<GeneratorOptions> | null;
}

export const GENERATION_STAGES = [
  'resolve',
  'regimes',
  'volatility',
  'context-path',
  'bridge',
  'inject-events',
  'solve-constraints',
  'microstructure',
  'ground-truth',
  'qa',
] as const;
export type GenerationStage = (typeof GENERATION_STAGES)[number];

export interface GenerationProgress {
  stage: GenerationStage;
  fraction: Fraction;
}

export interface ScenarioGenerator {
  readonly version: string;
  generate(request: GenerationRequest, onProgress?: (progress: GenerationProgress) => void): Result<ScenarioBundle>;
}
