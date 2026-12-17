/**
 * Overlay primitives: canvas drawings attached to the candle series through the
 * Lightweight Charts series-primitive plugin API.
 */

import type { ISeriesPrimitive, Time } from 'lightweight-charts';
import type { Annotation, AnnotationId, ChartPoint, DrawingObject, MarkerShape, Price, UtcMs } from '@/engines/core';

export const PRIMITIVE_KINDS = [
  'zone',
  'level',
  'session-band',
  'structure-label',
  'fib-range',
  'delivery-path',
  'liquidity-heatmap',
  'text-label',
  'position-tool',
  'drawing',
] as const;
export type PrimitiveKind = (typeof PRIMITIVE_KINDS)[number];

export interface PrimitiveStyle {
  stroke: string;
  fill: string | null;
  fillOpacity: number;
  lineWidth: number;
  lineDash: number[];
  labelColor: string;
  labelBackground: string | null;
  fontSize: number;
}

export interface ZonePrimitiveOptions {
  top: Price;
  bottom: Price;
  from: UtcMs;
  /** Extends to the right edge when null. */
  to: UtcMs | null;
  midline: Price | null;
  label: string | null;
}

export interface LevelPrimitiveOptions {
  price: Price;
  from: UtcMs;
  to: UtcMs | null;
  label: string | null;
  /** e.g. touch count and score for liquidity pools. */
  badge: string | null;
}

export interface SessionBandOptions {
  from: UtcMs;
  to: UtcMs;
  label: string;
}

export interface StructureLabelOptions {
  point: ChartPoint;
  text: string;
  /** Optional line from the broken swing to the break bar. */
  lineFrom: ChartPoint | null;
}

export interface FibRangeOptions {
  high: ChartPoint;
  low: ChartPoint;
  levels: number[];
  /** Shade the optimal trade entry band. */
  oteBand: [number, number] | null;
}

export interface DeliveryPathOptions {
  points: ChartPoint[];
  rank: number;
  label: string;
}

export interface HeatmapRow {
  price: Price;
  intensity: number;
}

export interface LiquidityHeatmapOptions {
  rows: HeatmapRow[];
  bandHeight: Price;
}

export interface MarkerSpec {
  time: UtcMs;
  shape: MarkerShape;
  position: 'above' | 'below' | 'at';
  color: string;
  text: string | null;
}

export interface PrimitiveHit {
  objectId: string;
  kind: PrimitiveKind;
  /** Anchor index under the pointer for draggable objects. */
  handleIndex: number | null;
  cursor: 'pointer' | 'grab' | 'ns-resize' | 'move';
}

/** Our primitives are Lightweight Charts series primitives plus an update and hit-test contract. */
export interface OverlayPrimitive<TOptions> extends ISeriesPrimitive<Time> {
  readonly id: string;
  readonly kind: PrimitiveKind;
  update(options: TOptions, style: PrimitiveStyle): void;
  setVisible(visible: boolean): void;
  hit(x: number, y: number): PrimitiveHit | null;
}

/** Maps an annotation (or drawing) to the primitive that renders it. */
export interface PrimitiveFactory {
  fromAnnotation(annotation: Annotation): OverlayPrimitive<unknown> | null;
  fromDrawing(drawing: DrawingObject): OverlayPrimitive<unknown>;
  idFor(annotationId: AnnotationId): string;
}
