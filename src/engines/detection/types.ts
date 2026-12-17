/**
 * Detection engine contracts: swings, structure, liquidity pools, PD arrays, displacement, sessions.
 */

import type {
  AtrMultiple,
  BarColumns,
  BarSessionContext,
  Bias,
  DealingRangeAnnotation,
  Fraction,
  InstrumentSpec,
  PdArrayAnnotation,
  PoolAnnotation,
  Rulebook,
  SessionAnnotation,
  SessionProfile,
  StructureBreakAnnotation,
  SwingAnnotation,
  TimeframeId,
  UtcMs,
  VerticalDirection,
} from '../core';

/** Higher-timeframe context projected onto a lower-timeframe run. */
export interface HtfContext {
  timeframe: TimeframeId;
  pools: PoolAnnotation[];
  pdArrays: PdArrayAnnotation[];
  dealingRange: DealingRangeAnnotation | null;
  bias: Bias;
}

export interface DetectionInput {
  instrument: InstrumentSpec;
  timeframe: TimeframeId;
  bars: BarColumns;
  /** ATR series aligned with `bars`. */
  atr: Float64Array;
  sessions: BarSessionContext[];
  sessionProfile: SessionProfile;
  rulebook: Rulebook;
  /** Bars after this index are invisible (replay); all bars when null. */
  revealedUntil: number | null;
  htf: HtfContext[];
}

export interface DisplacementCandle {
  index: number;
  time: UtcMs;
  direction: VerticalDirection;
  bodyAtr: AtrMultiple;
  /** Where the close sits within the bar's range, 0 = low, 1 = high. */
  closeFraction: Fraction;
  createdFvg: boolean;
}

export interface DetectionResult {
  timeframe: TimeframeId;
  rulebookVersion: string;
  barCount: number;
  swings: SwingAnnotation[];
  breaks: StructureBreakAnnotation[];
  dealingRanges: DealingRangeAnnotation[];
  pools: PoolAnnotation[];
  pdArrays: PdArrayAnnotation[];
  displacements: DisplacementCandle[];
  sessions: SessionAnnotation[];
  trend: Bias;
}

/** Opaque state that lets replay extend detection bar by bar instead of recomputing. */
export interface DetectionCheckpoint {
  timeframe: TimeframeId;
  lastIndex: number;
  rulebookVersion: string;
  state: unknown;
}

export const DETECTOR_IDS = ['sessions', 'swings', 'structure', 'pools', 'pd-arrays', 'displacement'] as const;
export type DetectorId = (typeof DETECTOR_IDS)[number];

export interface Detector<TOutput> {
  readonly id: DetectorId;
  run(
    input: DetectionInput,
    checkpoint: DetectionCheckpoint | null,
  ): { output: TOutput; checkpoint: DetectionCheckpoint };
}
