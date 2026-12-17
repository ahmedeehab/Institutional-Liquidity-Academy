/**
 * Scenario recipes, condition overlays and archetype modifiers (authored content).
 *
 * One example cell = base recipe + condition overlay + archetype modifier + seed (Blueprint §8).
 */

import type {
  AnnotationKind,
  AtrMultiple,
  BaseLiquidityClass,
  ClockTime,
  ConceptId,
  ExampleArchetype,
  Fraction,
  InstrumentProfileId,
  InstrumentSymbol,
  LiquidityClass,
  LiquidityPoolType,
  LiquiditySide,
  LiquidityTier,
  MarketCondition,
  NewsImpact,
  NumericRange,
  PdArrayType,
  PdZone,
  RecipeId,
  SessionProfileId,
  TimeframeId,
  VerticalDirection,
} from '../core';

// ---- Regimes ------------------------------------------------------------------------------

export const REGIMES = ['trend-up', 'trend-down', 'range', 'compression', 'expansion', 'crisis'] as const;
export type Regime = (typeof REGIMES)[number];

export interface RegimeSegment {
  regime: Regime;
  timeframe: TimeframeId;
  bars: number;
  /** Mean move per bar in ATR; regime default when null. */
  driftAtrPerBar: AtrMultiple | null;
  volatilityMultiplier: number | null;
}

export interface ScenarioHorizon {
  contextTimeframe: TimeframeId;
  contextBars: number;
  /** Usually "M1": every higher timeframe is bridged down to it inside the focus window. */
  focusTimeframe: TimeframeId;
  focusBars: number;
  focusPlacement: 'end' | 'middle';
}

// ---- Event anchors and targets ------------------------------------------------------------

export type EventAnchor =
  | { type: 'session'; sessionId: string; offsetMinutes: number; dayOffset: number }
  | { type: 'clock'; time: ClockTime; dayOffset: number }
  | { type: 'after-event'; eventId: string; bars: number; timeframe: TimeframeId }
  | { type: 'focus-bar'; index: number };

export type LiquidityTargetRef =
  /**
   * Liquidity built by an earlier event in the same recipe. `id.high` / `id.low` pick a side; other suffixes pick a
   * pool by role (`id.neckline`, `id.upper`, `id.lower`, `id.line`).
   */
  | { type: 'event-output'; eventId: string }
  /** A minor pool formed on the spot just beyond price (a fresh short-term high or low), then taken. */
  | { type: 'fresh'; side: LiquiditySide }
  | { type: 'pool'; poolType: LiquidityPoolType; timeframe: TimeframeId; which: 'nearest' | 'oldest' | 'strongest' }
  | { type: 'pd-array'; arrayType: PdArrayType; timeframe: TimeframeId; which: 'nearest' | 'most-recent' };

export const LIQUIDITY_BUILD_PATTERNS = [
  'equal-highs',
  'equal-lows',
  'double-top',
  'double-bottom',
  'range',
  'consolidation',
  'trendline',
  'channel',
  'session-extreme',
  'swing-high',
  'swing-low',
  // Candle formations that build liquidity (Price Action Library)
  'candle-range',
  'inside-bar',
  'doji',
  // Chart patterns
  'head-and-shoulders',
  'triple-top',
  'triangle',
  'wedge',
  'flag',
  'quasimodo',
  'three-drives',
] as const;
export type LiquidityBuildPattern = (typeof LIQUIDITY_BUILD_PATTERNS)[number];

/** Build patterns that draw a chart pattern; their `side` is the side of the liquidity the pattern rests on. */
export const CHART_PATTERN_BUILDS = [
  'head-and-shoulders',
  'triple-top',
  'triangle',
  'wedge',
  'flag',
  'quasimodo',
  'three-drives',
] as const;

/** Candle shapes a take can be drawn as: the take's bars form the named formation. */
export const TAKE_CANDLE_SHAPES = ['pin-bar', 'engulfing', 'star', 'outside-bar', 'power-of-three'] as const;
export type TakeCandleShape = (typeof TAKE_CANDLE_SHAPES)[number];

export const RETRACE_TARGETS = [
  'fvg',
  'ifvg',
  'order-block',
  'breaker',
  'mitigation-block',
  'ote',
  'equilibrium',
  'bpr',
  'volume-imbalance',
  'ndog',
  'rejection-block',
  'propulsion-block',
] as const;
export type RetraceTarget = (typeof RETRACE_TARGETS)[number];

