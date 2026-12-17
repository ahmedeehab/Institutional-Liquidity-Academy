/**
 * Annotations: the shared vocabulary between detection, scenario ground truth,
 * classification, evidence and chart rendering.
 *
 * Every annotation records when it formed and when it became knowable (`confirmedAt`),
 * so replay can show only what a trader could have known at the cursor (decision D8).
 */

import type { AnnotationId, ConceptId } from './ids';
import type { VerticalDirection } from './market';
import type { SessionWindowKind } from './sessions';
import type { BaseLiquidityClass, LiquidityClass, LiquiditySide, LiquidityTier, PdZone } from './taxonomy';
import type { IsoDate, UtcMs } from './time';
import type { TimeframeId } from './timeframes';
import type { Fraction, Price, Probability } from './units';

export const ANNOTATION_KINDS = [
  'pool',
  'pd-array',
  'structure',
  'event',
  'session',
  'model',
  'pattern',
  'path',
  'note',
] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];

export const ANNOTATION_SOURCES = ['engineered', 'detected', 'user'] as const;
/** engineered = scenario ground truth; detected = engine output; user = drawn or written by the learner. */
export type AnnotationSource = (typeof ANNOTATION_SOURCES)[number];

export interface ChartPoint {
  time: UtcMs;
  price: Price;
}

export const MARKER_SHAPES = ['arrow-up', 'arrow-down', 'circle', 'square', 'cross'] as const;
export type MarkerShape = (typeof MARKER_SHAPES)[number];

export type Geometry =
  /** Horizontal level; `to` null extends right until the state changes. */
  | { type: 'level'; price: Price; from: UtcMs; to: UtcMs | null }
  /** Price zone (FVG, order block, range); `midline` is the 50% level when relevant. */
  | { type: 'zone'; top: Price; bottom: Price; from: UtcMs; to: UtcMs | null; midline: Price | null }
  | { type: 'line'; a: ChartPoint; b: ChartPoint; extend: 'none' | 'right' | 'both' }
  | { type: 'marker'; point: ChartPoint; shape: MarkerShape; position: 'above' | 'below' | 'at' }
  | { type: 'path'; points: ChartPoint[] }
  /** Full-height background band, e.g. a session or killzone. */
  | { type: 'band'; from: UtcMs; to: UtcMs };

export type GeometryType = Geometry['type'];

export interface AnnotationLifecycle {
  formedAt: UtcMs;
  /** When the annotation became knowable in real time; null while unconfirmed. */
  confirmedAt: UtcMs | null;
  mitigatedAt: UtcMs | null;
  invalidatedAt: UtcMs | null;
}

export const ANNOTATION_RELATION_TYPES = [
  'sweeps',
  'grabs',
  'reclaims',
  'breaks',
  'targets',
  'nests-in',
  'induces',
  'transfers-to',
  'invalidates',
  'creates',
  'mitigates',
] as const;
export type AnnotationRelationType = (typeof ANNOTATION_RELATION_TYPES)[number];

export interface AnnotationRelation {
  type: AnnotationRelationType;
  targetId: AnnotationId;
}

export interface AnnotationLabels {
  short: string;
  long: string | null;
}

interface AnnotationBase<K extends AnnotationKind> {
  id: AnnotationId;
  kind: K;
  timeframe: TimeframeId;
  source: AnnotationSource;
  geometry: Geometry;
  lifecycle: AnnotationLifecycle;
  labels: AnnotationLabels;
  conceptIds: ConceptId[];
  relations: AnnotationRelation[];
}

// ---- Liquidity pools -----------------------------------------------------------------

export const LIQUIDITY_POOL_TYPES = [
  'swing-high',
  'swing-low',
  'equal-highs',
  'equal-lows',
  'double-top',
  'double-bottom',
  'session-high',
  'session-low',
  'previous-day-high',
  'previous-day-low',
  'previous-week-high',
  'previous-week-low',
  'previous-month-high',
  'previous-month-low',
  'range-high',
  'range-low',
  'opening-range-high',
  'opening-range-low',
  'trendline',
  'channel-upper',
  'channel-lower',
  'round-number',
  /** The high and low of one reference candle: a mother bar, a doji, a candle-range (CRT) candle. */
  'candle-high',
  'candle-low',
  /** The line through a reversal pattern's troughs or peaks (head and shoulders, triple tops). */
  'neckline',
] as const;
export type LiquidityPoolType = (typeof LIQUIDITY_POOL_TYPES)[number];

