/**
 * Small shared building blocks: results, errors, randomness, boolean rule trees, data sources.
 */

import type { DatasetId, InstrumentSymbol, RecipeId } from './ids';
import type { ExampleArchetype, MarketCondition } from './taxonomy';

// ---- Results and errors -----------------------------------------------------------------

export const ENGINE_ERROR_CODES = [
  'invalid-input',
  'constraint-unsatisfied',
  'not-found',
  'version-mismatch',
  'insufficient-data',
  'cancelled',
  'timeout',
  'internal',
] as const;
export type EngineErrorCode = (typeof ENGINE_ERROR_CODES)[number];

export interface EngineError {
  code: EngineErrorCode;
  message: string;
  details: Record<string, unknown> | null;
}

/** Engines return results instead of throwing, so errors cross worker boundaries intact. */
export type Result<T, E = EngineError> = { ok: true; value: T } | { ok: false; error: E };

// ---- Deterministic randomness ------------------------------------------------------------

export type Seed = number;

export interface PrngState {
  algorithm: 'xoshiro128**';
  state: [number, number, number, number];
}

/** Seeded generator; `fork` derives an independent sub-stream by name. */
export interface Prng {
  /** Uniform in [0, 1). */
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  uniform(min: number, max: number): number;
  normal(mean?: number, sd?: number): number;
  studentT(degreesOfFreedom: number): number;
  pick<T>(items: readonly T[]): T;
  /** A shuffled copy (Fisher–Yates from the last item down, one `int` draw per swap). */
  shuffle<T>(items: readonly T[]): T[];
  fork(stream: string): Prng;
  snapshot(): PrngState;
}

// ---- Boolean rule trees (unlock rules, playbook rules) -----------------------------------

export type BooleanTree<L> =
  | { op: 'all'; children: BooleanTree<L>[] }
  | { op: 'any'; children: BooleanTree<L>[] }
  | { op: 'not'; child: BooleanTree<L> }
  | { op: 'leaf'; leaf: L };

// ---- Data sources ---------------------------------------------------------------------------

/** Reproducible reference to a generated scenario. */
export interface ScenarioRef {
  recipeId: RecipeId;
  seed: Seed;
  condition: MarketCondition | null;
  archetype: ExampleArchetype | null;
  /** Pins the generator version so assessments always show identical bars. */
  generatorVersion: string | null;
}

/** Where a chart, simulator session or playbook scan gets its bars. */
export type DataSourceRef =
  { type: 'scenario'; scenario: ScenarioRef } | { type: 'dataset'; datasetId: DatasetId; instrument: InstrumentSymbol };
