/**
 * Multi-timeframe engine: resampling, forming candles, relationships and confluence (Blueprint §13.7).
 */

import type {
  AnnotationId,
  Bar,
  Bias,
  MtfRelationshipType,
  PdZone,
  SessionProfile,
  TimeframeId,
  UtcMs,
  VerticalDirection,
} from '../core';

export interface ResampleOptions {
  sessionProfile: SessionProfile;
  target: TimeframeId;
}

/** Higher-timeframe candle built from revealed lower-timeframe bars during replay. */
export interface FormingCandle {
  timeframe: TimeframeId;
  bar: Bar;
  startedAt: UtcMs;
  complete: boolean;
}

export interface TimeframeState {
  timeframe: TimeframeId;
  bias: Bias;
  drawOnLiquidity: AnnotationId | null;
  lastBreak: AnnotationId | null;
  zone: PdZone | null;
}

export interface MtfRelationship {
  id: string;
  type: MtfRelationshipType;
  timeframes: TimeframeId[];
  annotationIds: AnnotationId[];
  explanation: string;
}

export interface ConfluenceFactor {
  id: string;
  label: string;
  timeframe: TimeframeId | null;
  polarity: 'support' | 'conflict';
  weight: number;
  annotationIds: AnnotationId[];
}

/** Itemized confluence; never collapsed into one opaque score. */
export interface ConfluenceBreakdown {
  direction: VerticalDirection | null;
  factors: ConfluenceFactor[];
  supportWeight: number;
  conflictWeight: number;
}

export interface MtfSnapshot {
  cursor: UtcMs;
  states: Partial<Record<TimeframeId, TimeframeState>>;
  relationships: MtfRelationship[];
  confluence: ConfluenceBreakdown;
}

export interface ConfluenceWeights {
  byTimeframe: Record<TimeframeId, number>;
  byFactor: Record<string, number>;
}