export const POOL_STATES = ['building', 'resting', 'swept', 'grabbed', 'reclaimed', 'broken', 'expired'] as const;
export type PoolState = (typeof POOL_STATES)[number];

/** Estimated resting-order density (no order-book data exists, so this is always labelled an estimate). */
export interface LiquidityScore {
  /** 0–100 */
  total: number;
  touches: number;
  equality: number;
  age: number;
  htfSignificance: number;
  sessionSignificance: number;
  roundNumber: number;
  stacking: number;
}

export interface PoolAnnotation extends AnnotationBase<'pool'> {
  poolType: LiquidityPoolType;
  side: LiquiditySide;
  tier: LiquidityTier;
  zone: PdZone;
  state: PoolState;
  touches: number;
  score: LiquidityScore;
  /** True when ground truth says the pool was deliberately built. */
  engineered: boolean;
}

// ---- PD arrays --------------------------------------------------------------------------

export const PD_ARRAY_TYPES = [
  'fvg',
  'ifvg',
  'bpr',
  'order-block',
  'breaker',
  'mitigation-block',
  'liquidity-void',
  'volume-imbalance',
  'ndog',
  'nwog',
  'rejection-block',
  'propulsion-block',
] as const;
export type PdArrayType = (typeof PD_ARRAY_TYPES)[number];

export const PD_ARRAY_STATES = ['fresh', 'tapped', 'mitigated', 'invalidated', 'inverted'] as const;
export type PdArrayState = (typeof PD_ARRAY_STATES)[number];

export interface PdArrayAnnotation extends AnnotationBase<'pd-array'> {
  arrayType: PdArrayType;
  direction: 'bullish' | 'bearish';
  state: PdArrayState;
  zone: PdZone;
  /** 50% level of the array. */
  consequentEncroachment: Price;
  /** How much of the array price has traded through, 0–1. */
  fillFraction: Fraction;
}

// ---- Market structure --------------------------------------------------------------------

export const STRUCTURE_LABELS = ['HH', 'HL', 'LH', 'LL'] as const;
export type StructureLabel = (typeof STRUCTURE_LABELS)[number];

export const STRUCTURE_BREAK_KINDS = ['bos', 'choch', 'mss'] as const;
export type StructureBreakKind = (typeof STRUCTURE_BREAK_KINDS)[number];

export type StructureScope = 'internal' | 'external';
export type SwingTier = 'minor' | 'intermediate' | 'major';

export interface SwingAnnotation extends AnnotationBase<'structure'> {
  structureType: 'swing';
  side: 'high' | 'low';
  label: StructureLabel | null;
  tier: SwingTier;
  scope: StructureScope;
}

export interface StructureBreakAnnotation extends AnnotationBase<'structure'> {
  structureType: 'break';
  breakKind: StructureBreakKind;
  direction: VerticalDirection;
  brokenSwingId: AnnotationId;
  withDisplacement: boolean;
  scope: StructureScope;
}

export interface DealingRangeAnnotation extends AnnotationBase<'structure'> {
  structureType: 'dealing-range';
  high: Price;
  low: Price;
  equilibrium: Price;
  scope: StructureScope;
}

export type StructureAnnotation = SwingAnnotation | StructureBreakAnnotation | DealingRangeAnnotation;

// ---- Events ----------------------------------------------------------------------------

export interface EventClassification {
  class: LiquidityClass;
  hybridSequence: BaseLiquidityClass[] | null;
  confidence: Probability;
  ambiguous: boolean;
}

/** One interaction between price and a liquidity pool, classified by the rulebook. */
export interface InteractionEventAnnotation extends AnnotationBase<'event'> {
  eventType: 'liquidity-interaction';
  poolId: AnnotationId;
  classification: EventClassification | null;
  features: Record<string, number | boolean | null>;
}