/** Points of interest a take can run into (Inducement Library): the zone the sweep's wick reaches and taps. */
export const POI_TARGETS = ['order-block', 'fvg', 'breaker', 'ote', 'any'] as const;
export type PoiTarget = (typeof POI_TARGETS)[number];

// ---- Engineered events ------------------------------------------------------------------------

interface EventSpecBase {
  id: string;
  anchor: EventAnchor;
  timeframe: TimeframeId;
  label: string | null;
}

/** Deliberately build a pool of resting orders. */
export interface BuildLiquidityEvent extends EventSpecBase {
  type: 'build-liquidity';
  pattern: LiquidityBuildPattern;
  side: LiquiditySide;
  tier: LiquidityTier;
  zone: PdZone | null;
  touches: number;
  toleranceAtr: AtrMultiple;
  durationBars: number;
  /** Mark the pool as the inducement (IDM): labelled as such on the chart and in the narrative. */
  inducement: boolean;
  /** Distance of an internal swing or equal level from price, in ATR (default 0.8–1.5). */
  offsetAtr: NumericRange | null;
  /** Place an internal swing or equal level just in front of the nearest zone of this kind (the POI it guards). */
  frontOf: PoiTarget | null;
}

/** Take a pool and resolve the interaction as a given class (or hybrid sequence). */
export interface TakeLiquidityEvent extends EventSpecBase {
  type: 'take-liquidity';
  target: LiquidityTargetRef;
  resolution: LiquidityClass;
  hybridSequence: BaseLiquidityClass[] | null;
  penetrationAtr: NumericRange;
  closesBeyond: NumericRange;
  resolveWithinBars: number;
  /** Draw the take's bars as this candle formation (sweeps and sweep → breakout hybrids). */
  candle: TakeCandleShape | null;
  /** Leave a rejection block: the swept candle's wick beyond its body becomes a PD array. */
  rejectionBlock: boolean;
  /** Reclaims: both legs are impulsive and leave fair value gaps (their overlap is a balanced price range). */
  imbalance: boolean;
  /** Sweeps and grabs: the wick runs on into the nearest untapped zone beyond the pool and taps it (the POI). */
  poi: PoiTarget | null;
}

export interface DisplacementEvent extends EventSpecBase {
  type: 'displacement';
  direction: VerticalDirection;
  strengthAtr: AtrMultiple;
  candles: number;
  leaveFvg: boolean;
  breakStructure: 'none' | 'internal' | 'external';
  /** Open each candle a little beyond the previous close, leaving volume imbalances between bodies. */
  volumeImbalance: boolean;
}

export interface RetraceEvent extends EventSpecBase {
  type: 'retrace';
  into: RetraceTarget;
  /** Depth into the target, 0–1 (0.5 = consequent encroachment). */
  depth: Fraction;
  respect: boolean;
  /** The candle that taps the array becomes a propulsion block (a block inside a block). */
  propulsion: boolean;
  /**
   * A decoy point of interest: the zone is tapped, reacts briefly and is then traded through and closed beyond. The
   * setup does not fail; the next retrace or take looks for the next zone.
   */
  decoy: boolean;
  /** Entry Models: trade only the part of the zone that overlaps a fair value gap (a breaker and FVG make a unicorn). */
  overlap: 'fvg' | null;
  /** Entry Models: where the plan's limit entry sits in the zone (default: CE for gaps and OTE, 30% in otherwise). */
  entryAt: 'edge' | 'ce' | 'deep' | null;
  /**
   * A+ Trade Models: trade the first array of the type that the last displacement left (the first presented gap),
   * not the most recent one. Null keeps the most recent.
   */
  pick: 'first' | null;
}

export interface DeliverEvent extends EventSpecBase {
  type: 'deliver';
  target: LiquidityTargetRef;
  bars: number;
  /** Path efficiency 0–1: 1 is a straight line, lower adds pullbacks. */
  efficiency: Fraction;
}

export interface InducementEvent extends EventSpecBase {
  type: 'inducement';
  count: number;
  side: LiquiditySide;
  nearArray: PdArrayType | null;
}

export interface ConsolidateEvent extends EventSpecBase {
  type: 'consolidate';
  bars: number;
  heightAtr: AtrMultiple;
}

export interface DivergenceEvent extends EventSpecBase {
  type: 'smt-divergence';
  extreme: 'high' | 'low';
  /** Which instrument makes the new extreme. */
  leader: 'primary' | 'correlated';
}