export interface DisplacementEventAnnotation extends AnnotationBase<'event'> {
  eventType: 'displacement';
  direction: VerticalDirection;
  bodyAtr: number;
  createdFvgId: AnnotationId | null;
}

export interface NewsEventAnnotation extends AnnotationBase<'event'> {
  eventType: 'news';
  title: string;
  impact: 'low' | 'medium' | 'high';
}

export type EventAnnotation = InteractionEventAnnotation | DisplacementEventAnnotation | NewsEventAnnotation;

// ---- Sessions ----------------------------------------------------------------------------

export interface SessionAnnotation extends AnnotationBase<'session'> {
  sessionId: string;
  windowKind: SessionWindowKind;
  tradingDay: IsoDate;
  high: Price | null;
  low: Price | null;
}

// ---- Recognized models -------------------------------------------------------------------

export const MODEL_IDS = [
  'stop-hunt',
  'false-breakout',
  'failure-auction',
  'engineered-inducement',
  'accumulation-campaign',
  'distribution-campaign',
  'liquidity-cascade',
  'internal-to-external-transfer',
  'external-to-internal-transfer',
  'liquidity-cycling',
  'power-of-three',
  'judas-swing',
  'engineered-reaction-point',
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export interface ModelAnnotation extends AnnotationBase<'model'> {
  modelId: ModelId;
  stepIds: AnnotationId[];
  direction: VerticalDirection;
  confidence: Probability;
}

// ---- Price patterns (Price Action Library) ---------------------------------------------------

/** Candle formations: read on the bars of one timeframe. */
export const CANDLE_FORMATION_IDS = [
  'pin-bar',
  'engulfing',
  'star',
  'inside-bar',
  'outside-bar',
  'doji',
  'candle-range',
  'power-of-three',
] as const;
export type CandleFormationId = (typeof CANDLE_FORMATION_IDS)[number];

/** Chart patterns: read on the swings of one timeframe. */
export const CHART_PATTERN_IDS = [
  'head-and-shoulders',
  'triple-top',
  'triangle',
  'wedge',
  'flag',
  'quasimodo',
  'three-drives',
] as const;
export type ChartPatternId = (typeof CHART_PATTERN_IDS)[number];

export const PRICE_PATTERN_IDS = [...CANDLE_FORMATION_IDS, ...CHART_PATTERN_IDS] as const;
export type PricePatternId = (typeof PRICE_PATTERN_IDS)[number];

/** A labelled point of a pattern: a shoulder, a drive, a mother bar. */
export interface PatternPoint {
  time: UtcMs;
  price: Price;
  label: string;
}

/**
 * A recognised candle formation (geometry: a box around its bars) or chart pattern (geometry: a path through its
 * turning points). Its lines (necklines, trendlines) are separate pool annotations.
 */
export interface PatternAnnotation extends AnnotationBase<'pattern'> {
  patternId: PricePatternId;
  patternFamily: 'candle' | 'chart';
  direction: 'bullish' | 'bearish';
  points: PatternPoint[];
}

// ---- Delivery paths ------------------------------------------------------------------------

export interface PathAnnotation extends AnnotationBase<'path'> {
  pathType: 'delivery-hypothesis' | 'engineered-delivery';
  targetId: AnnotationId | null;
  /** 1 = most likely hypothesis. */
  rank: number;
}

// ---- Notes ----------------------------------------------------------------------------------

export interface NoteAnnotation extends AnnotationBase<'note'> {
  text: string;
}

// ---- Union --------------------------------------------------------------------------------

export type Annotation =
  | PoolAnnotation
  | PdArrayAnnotation
  | StructureAnnotation
  | EventAnnotation
  | SessionAnnotation
  | ModelAnnotation
  | PatternAnnotation
  | PathAnnotation
  | NoteAnnotation;

// ---- Overlay layers (how annotations are grouped on a chart) ----------------------------------

export const OVERLAY_LAYER_IDS = [
  'liquidity',
  'heatmap',
  'pd-arrays',
  'structure',
  'sessions',
  'events',
  'models',
  'patterns',
  'delivery-path',
  'mtf',
  'ground-truth',
  'drawings',
  'notes',
] as const;
export type OverlayLayerId = (typeof OVERLAY_LAYER_IDS)[number];