/** The market reopens away from the last close (the daily reopen at 18:00 New York): a new day opening gap. */
export interface OpeningGapEvent extends EventSpecBase {
  type: 'opening-gap';
  direction: VerticalDirection;
  sizeAtr: AtrMultiple;
}

export type EngineeredEventSpec =
  | BuildLiquidityEvent
  | TakeLiquidityEvent
  | DisplacementEvent
  | RetraceEvent
  | DeliverEvent
  | InducementEvent
  | ConsolidateEvent
  | DivergenceEvent
  | OpeningGapEvent;

export type EngineeredEventType = EngineeredEventSpec['type'];

// ---- News, correlation, constraints ---------------------------------------------------------------

export interface NewsEventSpec {
  id: string;
  anchor: EventAnchor;
  title: string;
  impact: NewsImpact;
  jumpAtr: AtrMultiple;
  /** Trade both sides of the jump before resolving. */
  whipsaw: boolean;
  spreadMultiplier: number;
  volatilityHalfLifeBars: number;
}

export interface CorrelatedInstrumentSpec {
  symbol: InstrumentSymbol;
  correlation: number;
  volatilityRatio: number;
}

export type ScenarioConstraint =
  | { type: 'equal-levels'; eventId: string; toleranceAtr: AtrMultiple }
  | { type: 'closes-inside'; eventId: string; timeframe: TimeframeId }
  | { type: 'max-penetration'; eventId: string; maxAtr: AtrMultiple }
  | { type: 'leaves-fvg'; eventId: string; timeframe: TimeframeId }
  | { type: 'reaches-target'; eventId: string; withinBars: number }
  | { type: 'condition-holds'; condition: MarketCondition; window: 'context' | 'focus' };

// ---- Recipe ---------------------------------------------------------------------------------------

export const RECIPE_ORIENTATIONS = ['fixed', 'follow-condition'] as const;
/**
 * fixed: the recipe always plays out as authored (side-specific concepts such as buy-side liquidity);
 * follow-condition: mirrored so the setup goes with a bull or bear condition, or either way at random.
 */
export type RecipeOrientation = (typeof RECIPE_ORIENTATIONS)[number];

export interface ScenarioRecipe {
  id: RecipeId;
  title: string;
  version: number;
  description: string | null;
  conceptIds: ConceptId[];
  orientation: RecipeOrientation;
  instrumentProfile: InstrumentProfileId;
  horizon: ScenarioHorizon;
  regimeScript: RegimeSegment[];
  sessionProfileId: SessionProfileId;
  events: EngineeredEventSpec[];
  news: NewsEventSpec[];
  correlated: CorrelatedInstrumentSpec | null;
  constraints: ScenarioConstraint[];
  /** Ground-truth annotation kinds to emit. */
  labels: AnnotationKind[];
  /**
   * Structure mode (Price Action Library): every leg's turning point becomes a labelled swing (HH, HL, LH, LL),
   * breakout takes of swings record structure breaks, and the dealing range is drawn with its equilibrium.
   */
  structure: boolean;
  /**
   * A+ Trade Models: the daily history trends with (or against) the setup's direction over its last days, so the
   * higher-timeframe bias is part of the example. Null leaves the daily history as it was.
   */
  htf: 'with' | 'against' | null;
}

/** Parameters one market condition applies to any recipe. */
export interface ConditionOverlay {
  condition: MarketCondition;
  regimeWeights: Partial<Record<Regime, number>>;
  volatility: { multiplier: number; clustering: Fraction; atrPercentile: NumericRange | null };
  trendEfficiency: NumericRange | null;
  news: NewsEventSpec[];
  /** Sessions where activity concentrates. */
  sessionEmphasis: string[];
  correlation: { correlation: number; injectDivergence: boolean } | null;
  gapsPerDay: number;
  spreadMultiplier: number;
}

/** Turns a clean recipe into one of the nine example archetypes. */
export interface ArchetypeModifier {
  archetype: ExampleArchetype;
  noise: { wickMultiplier: number; bodyJitterAtr: AtrMultiple };
  extraInducements: number;
  extraLiquidityTargets: number;
  failConfirmation: boolean;
  trapOppositeSide: boolean;
  overlappingZones: boolean;
  /** Timeframes the narrative spans. */
  timeframeDepth: number;
}
