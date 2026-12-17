/**
 * Event realization (Blueprint §14.1, steps 5–8 and 11): turns a resolved recipe into 1-minute bars,
 * one engineered event at a time, and records what actually happened for the ground truth.
 *
 * Every event works on its own timeframe: sizes are in that timeframe's ATR, candles align to its
 * bar boundaries and classifications are judged on its closes, so a 15M sweep may well show 1M
 * closes beyond the level — the multi-timeframe conflict the lessons teach.
 */

import type {
  BaseLiquidityClass,
  LiquidityClass,
  LiquidityPoolType,
  LiquiditySide,
  LiquidityTier,
  PdArrayType,
  PdZone,
  PoolState,
  PricePatternId,
  Prng,
  StructureBreakKind,
  StructureScope,
  SwingTier,
  TimeframeId,
  VerticalDirection,
} from '../core';
import { findFvgs } from './bars';
import { type PathBuilder, tfMinutes, type StepOptions } from './builder';
import type {
  ArchetypeModifier,
  BuildLiquidityEvent,
  ConsolidateEvent,
  DeliverEvent,
  DisplacementEvent,
  DivergenceEvent,
  EngineeredEventSpec,
  EngineeredEventType,
  InducementEvent,
  LiquidityTargetRef,
  NewsEventSpec,
  OpeningGapEvent,
  PoiTarget,
  RetraceEvent,
  TakeLiquidityEvent,
} from './recipe';
import { DAY_MINUTES, inWindow, nyMinuteOfDay, DEFAULT_SESSION_PROFILE } from './session-clock';
import { higherTimeframe } from './transform';

// ---- Realized records ---------------------------------------------------------------------------

export interface RealizedPool {
  id: string;
  specId: string | null;
  poolType: LiquidityPoolType;
  side: LiquiditySide;
  tier: LiquidityTier;
  zone: PdZone;
  level: number;
  /** Sloped pools (trendlines, channels): price at `fromIndex` and change per 1-minute bar. */
  line: { fromIndex: number; fromPrice: number; slope: number } | null;
  timeframe: TimeframeId;
  touches: number[];
  formedAt: number;
  confirmedAt: number;
  state: PoolState;
  takenAt: number | null;
  engineered: boolean;
  minor: boolean;
  /** Role inside a pattern, for `id.role` targets: neckline, upper, lower, line, flat. */
  role?: string;
  /** Built as the inducement (IDM) a recipe names: labelled as such (Inducement Library). */
  inducement?: boolean;
}

/** A candle formation or chart pattern the realizer drew (Price Action Library). */
export interface RealizedPattern {
  id: string;
  specId: string;
  patternId: PricePatternId;
  family: 'candle' | 'chart';
  direction: 'bullish' | 'bearish';
  timeframe: TimeframeId;
  /** Labelled points (1-minute bar index and price). */
  points: { index: number; price: number; label: string }[];
  /** Candle formations: the first 1-minute bar of each of the formation's candles, in order. */
  bars: number[];
  /** Last 1-minute bar the pattern covers (exclusive) and when it became knowable. */
  endIndex: number;
  confirmedAt: number;
  /** The pool the pattern resolves through, when the resolution is a later take (neckline, flat side). */
  resolvePoolId: string | null;
}

/**
 * What a zone is. `array` is a PD array (its `arrayType` says which). Ranges, consolidations and the OTE and
 * equilibrium bands of a leg are zones too, for drawing and for retraces, but they are not arrays: their
 * `arrayType` is a placeholder and must not be read.
 */
export type ZoneRole = 'array' | 'range' | 'consolidation' | 'ote' | 'equilibrium';

export interface RealizedZone {
  id: string;
  specId: string | null;
  role: ZoneRole;
  arrayType: PdArrayType;
  direction: 'bullish' | 'bearish';
  top: number;
  bottom: number;
  timeframe: TimeframeId;
  formedAt: number;
  confirmedAt: number;
  tappedAt: number | null;
  mitigatedAt: number | null;
  invalidatedAt: number | null;
  /** Deepest fill reached, 0–1. */
  fill: number;
  /** Inducement Library: the point of interest a take ran into, or a decoy POI that was traded through. */
  poi?: 'poi' | 'decoy';
  /** Entry Models: the zone is the overlap of its array with a fair value gap (a breaker and FVG make a unicorn). */
  overlap?: 'fvg';
}

/** A new zone: not yet tapped, mitigated or invalidated, and unfilled. */
function freshZone(fields: Omit<RealizedZone, 'tappedAt' | 'mitigatedAt' | 'invalidatedAt' | 'fill'>): RealizedZone {
  return { ...fields, tappedAt: null, mitigatedAt: null, invalidatedAt: null, fill: 0 };
}

export interface RealizedSwing {
  id: string;
  side: 'high' | 'low';
  price: number;
  index: number;
  tier: SwingTier;
  scope: StructureScope;
  timeframe: TimeframeId;
}

export interface RealizedBreak {
  id: string;
  specId: string;
  kind: StructureBreakKind;
  direction: VerticalDirection;
  level: number;
  swingId: string;
  index: number;
  withDisplacement: boolean;
  scope: StructureScope;
  timeframe: TimeframeId;
}

export interface RealizedInteraction {
  id: string;
  specId: string;
  poolId: string;
  resolution: LiquidityClass;
  hybridSequence: BaseLiquidityClass[] | null;
  startIndex: number;
  extremeIndex: number;
  extremePrice: number;
  endIndex: number;
  timeframe: TimeframeId;
  /** True when this interaction is the recipe's main take and the archetype makes it fail. */
  failed: boolean;
  /** For a trap: the move that lured traders the wrong way. */
  trap: boolean;
}

export interface RealizedDisplacement {
  id: string;
  specId: string;
  direction: VerticalDirection;
  startIndex: number;
  endIndex: number;
  timeframe: TimeframeId;
  moveAtr: number;
  zoneIds: string[];
  breakId: string | null;
}

export interface RealizedEvent {
  specId: string;
  type: EngineeredEventType | 'context' | 'aftermath';
  label: string | null;
  timeframe: TimeframeId;
  startIndex: number;
  endIndex: number;
  refs: string[];
  resolution: LiquidityClass | null;
  detail: Record<string, string | number | boolean | null>;
}

export interface RealizedNews {
  id: string;
  title: string;
  impact: 'low' | 'medium' | 'high';
  index: number;
}

export interface TradePlan {
  direction: 'long' | 'short';
  entry: number;
  stop: number;
  target: number;
  entryIndex: number;
  exitIndex: number | null;
  outcome: 'target' | 'stop' | 'open';
}

export interface SmtMark {
  interactionId: string;
  extreme: 'high' | 'low';
  leader: 'primary' | 'correlated';
}

export interface Realization {
  pools: RealizedPool[];
  zones: RealizedZone[];
  swings: RealizedSwing[];
  breaks: RealizedBreak[];
  interactions: RealizedInteraction[];
  displacements: RealizedDisplacement[];
  events: RealizedEvent[];
  news: RealizedNews[];
  plan: TradePlan | null;
  smt: SmtMark | null;
  focus: { from: number; to: number };
  mainInteractionId: string | null;
  dealingRange: { high: number; low: number } | null;
  patterns: RealizedPattern[];
  /** Structure mode: label swings and draw the dealing range (Price Action Library recipes). */
  structure: boolean;
  /** Opening gaps: the bar that opened away from the previous close, and the gap's size. */
  gaps: { index: number; from: number; to: number; zoneId: string }[];
}

// ---- Settings ----------------------------------------------------------------------------------------

export interface ContextPlan {
  /** Drift of the run-up before the events, in main-timeframe ATR per main-timeframe bar. */
  driftAtrPerBar: number;
  meanReversion: boolean;
  volRamp: 'none' | 'compression' | 'expansion' | 'crisis';
  gapsPerDay: number;
  whipsaw: boolean;
}

export interface RealizeSettings {
  builder: PathBuilder;
  prng: Prng;
  events: EngineeredEventSpec[];
  news: NewsEventSpec[];
  mainTakeId: string | null;
  mainTimeframe: TimeframeId;
  atr: (timeframe: TimeframeId) => number;
  context: ContextPlan;
  modifier: ArchetypeModifier;
  fvgMinGapAtr: number;
  /** The direction the main take should resolve toward; drives the context's dealing range. */
  setupDirection: 'bullish' | 'bearish';
  /** Structure mode (recipe.structure): breakouts of swings record structure breaks. */
  structure: boolean;
}

const DISPLACEMENT_WEIGHTS: Record<number, number[]> = {
  1: [1],
  2: [0.45, 0.55],
  3: [0.3, 0.42, 0.28],
  4: [0.2, 0.3, 0.3, 0.2],
  5: [0.15, 0.22, 0.26, 0.22, 0.15],
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A trendline closer than this (in main-timeframe ATR) to a flat guard on the other side makes it give way. */
const SQUEEZE_GAP_ATR = 0.5;

// ---- Realizer ------------------------------------------------------------------------------------------

class Realizer {
  readonly b: PathBuilder;
  readonly r: Prng;
  readonly s: RealizeSettings;
  pools: RealizedPool[] = [];
  zones: RealizedZone[] = [];
  swings: RealizedSwing[] = [];
  breaks: RealizedBreak[] = [];
  interactions: RealizedInteraction[] = [];
  displacements: RealizedDisplacement[] = [];
  events: RealizedEvent[] = [];
  news: RealizedNews[] = [];
  plan: TradePlan | null = null;
  patterns: RealizedPattern[] = [];
  gaps: Realization['gaps'] = [];
  /** Direction of the last decisive leg (displacement or breakout), for telling BOS from CHoCH. */
  trend: VerticalDirection | null = null;
  smt: SmtMark | null = null;
  dealingRange: { high: number; low: number; highId: string; lowId: string } | null = null;
  mainInteractionId: string | null = null;
  focusFrom = 0;
  /** Current directional bias after the last decisive event. */
  bias: VerticalDirection | null = null;
  private counter = 0;
  private pendingNews: NewsEventSpec[];
  private lastTakeExtreme: { price: number; side: LiquiditySide; poolId: string } | null = null;
  /** Pools whose guard gave way to a trendline and that price has not traded through yet. */
  private yieldedPools: { pool: RealizedPool; from: number }[] = [];
  /** Bar the current event is anchored to (session or clock anchors), if any. */
  private anchorIndex: number | null = null;

  constructor(settings: RealizeSettings) {
    this.s = settings;
    this.b = settings.builder;
    this.r = settings.prng;
    this.pendingNews = [...settings.news];
    this.b.squeezeGap = SQUEEZE_GAP_ATR * this.atr(settings.mainTimeframe);
  }

  // ---- helpers ----

  id(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }

  atr(timeframe: TimeframeId): number {
    return this.s.atr(timeframe);
  }

  u(min: number, max: number): number {
    return this.r.uniform(min, max);
  }

  bars(count: number, timeframe: TimeframeId): number {
    return Math.max(1, Math.round(count * tfMinutes(timeframe)));
  }

  /** Writes bars until `timeframe` starts a new bar, drifting gently. */
  align(timeframe: TimeframeId, options: StepOptions = {}) {
    const next = this.b.nextBoundary(this.b.index, timeframe);
    if (next > this.b.index) this.b.walk(next - this.b.index, 0, { volScale: 0.6, ...options });
  }

  /** Walks until `index`, staying near the current price. */
  waitUntil(index: number, options: StepOptions = {}) {
    if (index <= this.b.index) return;
    const center = this.b.price;
    this.b.walk(index - this.b.index, 0, { volScale: 0.8, ...options, meanReversion: { center, kappa: 0.004 } });
  }

  extremes(from: number, to: number) {
    return this.b.extremes(from, Math.max(from + 1, to));
  }

  bound(side: LiquiditySide, value: number): StepOptions {
    return side === 'buy-side' ? { ceiling: value } : { floor: value };
  }

  pin(side: LiquiditySide, index: number, price: number) {
    if (side === 'buy-side') this.b.pinHigh(index, price);
    else this.b.pinLow(index, price);
  }

  guard(id: string, side: LiquiditySide, level: number) {
    this.b.setGuard(id, side === 'buy-side' ? { ceiling: level, floor: null } : { ceiling: null, floor: level });
  }

  /** +1 when "beyond" the pool is above (buy-side), −1 when below. */
  sign(side: LiquiditySide): 1 | -1 {
    return side === 'buy-side' ? 1 : -1;
  }

  levelAt(pool: RealizedPool, index: number): number {
    return pool.line ? pool.line.fromPrice + pool.line.slope * (index - pool.line.fromIndex) : pool.level;
  }

  addPool(pool: Omit<RealizedPool, 'id'>): RealizedPool {
    const record = { ...pool, id: this.id('pool') };
    this.pools.push(record);
    return record;
  }

  addSwing(
    side: 'high' | 'low',
    price: number,
    index: number,
    tier: SwingTier,
    scope: StructureScope,
    timeframe: TimeframeId,
  ) {
    const swing = { id: this.id('swing'), side, price, index, tier, scope, timeframe };
    this.swings.push(swing);
    return swing;
  }

  zoneOf(price: number): PdZone {
    if (!this.dealingRange) return 'equilibrium';
    const { high, low } = this.dealingRange;
    const position = (price - low) / Math.max(high - low, 1e-12);
    return position > 0.55 ? 'premium' : position < 0.45 ? 'discount' : 'equilibrium';
  }

  record(event: Omit<RealizedEvent, 'endIndex'> & { endIndex?: number }) {
    this.events.push({ ...event, endIndex: event.endIndex ?? this.b.index });
  }

  /** Applies pending news whose time has come (scenario-level news without an anchored take). */
  private applyVolRamp(progress: number) {
    const ramp = this.s.context.volRamp;
    if (ramp === 'compression') this.b.volMultiplier = clamp(1.15 - 0.75 * progress, 0.45, 1.2);
    else if (ramp === 'expansion') this.b.volMultiplier = clamp(0.8 + 0.6 * progress, 0.8, 1.6);
  }

  // ---- context --------------------------------------------------------------------------------------------

  context() {
    const tf = this.s.mainTimeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const start = this.b.index;
    const warm = clamp(n * 150, 1440, 5 * DAY_MINUTES);
    const drift = (this.s.context.driftAtrPerBar * a) / n;
    if (this.s.context.volRamp === 'compression') this.b.volMultiplier = 1.15;
    if (this.s.context.volRamp === 'expansion') this.b.volMultiplier = 0.8;
    this.b.walk(warm, drift, {
      volScale: this.s.context.whipsaw ? 1.25 : 1,
      meanReversion: this.s.context.meanReversion ? { center: this.b.price, kappa: 0.0015 } : null,
    });

    const firstBuild = this.s.events.find((event): event is BuildLiquidityEvent => event.type === 'build-liquidity');
    const approachFrom: 'below' | 'above' = firstBuild
      ? firstBuild.side === 'buy-side'
        ? 'below'
        : 'above'
      : this.s.setupDirection === 'bearish'
        ? 'below'
        : 'above';
    const height = this.u(5.5, 8.5) * a;
    const leg = (atrs: number) => Math.max(n * 3, Math.round(atrs * n * this.u(1.7, 2.6)));
    const extraTargets = this.s.modifier.extraLiquidityTargets;

    const touchExtreme = (side: LiquiditySide, level: number) => {
      const s = this.sign(side);
      this.b.bridge(leg(Math.abs(level - this.b.price) / a + 0.5), level - s * this.u(0.05, 0.2) * a);
      const index = this.b.bridge(1, level - s * this.u(0.15, 0.4) * a, this.bound(side, level)) - 1;
      this.pin(side, index, level);
      return index;
    };

    let highIndex: number;
    let lowIndex: number;
    let high: number;
    let low: number;
    if (approachFrom === 'below') {
      high = this.b.price + this.u(0.8, 2) * a;
      highIndex = touchExtreme('buy-side', high);
      this.guard('range-high', 'buy-side', high);
      low = high - height;
      lowIndex = touchExtreme('sell-side', low);
      this.guard('range-low', 'sell-side', low);
    } else {
      low = this.b.price - this.u(0.8, 2) * a;
      lowIndex = touchExtreme('sell-side', low);
      this.guard('range-low', 'sell-side', low);
      high = low + height;
      highIndex = touchExtreme('buy-side', high);
      this.guard('range-high', 'buy-side', high);
    }
    const highPool = this.addPool({
      specId: null,
      poolType: 'swing-high',
      side: 'buy-side',
      tier: 'external',
      zone: 'premium',
      level: high,
      line: null,
      timeframe: tf,
      touches: [highIndex],
      formedAt: highIndex,
      confirmedAt: highIndex + 3 * n,
      state: 'resting',
      takenAt: null,
      engineered: false,
      minor: false,
    });
    const lowPool = this.addPool({
      specId: null,
      poolType: 'swing-low',
      side: 'sell-side',
      tier: 'external',
      zone: 'discount',
      level: low,
      line: null,
      timeframe: tf,
      touches: [lowIndex],
      formedAt: lowIndex,
      confirmedAt: lowIndex + 3 * n,
      state: 'resting',
      takenAt: null,
      engineered: false,
      minor: false,
    });
    this.b.clearGuard('range-high');
    this.b.clearGuard('range-low');
    this.guard(highPool.id, 'buy-side', high);
    this.guard(lowPool.id, 'sell-side', low);
    this.addSwing('high', high, highIndex, 'major', 'external', tf);
    this.addSwing('low', low, lowIndex, 'major', 'external', tf);
    this.dealingRange = { high, low, highId: highPool.id, lowId: lowPool.id };

    // Where the events start: premium or discount of the dealing range, or next to the external pool.
    let startLevel = low + height * 0.5;
    if (firstBuild) {
      if (firstBuild.tier === 'external') {
        startLevel = firstBuild.side === 'buy-side' ? high - this.u(1, 1.6) * a : low + this.u(1, 1.6) * a;
      } else if (firstBuild.zone === 'premium') startLevel = low + height * this.u(0.6, 0.7);
      else if (firstBuild.zone === 'discount') startLevel = low + height * this.u(0.3, 0.4);
    }
    // Multi-liquidity: stair-step swings on the way, each a pool the delivery will take later.
    const towardStart = startLevel > this.b.price ? 1 : -1;
    for (let step = 0; step < extraTargets; step++) {
      const distance = Math.abs(startLevel - this.b.price);
      const swingLevel = this.b.price + towardStart * distance * this.u(0.35, 0.5);
      this.b.bridge(leg(distance / a / 2), swingLevel + towardStart * this.u(0.6, 1) * a);
      const side: LiquiditySide = towardStart > 0 ? 'sell-side' : 'buy-side';
      const index = this.b.bridge(leg(0.8), swingLevel, this.bound(side, swingLevel)) - 1;
      this.pin(side, index, swingLevel);
      const pool = this.addPool({
        specId: null,
        poolType: towardStart > 0 ? 'swing-low' : 'swing-high',
        side,
        tier: 'internal',
        zone: this.zoneOf(swingLevel),
        level: swingLevel,
        line: null,
        timeframe: tf,
        touches: [index],
        formedAt: index,
        confirmedAt: index + 3 * n,
        state: 'resting',
        takenAt: null,
        engineered: false,
        minor: false,
      });
      this.guard(pool.id, side, swingLevel);
      this.addSwing(towardStart > 0 ? 'low' : 'high', swingLevel, index, 'intermediate', 'internal', tf);
    }
    this.b.bridge(leg(Math.abs(startLevel - this.b.price) / a), startLevel);
    this.record({
      specId: 'context',
      type: 'context',
      label: null,
      timeframe: tf,
      startIndex: start,
      refs: [highPool.id, lowPool.id],
      resolution: null,
      detail: { high, low },
    });
    this.focusFrom = this.b.index;
  }

  private maybeGap() {
    const perMinute = this.s.context.gapsPerDay / DAY_MINUTES;
    if (perMinute > 0 && this.r.next() < perMinute * 30) {
      const size = this.u(0.4, 1.2) * this.atr('M5') * (this.r.next() < 0.5 ? -1 : 1);
      const bounds = this.b.bounds();
      const next = this.b.price + size;
      if ((bounds.ceiling === null || next < bounds.ceiling) && (bounds.floor === null || next > bounds.floor))
        this.b.gap(size);
    }
  }

  // ---- dispatch ------------------------------------------------------------------------------------------------

  run(event: EngineeredEventSpec, position: number, total: number) {
    this.applyVolRamp(position / Math.max(1, total));
    if (this.s.context.volRamp === 'crisis' || this.s.context.gapsPerDay > 0) this.maybeGap();
    this.honorAnchor(event);
    this.dispatch(event);
    this.settleYielded();
  }

  private dispatch(event: EngineeredEventSpec) {
    switch (event.type) {
      case 'build-liquidity':
        this.build(event);
        return;
      case 'inducement':
        this.inducement(event);
        return;
      case 'take-liquidity':
        this.take(event);
        return;
      case 'displacement':
        this.displacement(event);
        return;
      case 'retrace':
        this.retrace(event);
        return;
      case 'deliver':
        this.deliver(event);
        return;
      case 'consolidate':
        this.consolidate(event);
        return;
      case 'smt-divergence':
        this.divergence(event);
        return;
      case 'opening-gap':
        this.openingGap(event);
        return;
    }
  }

  /**
   * Pools whose guard gave way to a converging trendline (PathBuilder.yieldSqueezed) are broken
   * where price first trades through them; until then they stay resting.
   */
  settleYielded() {
    for (const entry of this.b.yielded.splice(0)) {
      const pool = this.pools.find((candidate) => candidate.id === entry.id && candidate.state === 'resting');
      if (pool) this.yieldedPools.push({ pool, from: entry.index });
    }
    this.yieldedPools = this.yieldedPools.filter((entry) => {
      if (entry.pool.state !== 'resting') return false;
      const s = this.sign(entry.pool.side);
      for (let index = entry.from; index < this.b.index; index++) {
        const extreme = s > 0 ? this.b.high[index]! : this.b.low[index]!;
        if (s * (extreme - this.levelAt(entry.pool, index)) > 0) {
          entry.pool.state = 'broken';
          entry.pool.takenAt = index;
          return false;
        }
      }
      entry.from = this.b.index;
      return true;
    });
  }

  /** Session and clock anchors: wait (near the current price) until the anchored time. */
  private honorAnchor(event: EngineeredEventSpec) {
    const anchor = event.anchor;
    this.anchorIndex = null;
    if (anchor.type === 'after-event') {
      if (anchor.bars > 0) this.waitUntil(this.b.index + this.bars(anchor.bars, anchor.timeframe));
      return;
    }
    if (anchor.type === 'focus-bar') return;
    const approach = event.type === 'take-liquidity' ? this.bars(this.u(3, 6), event.timeframe) : 0;
    let hour: number;
    let minute: number;
    if (anchor.type === 'clock') {
      hour = anchor.time.hour;
      minute = anchor.time.minute;
    } else {
      const window = DEFAULT_SESSION_PROFILE.windows.find((candidate) => candidate.id === anchor.sessionId);
      const transition = DEFAULT_SESSION_PROFILE.transitions.find((candidate) => candidate.id === anchor.sessionId);
      const from = window?.window.start ?? transition?.window.start ?? { hour: 9, minute: 30 };
      const total = from.hour * 60 + from.minute + anchor.offsetMinutes;
      hour = Math.floor((((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES) / 60);
      minute = (((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES) % 60;
    }
    let target = this.b.nextClockIndex(this.b.index + approach, hour, minute);
    for (let day = 0; day < anchor.dayOffset; day++) target = this.b.nextClockIndex(target + 1, hour, minute);
    this.waitUntil(target - approach);
    this.anchorIndex = target;
  }

  // ---- build-liquidity ------------------------------------------------------------------------------------

  private build(event: BuildLiquidityEvent) {
    const start = this.b.index;
    let refs: string[] = [];
    switch (event.pattern) {
      case 'equal-highs':
      case 'double-top':
      case 'swing-high':
        refs = [this.buildExtreme(event, 'buy-side').id];
        break;
      case 'equal-lows':
      case 'double-bottom':
      case 'swing-low':
        refs = [this.buildExtreme(event, 'sell-side').id];
        break;
      case 'range':
      case 'consolidation':
        refs = this.buildRange(event);
        break;
      case 'trendline':
        refs = [this.buildTrendline(event).id];
        break;
      case 'channel':
        refs = this.buildChannel(event);
        break;
      case 'session-extreme':
        refs = this.buildSession(event);
        break;
      case 'candle-range':
      case 'inside-bar':
      case 'doji':
        refs = this.buildCandle(event);
        break;
      case 'head-and-shoulders':
        refs = this.buildHeadAndShoulders(event);
        break;
      case 'triple-top':
        refs = this.buildTripleTop(event);
        break;
      case 'triangle':
        refs = this.buildTriangle(event);
        break;
      case 'wedge':
        refs = this.buildWedge(event);
        break;
      case 'flag':
        refs = this.buildFlag(event);
        break;
      case 'quasimodo':
        refs = this.buildQuasimodo(event);
        break;
      case 'three-drives':
        refs = this.buildThreeDrives(event);
        break;
    }
    // The inducement is the pool on the build's own side (a session or range build also makes the other side).
    if (event.inducement) {
      const pool = this.pools.find((candidate) => candidate.id === refs[0]);
      if (pool) pool.inducement = true;
    }
    this.record({
      specId: event.id,
      type: 'build-liquidity',
      label: event.label,
      timeframe: event.timeframe,
      startIndex: start,
      refs,
      resolution: null,
      detail: { pattern: event.pattern, side: event.side, tier: event.tier, touches: event.touches },
    });
  }

  private buildExtreme(event: BuildLiquidityEvent, side: LiquiditySide): RealizedPool {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(side);
    const touches =
      event.pattern === 'double-top' || event.pattern === 'double-bottom'
        ? 2
        : event.pattern.startsWith('swing')
          ? 1
          : Math.max(2, event.touches);
    const messy = this.s.modifier.noise.wickMultiplier > 1.3;
    const tolerance = Math.max(0.02, event.toleranceAtr) * a * (messy ? 1 : 0.6);
    const external = this.dealingRange ? (side === 'buy-side' ? this.dealingRange.high : this.dealingRange.low) : null;
    const externalId = this.dealingRange
      ? side === 'buy-side'
        ? this.dealingRange.highId
        : this.dealingRange.lowId
      : null;

    const [offsetLow, offsetHigh] = event.offsetAtr ?? [0.8, 1.5];
    let level = this.b.price + s * this.u(offsetLow, offsetHigh) * a;
    if (event.frontOf) level = this.frontLevel(event.frontOf, side, a) ?? level;
    let mergeWith: RealizedPool | null = null;
    if (event.tier === 'external' && external !== null) {
      level = external;
      mergeWith = this.pools.find((pool) => pool.id === externalId) ?? null;
    } else if (external !== null && s * (level - external) > -0.5 * a) {
      level = external - s * this.u(0.6, 1) * a;
    }
    const depth = () =>
      (event.pattern === 'double-top' || event.pattern === 'double-bottom' ? this.u(1.5, 2.4) : this.u(0.7, 1.4)) * a;
    const duration = this.bars(event.durationBars, tf);
    const spacing = duration / touches;
    const touchIndices: number[] = [];
    let extreme = mergeWith ? level : -Infinity * s;
    const poolGuardId = `${event.id}:building`;
    this.guard(poolGuardId, side, level);
    for (let touch = 0; touch < touches; touch++) {
      const touchLevel = touch === 0 && !mergeWith ? level : level - s * Math.abs(this.u(0, tolerance));
      const approach = Math.max(2, Math.round(spacing * this.u(0.42, 0.58)) - 1);
      this.b.bridge(approach, touchLevel - s * this.u(0.05, 0.25) * a, this.bound(side, touchLevel));
      const index = this.b.bridge(1, touchLevel - s * this.u(0.1, 0.3) * a, this.bound(side, touchLevel)) - 1;
      this.pin(side, index, touchLevel);
      touchIndices.push(index);
      extreme = side === 'buy-side' ? Math.max(extreme, touchLevel) : Math.min(extreme, touchLevel);
      if (touch < touches - 1) {
        const from = this.b.index;
        this.b.bridge(
          Math.max(2, Math.round(spacing * this.u(0.4, 0.55))),
          touchLevel - s * depth(),
          this.bound(side, level - s * 0.04 * a),
        );
        const range = this.extremes(from, this.b.index);
        this.addSwing(
          side === 'buy-side' ? 'low' : 'high',
          side === 'buy-side' ? range.low : range.high,
          side === 'buy-side' ? range.lowIndex : range.highIndex,
          'minor',
          'internal',
          tf,
        );
      }
    }
    const after = this.b.index;
    this.b.bridge(
      Math.max(2, Math.round(spacing * this.u(0.3, 0.45))),
      level - s * this.u(0.6, 1.1) * a,
      this.bound(side, level - s * 0.04 * a),
    );
    const tail = this.extremes(after, this.b.index);
    this.addSwing(
      side === 'buy-side' ? 'low' : 'high',
      side === 'buy-side' ? tail.low : tail.high,
      side === 'buy-side' ? tail.lowIndex : tail.highIndex,
      'minor',
      'internal',
      tf,
    );
    this.b.clearGuard(poolGuardId);

    const poolType: LiquidityPoolType =
      event.pattern === 'double-top' || event.pattern === 'double-bottom'
        ? event.pattern
        : touches === 1
          ? side === 'buy-side'
            ? 'swing-high'
            : 'swing-low'
          : side === 'buy-side'
            ? 'equal-highs'
            : 'equal-lows';
    const confirmedAt = (touchIndices[1] ?? touchIndices[0] ?? this.b.index) + 2 * n;
    if (mergeWith) {
      mergeWith.poolType = poolType;
      mergeWith.touches = [...mergeWith.touches, ...touchIndices];
      mergeWith.specId = event.id;
      mergeWith.engineered = true;
      mergeWith.confirmedAt = confirmedAt;
      mergeWith.timeframe = tf;
      return mergeWith;
    }
    const pool = this.addPool({
      specId: event.id,
      poolType,
      side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(extreme),
      level: extreme,
      line: null,
      timeframe: tf,
      touches: touchIndices,
      formedAt: touchIndices[0] ?? this.b.index,
      confirmedAt,
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: false,
    });
    this.guard(pool.id, side, extreme);
    return pool;
  }

  private buildRange(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const consolidation = event.pattern === 'consolidation';
    const height = (consolidation ? this.u(1.3, 2.2) : this.u(2.6, 4.2)) * a;
    const top = this.b.price + height * this.u(0.4, 0.6);
    const bottom = top - height;
    const tolerance = Math.max(0.03, event.toleranceAtr) * a * 0.6;
    const touchesPerSide = Math.max(2, event.touches);
    const legs = touchesPerSide * 2;
    const spacing = this.bars(event.durationBars, tf) / legs;
    const options = { volScale: consolidation ? 0.6 : 0.85 };
    this.b.setGuard(`${event.id}:box`, { ceiling: top, floor: bottom });
    const highs: number[] = [];
    const lows: number[] = [];
    let side: LiquiditySide = this.r.next() < 0.5 ? 'buy-side' : 'sell-side';
    for (let leg = 0; leg < legs; leg++) {
      const s = this.sign(side);
      const edge = side === 'buy-side' ? top : bottom;
      const touchLevel = edge - s * Math.abs(this.u(0, tolerance));
      this.b.bridge(Math.max(2, Math.round(spacing) - 1), touchLevel - s * this.u(0.05, 0.25) * a, {
        ...options,
        ...this.bound(side, touchLevel),
      });
      const index =
        this.b.bridge(1, touchLevel - s * this.u(0.1, 0.3) * a, { ...options, ...this.bound(side, touchLevel) }) - 1;
      this.pin(side, index, touchLevel);
      (side === 'buy-side' ? highs : lows).push(index);
      side = side === 'buy-side' ? 'sell-side' : 'buy-side';
    }
    this.b.bridge(Math.round(spacing * 0.6), (top + bottom) / 2 + this.u(-0.2, 0.2) * height, options);
    this.b.clearGuard(`${event.id}:box`);
    const make = (poolSide: LiquiditySide, indices: number[]) => {
      const level = poolSide === 'buy-side' ? top : bottom;
      const pool = this.addPool({
        specId: event.id,
        poolType: poolSide === 'buy-side' ? 'range-high' : 'range-low',
        side: poolSide,
        tier: event.tier,
        zone: poolSide === 'buy-side' ? 'premium' : 'discount',
        level,
        line: null,
        timeframe: tf,
        touches: indices,
        formedAt: indices[0] ?? this.b.index,
        confirmedAt: (indices[1] ?? indices[0] ?? this.b.index) + 2 * tfMinutes(tf),
        state: 'resting',
        takenAt: null,
        engineered: true,
        minor: false,
      });
      this.guard(pool.id, poolSide, level);
      return pool;
    };
    const high = make('buy-side', highs);
    const low = make('sell-side', lows);
    this.zones.push(
      freshZone({
        id: this.id('range'),
        specId: event.id,
        role: 'range',
        arrayType: 'bpr',
        direction: 'bullish',
        top,
        bottom,
        timeframe: tf,
        formedAt: Math.min(highs[0] ?? this.b.index, lows[0] ?? this.b.index),
        confirmedAt: Math.max(highs[1] ?? 0, lows[1] ?? 0),
      }),
    );
    // The event's own side is listed first so `event-output` references resolve to it.
    return event.side === 'buy-side' ? [high.id, low.id] : [low.id, high.id];
  }

  private buildTrendline(event: BuildLiquidityEvent): RealizedPool {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const side = event.side;
    // Sell-side trendline liquidity rests under a rising line of higher lows; buy-side above falling highs.
    const s = this.sign(side);
    const touches = Math.max(3, event.touches);
    const spacing = this.bars(event.durationBars, tf) / touches;
    // Keep the whole line (and the swings above or below it) inside the dealing range.
    const span = spacing * (touches + 2);
    const room = this.dealingRange
      ? side === 'sell-side'
        ? this.dealingRange.high - 1.8 * a - this.b.price
        : this.b.price - (this.dealingRange.low + 1.8 * a)
      : 4 * a;
    const slope = (-s * Math.max(0.03 * a, Math.min(this.u(0.18, 0.38) * a, (Math.max(room, 0) / span) * n))) / n;
    const fromIndex = this.b.index;
    const fromPrice = this.b.price + s * this.u(0.1, 0.3) * a;
    const lineAt = (index: number) => fromPrice + slope * (index - fromIndex);
    const guardId = `${event.id}:line`;
    this.b.setGuard(
      guardId,
      side === 'buy-side'
        ? { ceiling: fromPrice, floor: null, slope, anchorIndex: fromIndex }
        : { ceiling: null, floor: fromPrice, slope, anchorIndex: fromIndex },
    );
    const indices: number[] = [];
    for (let touch = 0; touch < touches; touch++) {
      const away = this.b.index + Math.round(spacing * this.u(0.4, 0.55));
      const legStart = this.b.index;
      this.b.bridge(Math.max(2, away - this.b.index), lineAt(away) - s * this.u(0.9, 1.6) * a);
      if (touch > 0) {
        const leg = this.extremes(legStart, this.b.index);
        this.addSwing(
          side === 'sell-side' ? 'high' : 'low',
          side === 'sell-side' ? leg.high : leg.low,
          side === 'sell-side' ? leg.highIndex : leg.lowIndex,
          'minor',
          'internal',
          tf,
        );
      }
      const touchAt = Math.max(this.b.index + 2, fromIndex + Math.round(spacing * (touch + 1)) - 1);
      this.b.bridge(Math.max(1, touchAt - this.b.index), lineAt(touchAt) - s * this.u(0.08, 0.25) * a);
      const index = this.b.bridge(1, lineAt(this.b.index) - s * this.u(0.12, 0.3) * a) - 1;
      this.pin(side, index, lineAt(index));
      indices.push(index);
    }
    this.b.bridge(
      Math.round(spacing * 0.5),
      lineAt(this.b.index + Math.round(spacing * 0.5)) - s * this.u(0.7, 1.2) * a,
    );
    const pool = this.addPool({
      specId: event.id,
      poolType: 'trendline',
      side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(lineAt(this.b.index)),
      level: lineAt(this.b.index),
      line: { fromIndex: indices[0] ?? fromIndex, fromPrice: lineAt(indices[0] ?? fromIndex), slope },
      timeframe: tf,
      touches: indices,
      formedAt: indices[0] ?? fromIndex,
      confirmedAt: (indices[2] ?? indices[indices.length - 1] ?? fromIndex) + 2 * n,
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: false,
    });
    this.b.clearGuard(guardId);
    this.b.setGuard(
      pool.id,
      side === 'buy-side'
        ? { ceiling: fromPrice, floor: null, slope, anchorIndex: fromIndex }
        : { ceiling: null, floor: fromPrice, slope, anchorIndex: fromIndex },
    );
    return pool;
  }

  private buildChannel(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const rising = event.side === 'sell-side';
    const width = this.u(2.2, 3.4) * a;
    const span = this.bars(event.durationBars, tf) * 1.3;
    const room = this.dealingRange
      ? rising
        ? this.dealingRange.high - this.b.price - width * 0.6 - 0.8 * a
        : this.b.price - this.dealingRange.low - width * 0.6 - 0.8 * a
      : 4 * a;
    const slope =
      ((rising ? 1 : -1) * Math.max(0.03 * a, Math.min(this.u(0.15, 0.32) * a, (Math.max(room, 0) / span) * n))) / n;
    const fromIndex = this.b.index;
    const lower0 = this.b.price - width * this.u(0.35, 0.55);
    const lowerAt = (index: number) => lower0 + slope * (index - fromIndex);
    const upperAt = (index: number) => lowerAt(index) + width;
    const guardId = `${event.id}:channel`;
    this.b.setGuard(guardId, { ceiling: lower0 + width, floor: lower0, slope, anchorIndex: fromIndex });
    const touches = Math.max(2, event.touches) * 2;
    const spacing = this.bars(event.durationBars, tf) / touches;
    const lowerTouches: number[] = [];
    const upperTouches: number[] = [];
    let onLower = rising;
    for (let touch = 0; touch < touches; touch++) {
      const touchAt = this.b.index + Math.max(3, Math.round(spacing * this.u(0.85, 1.15)));
      const level = onLower ? lowerAt(touchAt) : upperAt(touchAt);
      this.b.bridge(Math.max(1, touchAt - this.b.index - 1), level + (onLower ? 1 : -1) * this.u(0.08, 0.25) * a, {
        volScale: 0.8,
      });
      const index =
        this.b.bridge(
          1,
          (onLower ? lowerAt(this.b.index) : upperAt(this.b.index)) + (onLower ? 1 : -1) * this.u(0.12, 0.3) * a,
          { volScale: 0.8 },
        ) - 1;
      if (onLower) {
        this.b.pinLow(index, lowerAt(index));
        lowerTouches.push(index);
      } else {
        this.b.pinHigh(index, upperAt(index));
        upperTouches.push(index);
      }
      onLower = !onLower;
    }
    this.b.bridge(Math.round(spacing * 0.6), (lowerAt(this.b.index) + upperAt(this.b.index)) / 2, { volScale: 0.8 });
    this.b.clearGuard(guardId);
    const make = (side: LiquiditySide, indices: number[]) => {
      const lineAt = side === 'buy-side' ? upperAt : lowerAt;
      const first = indices[0] ?? fromIndex;
      const pool = this.addPool({
        specId: event.id,
        poolType: side === 'buy-side' ? 'channel-upper' : 'channel-lower',
        side,
        tier: event.tier,
        zone: side === 'buy-side' ? 'premium' : 'discount',
        level: lineAt(this.b.index),
        line: { fromIndex: first, fromPrice: lineAt(first), slope },
        timeframe: tf,
        touches: indices,
        formedAt: first,
        confirmedAt: (indices[1] ?? first) + 2 * n,
        state: 'resting',
        takenAt: null,
        engineered: true,
        minor: false,
      });
      this.b.setGuard(
        pool.id,
        side === 'buy-side'
          ? { ceiling: lineAt(fromIndex), floor: null, slope, anchorIndex: fromIndex }
          : { ceiling: null, floor: lineAt(fromIndex), slope, anchorIndex: fromIndex },
      );
      return pool;
    };
    const upper = make('buy-side', upperTouches);
    const lower = make('sell-side', lowerTouches);
    return event.side === 'buy-side' ? [upper.id, lower.id] : [lower.id, upper.id];
  }

  private buildSession(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const asiaStart = this.b.nextClockIndex(this.b.index + 30, 20, 0);
    this.waitUntil(asiaStart);
    const from = this.b.index;
    const center = this.b.price;
    this.b.walk(240, 0, { volScale: 0.75, meanReversion: { center, kappa: 0.01 } });
    const range = this.extremes(from, this.b.index);
    const end = this.b.index;
    const make = (side: LiquiditySide) => {
      const level = side === 'buy-side' ? range.high : range.low;
      const index = side === 'buy-side' ? range.highIndex : range.lowIndex;
      const pool = this.addPool({
        specId: event.id,
        poolType: side === 'buy-side' ? 'session-high' : 'session-low',
        side,
        tier: event.tier,
        zone: this.zoneOf(level),
        level,
        line: null,
        timeframe: tf,
        touches: [index],
        formedAt: index,
        confirmedAt: end,
        state: 'resting',
        takenAt: null,
        engineered: true,
        minor: false,
      });
      this.guard(pool.id, side, level);
      return pool;
    };
    const high = make('buy-side');
    const low = make('sell-side');
    return event.side === 'buy-side' ? [high.id, low.id] : [low.id, high.id];
  }

  // ---- inducement ------------------------------------------------------------------------------------------------

  private inducement(event: InducementEvent) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const side = event.side;
    const s = this.sign(side);
    const start = this.b.index;
    const refs: string[] = [];
    const room = this.b.bounds();
    const limit = side === 'buy-side' ? room.ceiling : room.floor;
    for (let step = 0; step < event.count; step++) {
      let level = this.b.price + s * this.u(0.45, 0.8) * a;
      if (limit !== null) {
        const maxLevel = limit - s * (event.count - step) * 0.3 * a;
        if (s * (level - maxLevel) > 0) level = (this.b.price + maxLevel) / 2;
      }
      // No room left before the real pool (a converging pattern, a tight range): stop adding inducements.
      if (s * (level - this.b.price) < 0.15 * a) break;
      this.b.bridge(this.bars(this.u(2, 4), tf), level - s * this.u(0.05, 0.15) * a, this.bound(side, level));
      const index = this.b.bridge(1, level - s * this.u(0.12, 0.25) * a, this.bound(side, level)) - 1;
      this.pin(side, index, level);
      const pool = this.addPool({
        specId: event.id,
        poolType: side === 'buy-side' ? 'swing-high' : 'swing-low',
        side,
        tier: 'internal',
        zone: this.zoneOf(level),
        level,
        line: null,
        timeframe: tf,
        touches: [index],
        formedAt: index,
        confirmedAt: index + 2 * n,
        state: 'resting',
        takenAt: null,
        engineered: true,
        minor: true,
      });
      refs.push(pool.id);
      const dipFrom = this.b.index;
      this.b.bridge(
        this.bars(this.u(2, 3), tf),
        level - s * this.u(0.25, 0.45) * a,
        this.bound(side, level - s * 0.02 * a),
      );
      const dip = this.extremes(dipFrom, this.b.index);
      this.addSwing(
        side === 'buy-side' ? 'low' : 'high',
        side === 'buy-side' ? dip.low : dip.high,
        side === 'buy-side' ? dip.lowIndex : dip.highIndex,
        'minor',
        'internal',
        tf,
      );
      // The grab: a wick through the minor pool that closes back on the near side.
      this.align(tf, this.bound(side, level - s * 0.02 * a));
      const barStart = this.b.index;
      const penetration = this.u(0.05, 0.2) * a;
      const wickAt = Math.max(0, Math.round(n * this.u(0.3, 0.6)) - 1);
      if (wickAt > 0) this.b.bridge(wickAt, level - s * this.u(0.02, 0.08) * a, this.bound(side, level));
      const wick =
        this.b.bridge(1, level + s * penetration * this.u(-0.6, 0.2), this.bound(side, level + s * penetration)) - 1;
      this.pin(side, wick, level + s * penetration);
      const remaining = barStart + n - this.b.index;
      if (remaining > 0)
        this.b.bridge(remaining, level - s * this.u(0.05, 0.18) * a, this.bound(side, level + s * penetration));
      pool.state = 'grabbed';
      pool.takenAt = wick;
      this.interactions.push({
        id: this.id('interaction'),
        specId: event.id,
        poolId: pool.id,
        resolution: 'grab',
        hybridSequence: null,
        startIndex: barStart,
        extremeIndex: wick,
        extremePrice: level + s * penetration,
        endIndex: this.b.index,
        timeframe: tf,
        failed: false,
        trap: false,
      });
    }
    this.record({
      specId: event.id,
      type: 'inducement',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      refs,
      resolution: 'grab',
      detail: { count: event.count, side, nearArray: event.nearArray },
    });
  }

  // ---- take-liquidity -----------------------------------------------------------------------------------------

  resolveTarget(ref: LiquidityTargetRef, preferSide: LiquiditySide | null): RealizedPool | null {
    if (ref.type === 'event-output') {
      const [specId, part] = ref.eventId.split('.');
      const candidates = this.pools.filter((pool) => pool.specId === specId && pool.state === 'resting');
      if (part === 'high' || part === 'low') {
        const side: LiquiditySide = part === 'high' ? 'buy-side' : 'sell-side';
        return (
          candidates.find((pool) => pool.side === side && pool.role === part) ??
          candidates.find((pool) => pool.side === side) ??
          null
        );
      }
      if (part) return candidates.find((pool) => pool.role === part) ?? null;
      const built = this.events.find((event) => event.specId === specId);
      const first = built?.refs
        .map((id) => this.pools.find((pool) => pool.id === id))
        .find((pool) => pool?.state === 'resting');
      return first ?? candidates[0] ?? null;
    }
    if (ref.type === 'pool') {
      const wantsHigh =
        ref.poolType.includes('high') || ref.poolType === 'channel-upper' || ref.poolType === 'double-top';
      const side: LiquiditySide = preferSide ?? (wantsHigh ? 'buy-side' : 'sell-side');
      const resting = this.pools.filter((pool) => pool.state === 'resting' && pool.side === side && !pool.minor);
      if (resting.length === 0) return null;
      const price = this.b.price;
      const s = this.sign(side);
      const ahead = resting.filter((pool) => s * (this.levelAt(pool, this.b.index) - price) > 0);
      const list = ahead.length > 0 ? ahead : resting;
      if (ref.which === 'oldest') return [...list].sort((x, y) => x.formedAt - y.formedAt)[0] ?? null;
      if (ref.which === 'strongest')
        return (
          [...list].sort(
            (x, y) =>
              (x.tier === 'external' ? -1 : 1) - (y.tier === 'external' ? -1 : 1) ||
              y.touches.length - x.touches.length,
          )[0] ?? null
        );
      return (
        [...list].sort(
          (x, y) => Math.abs(this.levelAt(x, this.b.index) - price) - Math.abs(this.levelAt(y, this.b.index) - price),
        )[0] ?? null
      );
    }
    return null;
  }

  private take(event: TakeLiquidityEvent) {
    const tf = event.timeframe;
    const pool =
      event.label === 'trap'
        ? this.trapPool(event, tf)
        : event.target.type === 'fresh'
          ? this.freshPool(event.target.side, tf, event.id)
          : this.resolveTarget(event.target, null);
    if (!pool) {
      this.record({
        specId: event.id,
        type: 'take-liquidity',
        label: event.label,
        timeframe: tf,
        startIndex: this.b.index,
        refs: [],
        resolution: null,
        detail: { skipped: true },
      });
      return;
    }
    const start = this.b.index;
    const isMain = event.id === this.s.mainTakeId;
    const previousExtreme = this.lastTakeExtreme;
    const sequence: BaseLiquidityClass[] =
      event.resolution === 'hybrid' ? (event.hybridSequence ?? ['breakout', 'reclaim']) : [event.resolution];
    const news = isMain ? (this.pendingNews.shift() ?? null) : null;

    // An outside bar takes both sides of the previous candle in one bar: no approach first.
    if (event.candle !== 'outside-bar') this.approach(pool, tf);
    let interaction: RealizedInteraction;
    let poiId: string | null = null;
    if (event.candle === 'outside-bar') {
      interaction = this.outsideBar(event, pool);
    } else if (event.candle && (sequence[0] === 'sweep' || sequence[0] === 'grab') && sequence.length === 1) {
      interaction = this.shapedWick(event, pool, sequence[0], news);
    } else if (sequence[0] === 'grab' && sequence[1] === 'sweep') {
      const minor =
        this.pools.find(
          (candidate) => candidate.minor && candidate.state === 'resting' && candidate.side === pool.side,
        ) ?? this.minorPoolNear(pool, tf);
      this.wick(event, minor, 'grab', Math.min(0.25, event.penetrationAtr[1]), null);
      this.b.setGuard(
        pool.id,
        pool.side === 'buy-side' ? { ceiling: pool.level, floor: null } : { ceiling: null, floor: pool.level },
      );
      this.approach(pool, tf, 0.6);
      interaction = this.wick(event, pool, 'sweep', null, news);
      interaction.resolution = 'hybrid';
      interaction.hybridSequence = ['grab', 'sweep'];
    } else if (sequence[0] === 'breakout' && sequence[1] === 'reclaim') {
      interaction = this.falseBreakout(event, pool);
    } else if (sequence[0] === 'sweep' && sequence[1] === 'breakout') {
      interaction = this.wick(event, pool, 'sweep', null, news);
      const opposite =
        this.pools.find(
          (candidate) =>
            candidate.specId === pool.specId && candidate.side !== pool.side && candidate.state === 'resting',
        ) ??
        this.resolveTarget(
          {
            type: 'pool',
            poolType: pool.side === 'buy-side' ? 'swing-low' : 'swing-high',
            timeframe: tf,
            which: 'nearest',
          },
          pool.side === 'buy-side' ? 'sell-side' : 'buy-side',
        );
      if (opposite) {
        this.b.clearGuard(`${pool.id}:extreme`);
        this.b.setGuard(
          `${pool.id}:extreme`,
          pool.side === 'buy-side'
            ? { ceiling: interaction.extremePrice, floor: null }
            : { ceiling: null, floor: interaction.extremePrice },
        );
        this.approach(opposite, tf, 0.5);
        const second = this.breakout(event, opposite);
        interaction.resolution = 'hybrid';
        interaction.hybridSequence = ['sweep', 'breakout'];
        interaction.endIndex = second.endIndex;
      }
    } else if (sequence[0] === 'reclaim') {
      interaction = this.reclaim(event, pool);
    } else if (sequence[0] === 'breakout') {
      interaction = this.breakout(event, pool);
    } else {
      const resolution = sequence[0] === 'grab' ? 'grab' : 'sweep';
      const poi = event.poi ? this.poiZone(event.poi, pool, tf, resolution) : null;
      interaction = this.wick(event, pool, resolution, null, news, poi?.price ?? null);
      if (poi) {
        this.tapPoi(poi.zone, interaction.extremeIndex, poi.depth, tf);
        poiId = poi.zone.id;
      }
    }
    if (isMain) this.mainInteractionId = interaction.id;
    if (event.label === 'trap') {
      interaction.trap = true;
      this.b.clearGuard(`${pool.id}:extreme`);
      this.lastTakeExtreme = previousExtreme;
    }
    if (news)
      this.news.push({ id: this.id('news'), title: news.title, impact: news.impact, index: interaction.extremeIndex });
    this.record({
      specId: event.id,
      type: 'take-liquidity',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      refs: [pool.id, interaction.id],
      resolution: interaction.resolution,
      detail: { side: pool.side, sequence: sequence.join('>'), news: news?.title ?? null, poi: poiId },
    });
  }

  /**
   * The point of interest a take runs into (Inducement Library): the nearest untapped zone of the reversal's
   * direction beyond the pool, close enough for one wick to reach (a grab stays shallow), with no other resting pool
   * on the way. Returns the price the wick should reach and how deep into the zone that is.
   */
  private poiZone(
    target: PoiTarget,
    pool: RealizedPool,
    tf: TimeframeId,
    resolution: 'sweep' | 'grab',
  ): { zone: RealizedZone; price: number; depth: number } | null {
    const a = this.atr(tf);
    const s = this.sign(pool.side);
    const level = this.levelAt(pool, this.b.index);
    const direction = pool.side === 'sell-side' ? 'bullish' : 'bearish';
    const maxReach = (resolution === 'grab' ? 0.3 : 1.3) * a;
    const near = (zone: RealizedZone) => (direction === 'bullish' ? zone.top : zone.bottom);
    let candidates: RealizedZone[];
    if (target === 'ote') {
      const displacement = this.displacements[this.displacements.length - 1];
      if (!displacement) return null;
      const leg = this.extremes(
        Math.max(0, displacement.startIndex - tfMinutes(displacement.timeframe) * 3),
        this.b.index,
      );
      const span = leg.high - leg.low;
      candidates = [
        freshZone({
          id: this.id('ote'),
          specId: null,
          role: 'ote',
          arrayType: 'bpr',
          direction,
          top: direction === 'bearish' ? leg.low + span * 0.79 : leg.high - span * 0.62,
          bottom: direction === 'bearish' ? leg.low + span * 0.62 : leg.high - span * 0.79,
          timeframe: displacement.timeframe,
          formedAt: displacement.endIndex,
          confirmedAt: displacement.endIndex,
        }),
      ];
    } else {
      candidates = this.zones.filter(
        (zone) =>
          zone.role === 'array' &&
          zone.direction === direction &&
          zone.tappedAt === null &&
          zone.invalidatedAt === null &&
          (target === 'any' ? zone.arrayType !== 'bpr' : zone.arrayType === target),
      );
    }
    candidates = candidates
      .filter((zone) => s * (near(zone) - level) > 0.05 * a && Math.abs(near(zone) - level) < maxReach)
      .sort((x, y) => Math.abs(near(x) - level) - Math.abs(near(y) - level));
    for (const zone of candidates) {
      const depth = this.u(0.25, 0.6);
      const height = zone.top - zone.bottom;
      const price = direction === 'bullish' ? zone.top - depth * height : zone.bottom + depth * height;
      if (Math.abs(price - level) > maxReach) continue;
      const blocked = this.pools.some((other) => {
        if (other === pool || other.state !== 'resting' || other.side !== pool.side) return false;
        const otherLevel = this.levelAt(other, this.b.index);
        return s * (otherLevel - level) > 0 && s * (otherLevel - price) < 0.05 * a;
      });
      if (blocked) continue;
      if (zone.role === 'ote') this.zones.push(zone);
      return { zone, price, depth };
    }
    return null;
  }

  /**
   * Where an inducement pool should form to guard a point of interest: a little in front of the nearest untapped zone
   * of the reversal's direction that lies at least 0.9 ATR beyond price (room for the pullback that forms the pool).
   */
  private frontLevel(target: PoiTarget, side: LiquiditySide, a: number): number | null {
    const s = this.sign(side);
    const direction = side === 'sell-side' ? 'bullish' : 'bearish';
    const near = (zone: { top: number; bottom: number }) => (direction === 'bullish' ? zone.top : zone.bottom);
    let zones: { top: number; bottom: number }[];
    if (target === 'ote') {
      const displacement = this.displacements[this.displacements.length - 1];
      if (!displacement) return null;
      const leg = this.extremes(
        Math.max(0, displacement.startIndex - tfMinutes(displacement.timeframe) * 3),
        this.b.index,
      );
      const span = leg.high - leg.low;
      zones = [
        direction === 'bullish'
          ? { top: leg.high - span * 0.62, bottom: leg.high - span * 0.79 }
          : { top: leg.low + span * 0.79, bottom: leg.low + span * 0.62 },
      ];
    } else {
      zones = this.zones.filter(
        (zone) =>
          zone.role === 'array' &&
          zone.direction === direction &&
          zone.tappedAt === null &&
          zone.invalidatedAt === null &&
          (target === 'any' ? zone.arrayType !== 'bpr' : zone.arrayType === target),
      );
    }
    const ahead = zones
      .filter((zone) => s * (near(zone) - this.b.price) >= 0.9 * a)
      .sort((x, y) => Math.abs(near(x) - this.b.price) - Math.abs(near(y) - this.b.price))[0];
    return ahead ? near(ahead) - s * this.u(0.25, 0.5) * a : null;
  }

  /** Marks a point of interest as tapped by a take's wick and protects it, as a respected retrace would. */
  private tapPoi(zone: RealizedZone, index: number, depth: number, tf: TimeframeId) {
    const a = this.atr(tf);
    zone.tappedAt = index;
    zone.fill = Math.max(zone.fill, depth);
    if (depth >= 0.5) zone.mitigatedAt = index;
    zone.poi = 'poi';
    this.b.setGuard(
      `${zone.id}:respect`,
      zone.direction === 'bearish'
        ? { ceiling: zone.top + 0.02 * a, floor: null }
        : { ceiling: null, floor: zone.bottom - 0.02 * a },
    );
  }

  /** Clears guards on the far side of the path to `to` and marks their pools broken (price trades through them). */
  private releaseOpposing(to: number) {
    for (const id of this.b.clearGuardsBetween(this.b.price, to)) {
      const other = this.pools.find((candidate) => candidate.id === id && candidate.state === 'resting');
      if (other) {
        other.state = 'broken';
        other.takenAt = this.b.index;
      }
    }
  }

  /** Moves next to the pool (bounded by it) and aligns to the event timeframe. */
  private approach(pool: RealizedPool, tf: TimeframeId, scale = 1) {
    const a = this.atr(tf);
    const s = this.sign(pool.side);
    const level = this.levelAt(pool, this.b.index);
    const target = level - s * this.u(0.15, 0.4) * a;
    // With an anchor, arrive just before the anchored bar so the take lands inside its window.
    const anchored = this.anchorIndex !== null ? this.b.nextBoundary(this.anchorIndex, tf) - this.b.index : null;
    const duration = anchored !== null && anchored > 2 ? anchored : this.bars(this.u(3, 7) * scale, tf);
    this.releaseOpposing(target);
    if (anchored !== null || s * (target - this.b.price) > 0 || Math.abs(target - this.b.price) > 0.6 * a) {
      this.b.bridge(duration, target, this.bound(pool.side, level - s * 0.03 * a));
    }
    this.anchorIndex = null;
    this.align(tf, this.bound(pool.side, this.levelAt(pool, this.b.index) - s * 0.03 * a));
  }

  /** The obvious level a trap runs first: a minor extreme close to price on the requested side. */
  private trapPool(event: TakeLiquidityEvent, tf: TimeframeId): RealizedPool {
    const a = this.atr(tf);
    const side: LiquiditySide =
      event.target.type === 'pool' &&
      (event.target.poolType.endsWith('high') || event.target.poolType === 'channel-upper')
        ? 'buy-side'
        : 'sell-side';
    const s = this.sign(side);
    const level = this.b.price + s * this.u(0.6, 1) * a;
    this.b.bridge(this.bars(this.u(2, 3.5), tf), level - s * 0.1 * a, this.bound(side, level));
    const index = this.b.bridge(1, level - s * this.u(0.12, 0.25) * a, this.bound(side, level)) - 1;
    this.pin(side, index, level);
    this.b.bridge(
      this.bars(this.u(1.5, 3), tf),
      level - s * this.u(0.3, 0.5) * a,
      this.bound(side, level - s * 0.02 * a),
    );
    const pool = this.addPool({
      specId: event.id,
      poolType: side === 'buy-side' ? 'swing-high' : 'swing-low',
      side,
      tier: 'internal',
      zone: this.zoneOf(level),
      level,
      line: null,
      timeframe: tf,
      touches: [index],
      formedAt: index,
      confirmedAt: index + 2 * tfMinutes(tf),
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: true,
    });
    this.guard(pool.id, side, level);
    return pool;
  }

  /** A quick minor extreme just inside `pool`, for hybrids that grab internal liquidity first. */
  private minorPoolNear(pool: RealizedPool, tf: TimeframeId): RealizedPool {
    const a = this.atr(tf);
    const s = this.sign(pool.side);
    const level = this.levelAt(pool, this.b.index) - s * this.u(0.35, 0.6) * a;
    this.b.bridge(this.bars(this.u(1.5, 3), tf), level - s * 0.1 * a, this.bound(pool.side, level));
    const index = this.b.bridge(1, level - s * this.u(0.1, 0.2) * a, this.bound(pool.side, level)) - 1;
    this.pin(pool.side, index, level);
    this.b.bridge(
      this.bars(this.u(1.5, 2.5), tf),
      level - s * this.u(0.25, 0.45) * a,
      this.bound(pool.side, level - s * 0.02 * a),
    );
    this.align(tf, this.bound(pool.side, level - s * 0.02 * a));
    return this.addPool({
      specId: null,
      poolType: pool.side === 'buy-side' ? 'swing-high' : 'swing-low',
      side: pool.side,
      tier: 'internal',
      zone: this.zoneOf(level),
      level,
      line: null,
      timeframe: tf,
      touches: [index],
      formedAt: index,
      confirmedAt: index + 2 * tfMinutes(tf),
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: true,
    });
  }

  /** Sweep or grab: one bar of the event timeframe wicks through the pool and closes back inside. */
  private wick(
    event: TakeLiquidityEvent,
    pool: RealizedPool,
    resolution: 'sweep' | 'grab',
    maxPenetration: number | null,
    news: NewsEventSpec | null,
    reachTo: number | null = null,
  ): RealizedInteraction {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const barStart = this.b.index;
    // For sloped pools the close must be back inside the line where it is most demanding in this bar.
    const atStart = this.levelAt(pool, barStart);
    const atEnd = this.levelAt(pool, barStart + n);
    const level = pool.line
      ? pool.side === 'sell-side'
        ? Math.max(atStart, atEnd)
        : Math.min(atStart, atEnd)
      : pool.level;
    let [minPen, maxPen] = event.penetrationAtr;
    if (resolution === 'grab') maxPen = Math.min(maxPen, 0.3);
    if (maxPenetration !== null) maxPen = Math.min(maxPen, maxPenetration);
    minPen = Math.min(minPen, maxPen * 0.6);
    let penetration = this.u(minPen, maxPen) * a * (news ? 1.5 : 1);
    // Never reach through another resting pool on the same side (it would be taken too).
    const blocker = this.pools.find(
      (other) =>
        other !== pool &&
        other.state === 'resting' &&
        other.side === pool.side &&
        s * (this.levelAt(other, barStart) - level) > 0,
    );
    if (blocker) penetration = Math.min(penetration, Math.abs(this.levelAt(blocker, barStart) - level) * 0.7);
    // Running into a point of interest: the wick reaches the price chosen inside the zone.
    if (reachTo !== null && s * (reachTo - level) > 0) penetration = Math.abs(reachTo - level);
    this.b.clearGuard(pool.id);
    const extremePrice = level + s * penetration;
    const extremeBound = this.bound(pool.side, extremePrice);
    const wickAt = n === 1 ? 0 : Math.max(0, Math.round((n - 1) * this.u(0.25, 0.7)));
    if (wickAt > 0) this.b.bridge(wickAt, level - s * this.u(0.02, 0.1) * a, this.bound(pool.side, level));
    if (news) {
      // The release: a two-sided spike, then volatility that decays.
      this.b.volMultiplier *= 1 + news.jumpAtr * 0.25;
    }
    const closeOfWickBar = n === 1 ? level - s * this.u(0.08, 0.25) * a : level + s * penetration * this.u(-0.5, 0.35);
    const extremeIndex = this.b.bridge(1, closeOfWickBar, extremeBound) - 1;
    this.pin(pool.side, extremeIndex, extremePrice);
    if (news?.whipsaw)
      this.pin(
        pool.side === 'buy-side' ? 'sell-side' : 'buy-side',
        extremeIndex,
        this.b.close[extremeIndex]! - s * this.u(0.4, 0.9) * a,
      );
    const remaining = barStart + n - this.b.index;
    const closeTarget = level - s * this.u(0.1, 0.35) * a;
    // An opposing guard between the extreme and the close-back level (a minor pool of the multi-liquidity ladder,
    // say) would pin the close beyond the level. That pool is traded through instead.
    this.releaseOpposing(closeTarget - s * 0.05 * a);
    if (remaining > 0) this.b.bridge(remaining, closeTarget, extremeBound);
    if (news) this.b.volMultiplier /= 1 + news.jumpAtr * 0.25;
    pool.state = resolution === 'sweep' ? 'swept' : 'grabbed';
    pool.takenAt = extremeIndex;
    this.b.setGuard(
      `${pool.id}:extreme`,
      pool.side === 'buy-side' ? { ceiling: extremePrice, floor: null } : { ceiling: null, floor: extremePrice },
    );
    this.lastTakeExtreme = { price: extremePrice, side: pool.side, poolId: pool.id };
    this.bias = pool.side === 'buy-side' ? 'down' : 'up';
    if (event.rejectionBlock) this.rejectionBlock(event, pool, barStart, tf, extremePrice);
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution,
      hybridSequence: null,
      startIndex: barStart,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    return interaction;
  }

  private reclaim(event: TakeLiquidityEvent, pool: RealizedPool): RealizedInteraction {
    if (event.imbalance) return this.imbalancedReclaim(event, pool);
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const start = this.b.index;
    const level = this.levelAt(pool, start);
    const closes = clamp(
      Math.round(this.u(Math.max(1, event.closesBeyond[0]), Math.max(1, event.closesBeyond[1]))),
      1,
      4,
    );
    const extremePrice =
      level + s * this.u(Math.max(0.3, event.penetrationAtr[0]), Math.max(0.5, event.penetrationAtr[1])) * a;
    this.b.clearGuard(pool.id);
    const bound = this.bound(pool.side, extremePrice);
    for (let bar = 0; bar < closes; bar++) {
      this.b.bridge(n, level + s * this.u(0.1, 0.45) * a, {
        ...bound,
        floor: pool.side === 'buy-side' ? level - 0.3 * a : (bound.floor ?? null),
        ceiling: pool.side === 'sell-side' ? level + 0.3 * a : (bound.ceiling ?? null),
      });
    }
    const beyond = this.extremes(start, this.b.index);
    const extremeIndex = pool.side === 'buy-side' ? beyond.highIndex : beyond.lowIndex;
    this.pin(pool.side, extremeIndex, extremePrice);
    // Back inside with a decisive close.
    this.b.bridge(n, level - s * this.u(0.2, 0.5) * a, bound);
    // Retest from the original side holds.
    const retestLevel = level - s * this.u(0, 0.06) * a;
    this.b.bridge(this.bars(this.u(1.5, 3), tf), retestLevel - s * 0.12 * a, this.bound(pool.side, level));
    const retest = this.b.bridge(1, retestLevel - s * this.u(0.15, 0.35) * a, this.bound(pool.side, level)) - 1;
    this.pin(pool.side, retest, retestLevel);
    pool.state = 'reclaimed';
    pool.takenAt = extremeIndex;
    this.b.setGuard(
      `${pool.id}:extreme`,
      pool.side === 'buy-side' ? { ceiling: extremePrice, floor: null } : { ceiling: null, floor: extremePrice },
    );
    this.lastTakeExtreme = { price: extremePrice, side: pool.side, poolId: pool.id };
    this.bias = pool.side === 'buy-side' ? 'down' : 'up';
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution: 'reclaim',
      hybridSequence: null,
      startIndex: start,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    return interaction;
  }

  private breakout(event: TakeLiquidityEvent, pool: RealizedPool): RealizedInteraction {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const start = this.b.index;
    const level = this.levelAt(pool, start);
    const direction: VerticalDirection = pool.side === 'buy-side' ? 'up' : 'down';
    // Structure mode: a breakout of a swing is a structure break; its kind depends on what came before.
    const breakKind = this.s.structure && pool.line === null ? this.breakKind(direction) : null;
    this.b.clearGuard(pool.id);
    // Release every other guard beyond the level on this side: a breakout runs to the next pool.
    const open = this.b.price;
    this.b.bridge(n, level + s * this.u(0.55, 1) * a, {
      volScale: 0.55,
      ...(pool.side === 'buy-side' ? { floor: open - 0.12 * a } : { ceiling: open + 0.12 * a }),
    });
    for (let bar = 0; bar < this.r.int(1, 2); bar++) {
      this.b.bridge(n, this.b.price + s * this.u(0.25, 0.6) * a, {
        volScale: 0.7,
        ...(pool.side === 'buy-side' ? { floor: level + 0.05 * a } : { ceiling: level - 0.05 * a }),
      });
    }
    const beyond = this.extremes(start, this.b.index);
    const extremeIndex = pool.side === 'buy-side' ? beyond.highIndex : beyond.lowIndex;
    const extremePrice = pool.side === 'buy-side' ? beyond.high : beyond.low;
    // Far-side retest that holds: acceptance.
    const retestLevel = level + s * this.u(0.02, 0.14) * a;
    this.b.bridge(
      this.bars(this.u(1.5, 3.5), tf),
      retestLevel + s * 0.15 * a,
      pool.side === 'buy-side' ? { floor: retestLevel } : { ceiling: retestLevel },
    );
    const retest =
      this.b.bridge(
        1,
        retestLevel + s * this.u(0.15, 0.35) * a,
        pool.side === 'buy-side' ? { floor: retestLevel } : { ceiling: retestLevel },
      ) - 1;
    this.pin(pool.side === 'buy-side' ? 'sell-side' : 'buy-side', retest, retestLevel);
    this.b.setGuard(
      `${pool.id}:accept`,
      pool.side === 'buy-side'
        ? { ceiling: null, floor: level - 0.05 * a }
        : { ceiling: level + 0.05 * a, floor: null },
    );
    pool.state = 'broken';
    pool.takenAt = start;
    this.bias = pool.side === 'buy-side' ? 'up' : 'down';
    if (breakKind) this.recordStructureBreak(event.id, pool, direction, breakKind, start + n - 1, tf, false);
    this.trend = direction;
    this.lastTakeExtreme = null;
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution: 'breakout',
      hybridSequence: null,
      startIndex: start,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    return interaction;
  }

  /** Breakout → reclaim: closes beyond, holds briefly, then closes back inside and fails. */
  private falseBreakout(event: TakeLiquidityEvent, pool: RealizedPool): RealizedInteraction {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const start = this.b.index;
    const level = this.levelAt(pool, start);
    this.b.clearGuard(pool.id);
    const extremePrice = level + s * this.u(0.5, 1) * a;
    const bound = this.bound(pool.side, extremePrice);
    this.b.bridge(n, level + s * this.u(0.3, 0.6) * a, { ...bound, volScale: 0.6 });
    const holds = this.r.int(1, 2);
    for (let bar = 0; bar < holds; bar++) this.b.bridge(n, level + s * this.u(0.1, 0.4) * a, bound);
    const beyond = this.extremes(start, this.b.index);
    const extremeIndex = pool.side === 'buy-side' ? beyond.highIndex : beyond.lowIndex;
    this.pin(pool.side, extremeIndex, extremePrice);
    this.b.bridge(n, level - s * this.u(0.35, 0.7) * a, { ...bound, volScale: 0.7 });
    const retestLevel = level - s * this.u(0, 0.08) * a;
    this.b.bridge(this.bars(this.u(1.5, 3), tf), retestLevel - s * 0.15 * a, this.bound(pool.side, level));
    const retest = this.b.bridge(1, retestLevel - s * this.u(0.15, 0.3) * a, this.bound(pool.side, level)) - 1;
    this.pin(pool.side, retest, retestLevel);
    pool.state = 'reclaimed';
    pool.takenAt = extremeIndex;
    this.b.setGuard(
      `${pool.id}:extreme`,
      pool.side === 'buy-side' ? { ceiling: extremePrice, floor: null } : { ceiling: null, floor: extremePrice },
    );
    this.lastTakeExtreme = { price: extremePrice, side: pool.side, poolId: pool.id };
    this.bias = pool.side === 'buy-side' ? 'down' : 'up';
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution: 'hybrid',
      hybridSequence: ['breakout', 'reclaim'],
      startIndex: start,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    return interaction;
  }

  // ---- displacement --------------------------------------------------------------------------------------------

  private displacement(event: DisplacementEvent) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const down = event.direction === 'down';
    const s = down ? -1 : 1;
    // Guards against the displacement direction are released; the swept extreme stays as invalidation.
    for (const pool of this.pools) {
      if (pool.state === 'resting' && ((down && pool.side === 'sell-side') || (!down && pool.side === 'buy-side'))) {
        const distance = Math.abs(this.levelAt(pool, this.b.index) - this.b.price);
        if (distance < event.strengthAtr * a * 1.2 && pool.minor) this.b.clearGuard(pool.id);
      }
    }
    this.align(tf);
    const start = this.b.index;
    const preStart = Math.max(0, start - n);
    const swing =
      event.breakStructure === 'none'
        ? null
        : ([...this.swings]
            .filter(
              (candidate) =>
                candidate.side === (down ? 'low' : 'high') &&
                (event.breakStructure === 'external' ? candidate.scope === 'external' : true) &&
                s * (candidate.price - this.b.price) > 0 &&
                Math.abs(candidate.price - this.b.price) < event.strengthAtr * a * 1.6,
            )
            .sort((x, y) => y.index - x.index)[0] ?? null);
    let move = event.strengthAtr * a;
    if (swing) move = Math.max(move, Math.abs(this.b.price - swing.price) + this.u(0.25, 0.6) * a);
    for (const id of this.b.clearGuardsBetween(this.b.price, this.b.price + s * (move + 0.5 * a))) {
      const pool = this.pools.find((candidate) => candidate.id === id && candidate.state === 'resting');
      if (pool && pool.level !== swing?.price) {
        pool.state = 'broken';
        pool.takenAt = this.b.index + Math.round(tfMinutes(tf) * event.candles * 0.5);
      }
    }
    // A swing that is an external pool would be taken by the break; release its guard.
    if (swing) {
      const pool = this.pools.find(
        (candidate) => candidate.state === 'resting' && Math.abs(candidate.level - swing.price) < 1e-9,
      );
      if (pool) this.b.clearGuard(pool.id);
    }
    const weights = DISPLACEMENT_WEIGHTS[clamp(event.candles, 1, 5)] ?? [1];
    const candleExtremes: { high: number; low: number }[] = [];
    const before = this.extremes(preStart, start);
    const gap = Math.max(this.s.fvgMinGapAtr, 0.08) * a;
    let breakIndex: number | null = null;
    for (let candle = 0; candle < weights.length; candle++) {
      if (event.volumeImbalance && candle > 0) this.volumeImbalanceGap(event, tf, s, candleExtremes, candle);
      const candleStart = this.b.index;
      const open = this.b.price;
      const close = open + s * move * weights[candle]!;
      const options: StepOptions = { volScale: 0.5, wickScale: 0.6 };
      if (down) {
        options.ceiling = open + 0.1 * a;
        const twoBack = candle >= 2 ? candleExtremes[candle - 2] : candle === 1 ? before : null;
        if (event.leaveFvg && twoBack && candle >= 1) options.ceiling = Math.min(options.ceiling, twoBack.low - gap);
      } else {
        options.floor = open - 0.1 * a;
        const twoBack = candle >= 2 ? candleExtremes[candle - 2] : candle === 1 ? before : null;
        if (event.leaveFvg && twoBack && candle >= 1) options.floor = Math.max(options.floor, twoBack.high + gap);
      }
      this.b.bridge(n, close, options);
      const extremes = this.extremes(candleStart, this.b.index);
      candleExtremes.push({ high: extremes.high, low: extremes.low });
      if (swing && breakIndex === null && s * (this.b.price - swing.price) > 0) breakIndex = this.b.index - 1;
    }
    const end = this.b.index;
    // The bar after: no fill back into the gap left by the last candle.
    const last = candleExtremes[candleExtremes.length - 1] as { high: number; low: number };
    const secondLast =
      candleExtremes.length >= 2
        ? (candleExtremes[candleExtremes.length - 2] as { high: number; low: number })
        : before;
    const afterOptions: StepOptions = { volScale: 0.7 };
    if (event.leaveFvg) {
      if (down) afterOptions.ceiling = secondLast.low - gap;
      else afterOptions.floor = secondLast.high + gap;
    }
    this.b.bridge(n, this.b.price + s * this.u(0, 0.25) * a, afterOptions);
    void last;

    const zoneIds: string[] = [];
    // Gaps of the opposite direction that this displacement closed through are inverted: a failed bullish gap now
    // acts as resistance (an inverse fair value gap), and the reverse.
    const closeAfter = this.b.price;
    for (const zone of [...this.zones]) {
      if (zone.arrayType !== 'fvg' || zone.invalidatedAt !== null || zone.direction === (down ? 'bearish' : 'bullish'))
        continue;
      const through = down ? closeAfter < zone.bottom : closeAfter > zone.top;
      if (!through || zone.formedAt >= start) continue;
      zone.invalidatedAt = end;
      const inverse = freshZone({
        ...zone,
        id: this.id('ifvg'),
        specId: event.id,
        role: 'array',
        arrayType: 'ifvg',
        direction: down ? 'bearish' : 'bullish',
        formedAt: end,
        confirmedAt: end + n,
      });
      this.zones.push(inverse);
      zoneIds.push(inverse.id);
    }
    // Read the gaps and the order block back from the bars actually drawn.
    const tfBars = this.timeframeBars(tf, preStart - 6 * n, this.b.index);
    const fvgs = findFvgs(tfBars.columns, tfBars.indexOf(start), tfBars.indexOf(end) + 1, gap * 0.5).filter(
      (candidate) => candidate.direction === (down ? 'bearish' : 'bullish'),
    );
    const keep = this.s.modifier.overlappingZones ? fvgs : fvgs.slice(0, 2);
    for (const fvg of keep) {
      const zone = freshZone({
        id: this.id('fvg'),
        specId: event.id,
        role: 'array',
        arrayType: 'fvg',
        direction: fvg.direction,
        top: fvg.top,
        bottom: fvg.bottom,
        timeframe: tf,
        formedAt: tfBars.start(fvg.index - 1),
        confirmedAt: tfBars.start(fvg.index + 1) + n,
      });
      this.zones.push(zone);
      zoneIds.push(zone.id);
    }
    // Order block: last opposite-colored candle before the displacement.
    for (let offset = 1; offset <= 6; offset++) {
      const index = tfBars.indexOf(start) - offset;
      if (index < 0) break;
      const o = tfBars.columns.o[index]!;
      const c = tfBars.columns.c[index]!;
      if ((down && c > o) || (!down && c < o)) {
        const zone = freshZone({
          id: this.id('ob'),
          specId: event.id,
          role: 'array',
          arrayType: 'order-block',
          direction: down ? 'bearish' : 'bullish',
          top: down ? tfBars.columns.h[index]! : Math.max(o, c),
          bottom: down ? Math.min(o, c) : tfBars.columns.l[index]!,
          timeframe: tf,
          formedAt: tfBars.start(index),
          confirmedAt: breakIndex ?? end,
        });
        this.zones.push(zone);
        zoneIds.push(zone.id);
        break;
      }
    }
    // Breaker (after a sweep) or mitigation block (failure swing without a sweep).
    if (swing && breakIndex !== null) {
      const swingBar = tfBars.indexOf(swing.index);
      if (swingBar >= 0) {
        const o = tfBars.columns.o[swingBar]!;
        const c = tfBars.columns.c[swingBar]!;
        const zone = freshZone({
          id: this.id(this.lastTakeExtreme ? 'breaker' : 'mitigation'),
          specId: event.id,
          role: 'array',
          arrayType: this.lastTakeExtreme ? 'breaker' : 'mitigation-block',
          direction: down ? 'bearish' : 'bullish',
          top: down ? Math.max(o, c, swing.price + 0.25 * a) : Math.max(o, c),
          bottom: down ? Math.min(o, c, swing.price) : Math.min(o, c, swing.price - 0.25 * a),
          timeframe: tf,
          formedAt: tfBars.start(swingBar),
          confirmedAt: breakIndex,
        });
        if (zone.top - zone.bottom < 0.15 * a) {
          zone.top = Math.max(zone.top, swing.price + (down ? 0.3 : 0.1) * a);
          zone.bottom = Math.min(zone.bottom, swing.price - (down ? 0.1 : 0.3) * a);
        }
        this.zones.push(zone);
        zoneIds.push(zone.id);
      }
    }
    let breakId: string | null = null;
    if (swing && breakIndex !== null) {
      breakId = this.id('break');
      this.breaks.push({
        id: breakId,
        specId: event.id,
        kind: this.s.structure
          ? this.breakKind(event.direction)
          : swing.scope === 'external'
            ? 'bos'
            : this.lastTakeExtreme
              ? 'mss'
              : 'choch',
        direction: event.direction,
        level: swing.price,
        swingId: swing.id,
        index: breakIndex,
        withDisplacement: true,
        scope: swing.scope,
        timeframe: tf,
      });
      const pool = this.pools.find(
        (candidate) => candidate.state === 'resting' && Math.abs(candidate.level - swing.price) < 1e-9,
      );
      if (pool) {
        pool.state = 'broken';
        pool.takenAt = breakIndex;
      }
    }
    this.bias = event.direction;
    this.trend = event.direction;
    const record: RealizedDisplacement = {
      id: this.id('displacement'),
      specId: event.id,
      direction: event.direction,
      startIndex: start,
      endIndex: end,
      timeframe: tf,
      moveAtr: move / a,
      zoneIds,
      breakId,
    };
    this.displacements.push(record);
    this.record({
      specId: event.id,
      type: 'displacement',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      endIndex: end,
      refs: [record.id, ...zoneIds, ...(breakId ? [breakId] : [])],
      resolution: null,
      detail: {
        direction: event.direction,
        moveAtr: Number((move / a).toFixed(2)),
        fvgs: keep.length,
        broke: breakId !== null,
      },
    });
  }

  /** Aggregated bars of `timeframe` over M1 range [from, to), with index helpers. */
  timeframeBars(timeframe: TimeframeId, from: number, to: number) {
    const n = tfMinutes(timeframe);
    const first = Math.max(0, from);
    const startIndex = (() => {
      let index = first;
      while (index > 0 && !this.b.isBoundary(index, timeframe)) index--;
      return index;
    })();
    const starts: number[] = [];
    for (let index = startIndex; index < to; index++)
      if (this.b.isBoundary(index, timeframe) || index === startIndex) starts.push(index);
    const columns = {
      t: new Float64Array(starts.length),
      o: new Float64Array(starts.length),
      h: new Float64Array(starts.length),
      l: new Float64Array(starts.length),
      c: new Float64Array(starts.length),
      v: new Float64Array(starts.length),
      length: starts.length,
    };
    starts.forEach((barStart, bar) => {
      const barEnd = Math.min(to, starts[bar + 1] ?? barStart + n);
      const extremes = this.b.extremes(barStart, barEnd);
      columns.t[bar] = this.b.timeAt(barStart);
      columns.o[bar] = this.b.open[barStart]!;
      columns.h[bar] = extremes.high;
      columns.l[bar] = extremes.low;
      columns.c[bar] = this.b.close[barEnd - 1]!;
    });
    return {
      columns,
      /** tf bar containing M1 index. */
      indexOf: (m1: number) => {
        let bar = 0;
        while (bar + 1 < starts.length && starts[bar + 1]! <= m1) bar++;
        return bar;
      },
      start: (bar: number) => starts[clamp(bar, 0, starts.length - 1)]!,
    };
  }

  // ---- retrace ---------------------------------------------------------------------------------------------------

  private pickZone(into: RetraceEvent['into'], pick: RetraceEvent['pick'] = null): RealizedZone | null {
    const direction = this.bias === 'down' ? 'bearish' : 'bullish';
    const wanted: PdArrayType | null = into === 'ote' || into === 'equilibrium' ? null : into;
    if (wanted) {
      const candidates = this.zones.filter(
        (zone) =>
          zone.role === 'array' &&
          zone.arrayType === wanted &&
          zone.direction === direction &&
          zone.invalidatedAt === null &&
          zone.tappedAt === null,
      );
      // A+ Trade Models: the first array the last displacement left, when there is one.
      const shift = pick === 'first' ? this.displacements[this.displacements.length - 1] : undefined;
      // A gap's first candle can open before the displacement does, so allow the same three-candle slack the leg uses.
      const from = shift ? shift.startIndex - tfMinutes(shift.timeframe) * 3 : 0;
      const first = shift
        ? candidates.filter((zone) => zone.formedAt >= from).sort((x, y) => x.formedAt - y.formedAt)[0]
        : undefined;
      if (first) return first;
      if (candidates.length > 0) return candidates.sort((x, y) => y.formedAt - x.formedAt)[0] ?? null;
      // Fall back to any fresh array of the right direction.
      const any = this.zones.filter(
        // Balanced price ranges are only ever targeted by name.
        (zone) =>
          zone.direction === direction && zone.role === 'array' && zone.arrayType !== 'bpr' && zone.tappedAt === null,
      );
      if (any.length > 0) return any.sort((x, y) => y.formedAt - x.formedAt)[0] ?? null;
    }
    const displacement = this.displacements[this.displacements.length - 1];
    if (!displacement) return null;
    const legExtremes = this.extremes(
      Math.max(0, displacement.startIndex - tfMinutes(displacement.timeframe) * 3),
      this.b.index,
    );
    const top = legExtremes.high;
    const bottom = legExtremes.low;
    const span = top - bottom;
    const zone = freshZone({
      id: this.id(into === 'ote' ? 'ote' : 'eq'),
      specId: null,
      role: into === 'ote' ? 'ote' : 'equilibrium',
      arrayType: 'bpr',
      direction,
      top:
        direction === 'bearish'
          ? bottom + span * (into === 'ote' ? 0.79 : 0.53)
          : top - span * (into === 'ote' ? 0.62 : 0.47),
      bottom:
        direction === 'bearish'
          ? bottom + span * (into === 'ote' ? 0.62 : 0.47)
          : top - span * (into === 'ote' ? 0.79 : 0.53),
      timeframe: displacement.timeframe,
      formedAt: displacement.endIndex,
      confirmedAt: displacement.endIndex,
    });
    this.zones.push(zone);
    return zone;
  }

  private retrace(event: RetraceEvent) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const start = this.b.index;
    const picked = this.pickZone(event.into, event.pick);
    const zone = picked && event.overlap ? (this.overlapZone(picked, event) ?? picked) : picked;
    if (!zone) {
      this.record({
        specId: event.id,
        type: 'retrace',
        label: event.label,
        timeframe: tf,
        startIndex: start,
        refs: [],
        resolution: null,
        detail: { skipped: true },
      });
      return;
    }
    const bearish = zone.direction === 'bearish';
    const depth = clamp(event.depth, 0.05, 1);
    const target = bearish
      ? zone.bottom + depth * (zone.top - zone.bottom)
      : zone.top - depth * (zone.top - zone.bottom);
    const duration = this.bars(this.u(3, 8), tf);
    if (event.decoy) {
      this.decoyRetrace(event, zone, target, duration, depth);
    } else if (event.respect) {
      const bound: StepOptions = bearish ? { ceiling: target } : { floor: target };
      this.b.bridge(Math.max(2, duration - 1), target - (bearish ? 1 : -1) * this.u(0.08, 0.25) * a, bound);
      const tap = this.b.bridge(1, target - (bearish ? 1 : -1) * this.u(0.15, 0.35) * a, bound) - 1;
      if (bearish) this.b.pinHigh(tap, target);
      else this.b.pinLow(tap, target);
      zone.tappedAt = tap;
      zone.fill = depth;
      if (depth >= 0.5) zone.mitigatedAt = tap;
      this.b.setGuard(
        `${zone.id}:respect`,
        bearish ? { ceiling: zone.top + 0.02 * a, floor: null } : { ceiling: null, floor: zone.bottom - 0.02 * a },
      );
      if (event.propulsion) this.propulsionBlock(event, zone, tap, tf);
      const extreme = this.lastTakeExtreme;
      const stop = extreme
        ? extreme.price + (extreme.side === 'buy-side' ? 1 : -1) * 0.1 * a
        : bearish
          ? zone.top + 0.5 * a
          : zone.bottom - 0.5 * a;
      const height = zone.top - zone.bottom;
      const at = (fraction: number) => (bearish ? zone.bottom + fraction * height : zone.top - fraction * height);
      // Entry Models choose the limit's place in the zone; it is never deeper than the tap reached.
      const entry =
        event.entryAt === 'edge'
          ? at(0)
          : event.entryAt === 'ce'
            ? at(Math.min(0.5, depth))
            : event.entryAt === 'deep'
              ? at(Math.min(0.75, depth))
              : event.into === 'ote' || event.into === 'fvg'
                ? (zone.top + zone.bottom) / 2
                : at(0.3);
      this.plan = {
        direction: bearish ? 'short' : 'long',
        entry,
        stop,
        target: this.planTarget(bearish, entry, a),
        entryIndex: tap,
        exitIndex: null,
        outcome: 'open',
      };
    } else {
      // The array fails: price trades through it, closes beyond the swept extreme and keeps going.
      this.b.clearGuard(`${zone.id}:respect`);
      for (const pool of this.pools) if (pool.state !== 'resting') this.b.clearGuard(`${pool.id}:extreme`);
      const beyond = this.lastTakeExtreme ? this.lastTakeExtreme.price : bearish ? zone.top + a : zone.bottom - a;
      const through = beyond + (bearish ? 1 : -1) * this.u(0.4, 0.9) * a;
      this.b.bridge(duration, through, { volScale: 0.85 });
      zone.tappedAt = start + Math.round(duration / 3);
      zone.invalidatedAt = this.b.index - 1;
      zone.fill = 1;
      const extreme = this.lastTakeExtreme;
      const entry = (zone.top + zone.bottom) / 2;
      this.plan = {
        direction: bearish ? 'short' : 'long',
        entry,
        stop: extreme ? extreme.price + (extreme.side === 'buy-side' ? 1 : -1) * 0.1 * a : through,
        target: this.planTarget(bearish, entry, a),
        entryIndex: zone.tappedAt,
        exitIndex: this.b.index - 1,
        outcome: 'stop',
      };
      const main = this.interactions.find((interaction) => interaction.id === this.mainInteractionId);
      if (main) main.failed = true;
      this.bias = bearish ? 'up' : 'down';
    }
    this.record({
      specId: event.id,
      type: 'retrace',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      refs: [zone.id],
      resolution: null,
      detail: { into: event.into, depth, respected: event.respect && !event.decoy, decoy: event.decoy },
    });
  }

  /**
   * The part of a zone that overlaps the most recent untapped fair value gap of the same direction (Entry Models: a
   * breaker and a gap make a unicorn). Null when nothing overlaps, so the retrace falls back to the whole zone.
   */
  private overlapZone(zone: RealizedZone, event: RetraceEvent): RealizedZone | null {
    const gaps = this.zones
      .filter(
        (other) =>
          other !== zone &&
          other.role === 'array' &&
          other.arrayType === 'fvg' &&
          other.direction === zone.direction &&
          other.tappedAt === null &&
          other.invalidatedAt === null &&
          Math.min(other.top, zone.top) > Math.max(other.bottom, zone.bottom),
      )
      .sort((x, y) => y.formedAt - x.formedAt);
    const gap = gaps[0];
    if (!gap) return null;
    const overlap: RealizedZone = {
      ...freshZone({
        id: this.id('unicorn'),
        specId: event.id,
        role: 'array',
        arrayType: zone.arrayType,
        direction: zone.direction,
        top: Math.min(gap.top, zone.top),
        bottom: Math.max(gap.bottom, zone.bottom),
        timeframe: zone.timeframe,
        formedAt: Math.max(gap.formedAt, zone.formedAt),
        confirmedAt: Math.max(gap.confirmedAt, zone.confirmedAt),
      }),
      overlap: 'fvg',
    };
    this.zones.push(overlap);
    return overlap;
  }

  /**
   * A decoy point of interest: price taps the zone, reacts enough to pull in early entries, then trades through it
   * and closes beyond its far edge. The setup does not fail and no plan is made; the next retrace or take finds the
   * next zone. Deeper untapped zones of the same direction and resting pools stay out of reach.
   */
  private decoyRetrace(event: RetraceEvent, zone: RealizedZone, target: number, duration: number, depth: number) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const bearish = zone.direction === 'bearish';
    const away = bearish ? -1 : 1; // the reaction's direction
    this.b.clearGuard(`${zone.id}:respect`);
    // A decoy sits beyond the last swept extreme: that guard no longer applies.
    for (const pool of this.pools) if (pool.state !== 'resting') this.b.clearGuard(`${pool.id}:extreme`);
    const tapBound: StepOptions = bearish ? { ceiling: target } : { floor: target };
    this.b.bridge(Math.max(2, duration - 1), target + away * this.u(0.08, 0.25) * a, tapBound);
    const tap = this.b.bridge(1, target + away * this.u(0.15, 0.3) * a, tapBound) - 1;
    if (bearish) this.b.pinHigh(tap, target);
    else this.b.pinLow(tap, target);
    zone.tappedAt = tap;
    zone.fill = depth;
    // The reaction that invites early entries.
    this.b.bridge(this.bars(this.u(2, 4), tf), target + away * this.u(0.35, 0.65) * a, tapBound);
    // Then through the far edge, short of any deeper zone or resting pool on the way.
    const farEdge = bearish ? zone.top : zone.bottom;
    let through = farEdge - away * this.u(0.25, 0.5) * a;
    const deeper = this.zones.filter(
      (other) =>
        other !== zone &&
        other.direction === zone.direction &&
        other.role === 'array' &&
        other.tappedAt === null &&
        other.invalidatedAt === null &&
        away * ((bearish ? other.bottom : other.top) - farEdge) < 0,
    );
    for (const other of deeper) {
      const edge = bearish ? other.bottom : other.top;
      if (away * (through - edge) < 0.1 * a) through = edge + away * 0.1 * a;
    }
    for (const pool of this.pools) {
      if (pool.state !== 'resting') continue;
      const poolLevel = this.levelAt(pool, this.b.index);
      if (away * (poolLevel - farEdge) < 0 && away * (through - poolLevel) < 0.05 * a)
        through = poolLevel + away * 0.05 * a;
    }
    const closeLimit = farEdge - away * 0.04 * a;
    const beyond: StepOptions = bearish ? { floor: closeLimit } : { ceiling: closeLimit };
    this.b.bridge(this.bars(this.u(2, 4), tf), through, { volScale: 0.9 });
    // Hold beyond the edge for a full bar of the zone's timeframe so its close prints there.
    this.align(tf, beyond);
    this.b.bridge(n, through + away * this.u(-0.05, 0.1) * a, beyond);
    zone.invalidatedAt = this.b.index - 1;
    zone.fill = 1;
    zone.poi = 'decoy';
  }

  /** The opposing pool a trade from this retrace would aim for. */
  private planTarget(bearish: boolean, entry: number, a: number): number {
    const side: LiquiditySide = bearish ? 'sell-side' : 'buy-side';
    const pool = this.resolveTarget(
      {
        type: 'pool',
        poolType: bearish ? 'swing-low' : 'swing-high',
        timeframe: this.s.mainTimeframe,
        which: 'strongest',
      },
      side,
    );
    if (pool) return this.levelAt(pool, this.b.index);
    const round = this.roundNumberPool(side, this.s.mainTimeframe);
    return round ? round.level : entry + (bearish ? -3 : 3) * a;
  }

  // ---- deliver ---------------------------------------------------------------------------------------------------

  private deliver(event: DeliverEvent) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const start = this.b.index;
    const direction = this.bias ?? (this.s.setupDirection === 'bearish' ? 'down' : 'up');
    const wantSide: LiquiditySide = direction === 'down' ? 'sell-side' : 'buy-side';
    let target = this.resolveTarget(event.target, wantSide);
    if (target && this.sign(target.side) * (this.levelAt(target, this.b.index) - this.b.price) <= 0) target = null;
    target ??= this.resolveTarget(
      {
        type: 'pool',
        poolType: wantSide === 'sell-side' ? 'swing-low' : 'swing-high',
        timeframe: tf,
        which: 'nearest',
      },
      wantSide,
    );
    target ??= this.roundNumberPool(wantSide, tf);
    if (!target) {
      this.b.walk(this.bars(event.bars, tf), ((direction === 'down' ? -1 : 1) * (0.3 * a)) / tfMinutes(tf));
      this.record({
        specId: event.id,
        type: 'deliver',
        label: event.label,
        timeframe: tf,
        startIndex: start,
        refs: [],
        resolution: null,
        detail: { reached: false },
      });
      return;
    }
    // Release whatever stands between price and the target, then take the intermediate pools in order.
    for (const guardOwner of this.zones) this.b.clearGuard(`${guardOwner.id}:respect`);
    const s = this.sign(target.side);
    const total = this.bars(event.bars, tf);
    const volScale = clamp(1.15 - event.efficiency, 0.3, 0.9);
    const finalLevel = this.levelAt(target, this.b.index + total);
    const blockers = this.b.clearGuardsBetween(this.b.price, finalLevel - s * 0.05 * a);
    const intermediates = this.pools
      .filter(
        (pool) =>
          pool !== target &&
          pool.state === 'resting' &&
          pool.side === target.side &&
          s * (pool.level - this.b.price) > 0 &&
          s * (finalLevel - pool.level) > 0,
      )
      .sort((x, y) => s * (x.level - y.level));
    void blockers;
    const legs = intermediates.length + 1;
    const taken: string[] = [];
    for (const pool of intermediates) {
      this.b.clearGuard(pool.id);
      const reach = pool.level + s * this.u(0.05, 0.25) * a;
      // The arrival minute wicks through the pool and closes back inside it.
      const index = this.b.bridge(Math.round(total / legs), pool.level - s * this.u(0.02, 0.1) * a, { volScale }) - 1;
      this.pin(target.side, index, reach);
      pool.state = 'swept';
      pool.takenAt = index;
      taken.push(pool.id);
      const barEnd = this.closeBackInside(pool, tf, reach);
      this.interactions.push({
        id: this.id('interaction'),
        specId: event.id,
        poolId: pool.id,
        resolution: 'sweep',
        hybridSequence: null,
        startIndex: index,
        extremeIndex: index,
        extremePrice: reach,
        endIndex: barEnd,
        timeframe: tf,
        failed: false,
        trap: false,
      });
      // A pause and a shallow bounce before the next leg.
      this.b.bridge(this.bars(this.u(2, 4), tf), reach - s * this.u(0.3, 0.6) * a, { volScale: 0.8 });
    }
    this.b.clearGuard(target.id);
    const penetration = this.u(0.05, 0.3) * a;
    const reachLevel = this.levelAt(target, this.b.index + Math.round(total / legs)) + s * penetration;
    const index =
      this.b.bridge(
        Math.round(total / legs),
        this.levelAt(target, this.b.index + Math.round(total / legs)) - s * this.u(0.02, 0.12) * a,
        { volScale },
      ) - 1;
    this.pin(target.side, index, reachLevel);
    target.state = 'swept';
    target.takenAt = index;
    const arrivalEnd = this.closeBackInside(target, tf, reachLevel);
    this.interactions.push({
      id: this.id('interaction'),
      specId: event.id,
      poolId: target.id,
      resolution: 'sweep',
      hybridSequence: null,
      startIndex: index,
      extremeIndex: index,
      extremePrice: reachLevel,
      endIndex: arrivalEnd,
      timeframe: tf,
      failed: false,
      trap: false,
    });
    if (this.plan?.outcome === 'open') {
      const reached = this.plan.direction === 'short' ? reachLevel <= this.plan.target : reachLevel >= this.plan.target;
      if (reached) {
        this.plan.outcome = 'target';
        this.plan.exitIndex = index;
      } else {
        this.plan.target = this.levelAt(target, index);
        this.plan.outcome = 'target';
        this.plan.exitIndex = index;
      }
    }
    for (const pool of this.pools) this.b.clearGuard(`${pool.id}:extreme`);
    this.record({
      specId: event.id,
      type: 'deliver',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      refs: [target.id, ...taken],
      resolution: null,
      detail: { reached: true, intermediate: taken.length, efficiency: event.efficiency },
    });
  }

  /**
   * Finishes the event-timeframe bar of an arrival with a close back inside the pool, so a delivery that reaches a
   * pool reads as a sweep on the chart timeframe too. Returns the index after the bar.
   */
  private closeBackInside(pool: RealizedPool, tf: TimeframeId, extreme: number): number {
    const a = this.atr(tf);
    const s = this.sign(pool.side);
    const end = this.b.nextBoundary(this.b.index, tf);
    if (end > this.b.index) {
      const level = this.levelAt(pool, end);
      this.b.bridge(end - this.b.index, level - s * this.u(0.08, 0.25) * a, this.bound(pool.side, extreme));
    }
    return this.b.index;
  }

  /** With no pool left ahead, the next round number is the draw: big figures attract resting orders. */
  private roundNumberPool(side: LiquiditySide, tf: TimeframeId): RealizedPool | null {
    const a = this.atr(tf);
    const s = this.sign(side);
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(a * 4, 1e-12))));
    const step =
      [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((candidate) => candidate >= a * 2) ??
      magnitude * 10;
    let level = s > 0 ? Math.ceil(this.b.price / step) * step : Math.floor(this.b.price / step) * step;
    if (Math.abs(level - this.b.price) < 1.5 * a) level += s * step;
    return this.addPool({
      specId: null,
      poolType: 'round-number',
      side,
      tier: 'external',
      zone: this.zoneOf(level),
      level,
      line: null,
      timeframe: tf,
      touches: [],
      formedAt: this.focusFrom,
      confirmedAt: this.focusFrom,
      state: 'resting',
      takenAt: null,
      engineered: false,
      minor: false,
    });
  }

  // ---- consolidate and divergence ----------------------------------------------------------------------------------

  private consolidate(event: ConsolidateEvent) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const start = this.b.index;
    const center = this.b.price;
    const half = (event.heightAtr * a) / 2;
    this.b.walk(this.bars(event.bars, tf), 0, {
      volScale: 0.55,
      ceiling: center + half,
      floor: center - half,
      meanReversion: { center, kappa: 0.01 },
    });
    const range = this.extremes(start, this.b.index);
    this.zones.push(
      freshZone({
        id: this.id('consolidation'),
        specId: event.id,
        role: 'consolidation',
        arrayType: 'bpr',
        direction: 'bullish',
        top: range.high,
        bottom: range.low,
        timeframe: tf,
        formedAt: start,
        confirmedAt: this.b.index,
      }),
    );
    this.record({
      specId: event.id,
      type: 'consolidate',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      refs: [],
      resolution: null,
      detail: { heightAtr: Number(((range.high - range.low) / a).toFixed(2)) },
    });
  }

  private divergence(event: DivergenceEvent) {
    const target =
      this.interactions.find((interaction) => interaction.id === this.mainInteractionId) ??
      this.interactions[this.interactions.length - 1];
    if (target) this.smt = { interactionId: target.id, extreme: event.extreme, leader: event.leader };
    this.record({
      specId: event.id,
      type: 'smt-divergence',
      label: event.label,
      timeframe: event.timeframe,
      startIndex: this.b.index,
      refs: target ? [target.id] : [],
      resolution: null,
      detail: { extreme: event.extreme, leader: event.leader },
    });
  }

  // ---- aftermath -------------------------------------------------------------------------------------------------------

  aftermath() {
    const tf = this.s.mainTimeframe;
    const a = this.atr(tf);
    const start = this.b.index;
    this.b.clearAllGuards();
    const drift = this.bias === 'down' ? -0.08 : this.bias === 'up' ? 0.08 : 0;
    const bounce = this.bias === 'down' ? 1 : -1;
    // A first reaction away from the delivered pool, then calmer trade.
    this.b.bridge(this.bars(this.u(2, 4), tf), this.b.price + bounce * this.u(0.3, 0.8) * a, { volScale: 0.9 });
    this.b.walk(this.bars(this.u(12, 24), tf), (drift * a) / tfMinutes(tf), { volScale: 0.9 });
    this.record({
      specId: 'aftermath',
      type: 'aftermath',
      label: null,
      timeframe: tf,
      startIndex: start,
      refs: [],
      resolution: null,
      detail: {},
    });
  }

  // ---- Price Action Library: candles, structure, patterns ---------------------------------------------------

  /** BOS, CHoCH or MSS for a break in `direction`, from what happened before (structure mode). */
  private breakKind(direction: VerticalDirection): StructureBreakKind {
    const swept = this.lastTakeExtreme;
    // A shift: the break comes right after liquidity was taken on the other side.
    if (swept && (swept.side === 'buy-side') === (direction === 'down')) return 'mss';
    if (this.trend !== null && this.trend !== direction) return 'choch';
    return 'bos';
  }

  /** Records a structure break of a flat pool's level at `index` (structure mode). */
  private recordStructureBreak(
    specId: string,
    pool: RealizedPool,
    direction: VerticalDirection,
    kind: StructureBreakKind,
    index: number,
    tf: TimeframeId,
    withDisplacement: boolean,
  ) {
    const side = pool.side === 'buy-side' ? 'high' : 'low';
    const swing =
      this.swings.find((candidate) => candidate.side === side && Math.abs(candidate.price - pool.level) < 1e-9) ??
      this.addSwing(
        side,
        pool.level,
        pool.touches[pool.touches.length - 1] ?? pool.formedAt,
        pool.minor ? 'minor' : 'intermediate',
        pool.tier,
        pool.timeframe,
      );
    this.breaks.push({
      id: this.id('break'),
      specId,
      kind,
      direction,
      level: pool.level,
      swingId: swing.id,
      index,
      withDisplacement,
      scope: pool.tier,
      timeframe: tf,
    });
  }

  /** A short-term high or low formed on the spot, for takes of fresh liquidity (`fresh-high` / `fresh-low`). */
  private freshPool(side: LiquiditySide, tf: TimeframeId, specId: string): RealizedPool {
    const a = this.atr(tf);
    const s = this.sign(side);
    const level = this.b.price + s * this.u(0.25, 0.45) * a;
    this.releaseOpposing(level + s * 0.02 * a);
    this.b.bridge(this.bars(this.u(1.5, 3), tf), level - s * 0.08 * a, this.bound(side, level));
    const index = this.b.bridge(1, level - s * this.u(0.1, 0.22) * a, this.bound(side, level)) - 1;
    this.pin(side, index, level);
    this.b.bridge(
      this.bars(this.u(1.5, 2.5), tf),
      level - s * this.u(0.3, 0.5) * a,
      this.bound(side, level - s * 0.02 * a),
    );
    const pool = this.addPool({
      specId,
      poolType: side === 'buy-side' ? 'swing-high' : 'swing-low',
      side,
      tier: 'internal',
      zone: this.zoneOf(level),
      level,
      line: null,
      timeframe: tf,
      touches: [index],
      formedAt: index,
      confirmedAt: index + 2 * tfMinutes(tf),
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: true,
    });
    this.guard(pool.id, side, level);
    return pool;
  }

  /**
   * Writes one candle of `tf` from the current price: it reaches `high` and `low` exactly (pinned) and closes at
   * `close`. `highFirst` sets the order of the extremes (a bearish candle usually tops first).
   */
  private writeCandle(tf: TimeframeId, high: number, low: number, close: number, highFirst: boolean) {
    const n = tfMinutes(tf);
    const start = this.b.index;
    const span = Math.max(high - low, 1e-9);
    const bounds: StepOptions = { ceiling: high, floor: low };
    const first = Math.max(1, Math.round(n * this.u(0.2, 0.36)));
    const second = Math.max(first + 1, Math.min(n - 1, Math.round(n * this.u(0.55, 0.78))));
    const leg = (minutes: number, extreme: number) => {
      const inward = extreme === high ? -1 : 1;
      if (minutes > 1) this.b.bridge(minutes - 1, extreme + inward * this.u(0.06, 0.16) * span, bounds);
      const index = this.b.bridge(1, extreme + inward * this.u(0.04, 0.14) * span, bounds) - 1;
      if (extreme === high) this.b.pinHigh(index, high);
      else this.b.pinLow(index, low);
    };
    leg(first, highFirst ? high : low);
    leg(second - first, highFirst ? low : high);
    const remaining = start + n - this.b.index;
    if (remaining > 0) this.b.bridge(remaining, close, bounds);
  }

  /** Runs to `price` over `minutes` bars and makes it the extreme of the last one; returns that bar's index. */
  private turn(price: number, extreme: 'high' | 'low', minutes: number, tf: TimeframeId): number {
    const a = this.atr(tf);
    const side: LiquiditySide = extreme === 'high' ? 'buy-side' : 'sell-side';
    const s = this.sign(side);
    this.releaseOpposing(price + s * 0.02 * a);
    const m = Math.max(2, Math.round(minutes));
    this.b.bridge(m - 1, price - s * this.u(0.05, 0.16) * a, this.bound(side, price));
    const index = this.b.bridge(1, price - s * this.u(0.08, 0.22) * a, this.bound(side, price)) - 1;
    this.pin(side, index, price);
    return index;
  }

  /** Impulsive candles of `tf` moving `move` in direction `s`, each clear of the candle two back (fair value gaps). */
  private impulseLeg(tf: TimeframeId, s: 1 | -1, move: number, candles: number) {
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    this.align(tf);
    const start = this.b.index;
    const before = this.extremes(Math.max(0, start - n), start);
    const weights = DISPLACEMENT_WEIGHTS[clamp(candles, 1, 5)] ?? [1];
    const gap = Math.max(this.s.fvgMinGapAtr, 0.08) * a;
    const extremes: { high: number; low: number }[] = [];
    for (let candle = 0; candle < weights.length; candle++) {
      const candleStart = this.b.index;
      const open = this.b.price;
      const close = open + s * move * weights[candle]!;
      const options: StepOptions = { volScale: 0.5, wickScale: 0.6 };
      const twoBack = candle >= 2 ? extremes[candle - 2] : candle === 1 ? before : null;
      if (s < 0) {
        options.ceiling = open + 0.1 * a;
        if (twoBack) options.ceiling = Math.min(options.ceiling, twoBack.low - gap);
      } else {
        options.floor = open - 0.1 * a;
        if (twoBack) options.floor = Math.max(options.floor, twoBack.high + gap);
      }
      this.b.bridge(n, close, options);
      const range = this.extremes(candleStart, this.b.index);
      extremes.push({ high: range.high, low: range.low });
    }
    return { start, end: this.b.index };
  }

  private pattern(record: Omit<RealizedPattern, 'id'>): RealizedPattern {
    const pattern = { ...record, id: this.id('pattern') };
    this.patterns.push(pattern);
    return pattern;
  }

  /**
   * A sweep or grab drawn as a candle formation: a pin bar (one long-wicked bar), an engulfing pair, a morning or
   * evening star, or the power of three of the next higher timeframe's candle (open, manipulation, expansion).
   */
  private shapedWick(
    event: TakeLiquidityEvent,
    pool: RealizedPool,
    resolution: 'sweep' | 'grab',
    news: NewsEventSpec | null,
  ): RealizedInteraction {
    const shape = event.candle ?? 'pin-bar';
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const bars: number[] = [];
    let firstOpen = this.b.price;
    let firstClose = this.b.price;
    let htf: TimeframeId = tf;
    let htfStart = -1;
    if (shape === 'engulfing' || shape === 'star') {
      // Back off so the first candle has room to drive into the level.
      const near = this.levelAt(pool, this.b.index);
      const backOff = (shape === 'star' ? this.u(0.8, 1.05) : this.u(0.45, 0.65)) * a;
      this.b.bridge(this.bars(this.u(1.5, 2.5), tf), near - s * backOff, this.bound(pool.side, near - s * 0.05 * a));
      this.align(tf, this.bound(pool.side, near - s * 0.05 * a));
      const c1Start = this.b.index;
      firstOpen = this.b.price;
      const level1 = this.levelAt(pool, c1Start + n);
      firstClose = level1 - s * this.u(0.06, 0.14) * a;
      // The first candle drives into the level; the side it opened on stays tight.
      const tight: StepOptions =
        pool.side === 'sell-side' ? { ceiling: firstOpen + 0.06 * a } : { floor: firstOpen - 0.06 * a };
      this.b.bridge(n, firstClose, { ...this.bound(pool.side, level1 - s * 0.02 * a), ...tight });
      bars.push(c1Start);
    } else if (shape === 'power-of-three') {
      htf = higherTimeframe(tf);
      const near = this.levelAt(pool, this.b.index);
      this.align(htf, this.bound(pool.side, near - s * 0.03 * a));
      htfStart = this.b.index;
      firstOpen = this.b.price;
      bars.push(htfStart);
    }
    // The wick bar.
    const barStart = this.b.index;
    const barOpen = this.b.price;
    if (shape !== 'power-of-three') bars.push(barStart);
    const atStart = this.levelAt(pool, barStart);
    const atEnd = this.levelAt(pool, barStart + n);
    const level = pool.line
      ? pool.side === 'sell-side'
        ? Math.max(atStart, atEnd)
        : Math.min(atStart, atEnd)
      : pool.level;
    let [minPen, maxPen] = event.penetrationAtr;
    if (resolution === 'grab') maxPen = Math.min(maxPen, 0.3);
    if (shape === 'pin-bar') {
      minPen = Math.max(minPen, 0.35);
      maxPen = Math.min(1, Math.max(maxPen, 0.8));
    }
    minPen = Math.min(minPen, maxPen * 0.6);
    let penetration = this.u(minPen, maxPen) * a * (news ? 1.3 : 1);
    const blocker = this.pools.find(
      (other) =>
        other !== pool &&
        other.state === 'resting' &&
        other.side === pool.side &&
        s * (this.levelAt(other, barStart) - level) > 0,
    );
    if (blocker) penetration = Math.min(penetration, Math.abs(this.levelAt(blocker, barStart) - level) * 0.7);
    this.b.clearGuard(pool.id);
    const extremePrice = level + s * penetration;
    const close =
      shape === 'pin-bar'
        ? barOpen - s * this.u(0.05, 0.14) * a
        : shape === 'engulfing'
          ? firstOpen - s * this.u(0.08, 0.2) * a
          : shape === 'star'
            ? barOpen - s * this.u(0.02, 0.08) * a
            : level - s * this.u(0.15, 0.35) * a;
    // The far side of the wick bar stays tight: a pin bar closes near its end, a star's middle candle is small.
    const capGap = (shape === 'star' ? 0.12 : shape === 'power-of-three' ? 0.25 : 0.05) * a;
    const capPrice =
      pool.side === 'sell-side'
        ? Math.max(close + capGap, barOpen + 0.04 * a)
        : Math.min(close - capGap, barOpen - 0.04 * a);
    const cap: StepOptions = pool.side === 'sell-side' ? { ceiling: capPrice } : { floor: capPrice };
    const both: StepOptions = { ...cap, ...this.bound(pool.side, extremePrice) };
    const wickAt = n === 1 ? 0 : Math.max(0, Math.round((n - 1) * this.u(0.25, 0.55)));
    if (wickAt > 0)
      this.b.bridge(wickAt, level - s * this.u(0.02, 0.1) * a, { ...cap, ...this.bound(pool.side, level) });
    if (news) this.b.volMultiplier *= 1 + news.jumpAtr * 0.25;
    const extremeIndex = this.b.bridge(1, level + s * penetration * this.u(-0.4, 0.2), both) - 1;
    this.pin(pool.side, extremeIndex, extremePrice);
    this.releaseOpposing(close - s * 0.05 * a);
    const remaining = barStart + n - this.b.index;
    if (remaining > 0) this.b.bridge(remaining, close, both);
    if (news) this.b.volMultiplier /= 1 + news.jumpAtr * 0.25;
    if (shape === 'star') {
      // Third candle: closes beyond the middle of the first candle's body.
      const c3Start = this.b.index;
      bars.push(c3Start);
      const c3Close = (firstOpen + firstClose) / 2 - s * this.u(0.12, 0.3) * a;
      const keep: StepOptions =
        pool.side === 'sell-side'
          ? { floor: this.b.price - 0.06 * a, ceiling: c3Close + 0.08 * a }
          : { ceiling: this.b.price + 0.06 * a, floor: c3Close - 0.08 * a };
      this.b.bridge(n, c3Close, keep);
    } else if (shape === 'power-of-three') {
      // The rest of the higher-timeframe candle expands away from the manipulation and closes near its far end.
      const rest = htfStart + tfMinutes(htf) - this.b.index;
      if (rest > 0) {
        const htfClose = firstOpen - s * this.u(0.9, 1.4) * a;
        this.b.bridge(
          rest,
          htfClose,
          pool.side === 'sell-side'
            ? { floor: extremePrice + 0.1 * a, ceiling: htfClose + 0.08 * a }
            : { ceiling: extremePrice - 0.1 * a, floor: htfClose - 0.08 * a },
        );
      }
    }
    pool.state = resolution === 'sweep' ? 'swept' : 'grabbed';
    pool.takenAt = extremeIndex;
    this.b.setGuard(
      `${pool.id}:extreme`,
      pool.side === 'buy-side' ? { ceiling: extremePrice, floor: null } : { ceiling: null, floor: extremePrice },
    );
    this.lastTakeExtreme = { price: extremePrice, side: pool.side, poolId: pool.id };
    this.bias = pool.side === 'buy-side' ? 'down' : 'up';
    if (event.rejectionBlock) this.rejectionBlock(event, pool, barStart, tf, extremePrice);
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution,
      hybridSequence: null,
      startIndex: barStart,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    const reversal = pool.side === 'sell-side' ? 'bullish' : 'bearish';
    this.pattern({
      specId: event.id,
      patternId: shape === 'outside-bar' ? 'outside-bar' : shape,
      family: 'candle',
      direction: reversal,
      timeframe: htf,
      points:
        shape === 'power-of-three'
          ? [
              { index: htfStart, price: firstOpen, label: 'Open' },
              { index: extremeIndex, price: extremePrice, label: s < 0 ? 'Low' : 'High' },
              { index: this.b.index - 1, price: this.b.price, label: 'Close' },
            ]
          : [{ index: extremeIndex, price: extremePrice, label: 'Wick' }],
      bars,
      endIndex: this.b.index,
      confirmedAt: this.b.index,
      resolvePoolId: null,
    });
    return interaction;
  }

  /** Outside bar: one candle runs through the previous candle's near extreme, then closes beyond its far one. */
  private outsideBar(event: TakeLiquidityEvent, pool: RealizedPool): RealizedInteraction {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const opposite =
      this.pools.find(
        (candidate) =>
          candidate.specId === pool.specId && candidate.side !== pool.side && candidate.state === 'resting',
      ) ?? null;
    this.align(tf, this.bound(pool.side, pool.level - s * 0.02 * a));
    const barStart = this.b.index;
    const open = this.b.price;
    const level = pool.level;
    const penetration =
      this.u(Math.max(0.08, event.penetrationAtr[0]), Math.max(0.15, Math.min(0.45, event.penetrationAtr[1]))) * a;
    const extremePrice = level + s * penetration;
    const far = opposite ? opposite.level : open - s * 0.8 * a;
    const close = far - s * this.u(0.08, 0.25) * a;
    this.b.clearGuard(pool.id);
    if (opposite) this.b.clearGuard(opposite.id);
    this.releaseOpposing(close - s * 0.1 * a);
    const bounds: StepOptions =
      pool.side === 'sell-side'
        ? { floor: extremePrice, ceiling: close + 0.06 * a }
        : { ceiling: extremePrice, floor: close - 0.06 * a };
    const first = Math.max(1, Math.round(n * this.u(0.2, 0.4)));
    if (first > 1) this.b.bridge(first - 1, level - s * this.u(0.02, 0.1) * a, bounds);
    const extremeIndex = this.b.bridge(1, level + s * penetration * this.u(-0.2, 0.3), bounds) - 1;
    this.pin(pool.side, extremeIndex, extremePrice);
    const remaining = barStart + n - this.b.index;
    if (remaining > 0) this.b.bridge(remaining, close, bounds);
    pool.state = 'swept';
    pool.takenAt = extremeIndex;
    if (opposite) {
      opposite.state = 'broken';
      opposite.takenAt = this.b.index - 1;
      this.b.setGuard(
        `${opposite.id}:accept`,
        opposite.side === 'buy-side'
          ? { ceiling: null, floor: opposite.level - 0.25 * a }
          : { ceiling: opposite.level + 0.25 * a, floor: null },
      );
    }
    this.b.setGuard(
      `${pool.id}:extreme`,
      pool.side === 'buy-side' ? { ceiling: extremePrice, floor: null } : { ceiling: null, floor: extremePrice },
    );
    this.lastTakeExtreme = { price: extremePrice, side: pool.side, poolId: pool.id };
    this.bias = pool.side === 'buy-side' ? 'down' : 'up';
    this.trend = this.bias;
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution: 'hybrid',
      hybridSequence: ['sweep', 'breakout'],
      startIndex: barStart,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    const reference = this.patterns.find((candidate) => candidate.specId === pool.specId);
    this.pattern({
      specId: event.id,
      patternId: 'outside-bar',
      family: 'candle',
      direction: pool.side === 'sell-side' ? 'bullish' : 'bearish',
      timeframe: tf,
      points: [{ index: extremeIndex, price: extremePrice, label: 'Sweep' }],
      bars: [reference?.bars[0] ?? barStart - n, barStart],
      endIndex: this.b.index,
      confirmedAt: this.b.index,
      resolvePoolId: opposite?.id ?? null,
    });
    return interaction;
  }

  /** Reclaim with impulsive legs: a gap on the way out and a gap on the way back; their overlap is a BPR. */
  private imbalancedReclaim(event: TakeLiquidityEvent, pool: RealizedPool): RealizedInteraction {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(pool.side);
    const start = this.b.index;
    const level = this.levelAt(pool, start);
    this.b.clearGuard(pool.id);
    this.releaseOpposing(level + s * 1.8 * a);
    const depth = this.u(1.0, 1.35) * a;
    const out = this.impulseLeg(tf, s, Math.abs(level + s * depth - this.b.price), 3);
    // One bar accepted beyond the level.
    this.b.bridge(
      n,
      this.b.price - s * this.u(0.05, 0.2) * a,
      s > 0 ? { floor: level + 0.12 * a } : { ceiling: level - 0.12 * a },
    );
    const beyond = this.extremes(start, this.b.index);
    const extremeIndex = s > 0 ? beyond.highIndex : beyond.lowIndex;
    const extremePrice = s > 0 ? beyond.high : beyond.low;
    // Back through the level and the first leg's gap.
    const back = this.impulseLeg(tf, s > 0 ? -1 : 1, Math.abs(this.b.price - (level - s * this.u(0.5, 0.75) * a)), 3);
    pool.state = 'reclaimed';
    pool.takenAt = extremeIndex;
    this.b.setGuard(
      `${pool.id}:extreme`,
      pool.side === 'buy-side' ? { ceiling: extremePrice, floor: null } : { ceiling: null, floor: extremePrice },
    );
    this.lastTakeExtreme = { price: extremePrice, side: pool.side, poolId: pool.id };
    this.bias = pool.side === 'buy-side' ? 'down' : 'up';
    this.trend = this.bias;
    this.balancedPriceRange(event, tf, out.start, back.end, pool.side === 'sell-side' ? 'bullish' : 'bearish');
    const interaction: RealizedInteraction = {
      id: this.id('interaction'),
      specId: event.id,
      poolId: pool.id,
      resolution: 'reclaim',
      hybridSequence: null,
      startIndex: start,
      extremeIndex,
      extremePrice,
      endIndex: this.b.index,
      timeframe: tf,
      failed: false,
      trap: false,
    };
    this.interactions.push(interaction);
    return interaction;
  }

  /** The overlap of a bearish and a bullish gap in [from, to), as a balanced price range. */
  private balancedPriceRange(
    event: TakeLiquidityEvent,
    tf: TimeframeId,
    from: number,
    to: number,
    direction: 'bullish' | 'bearish',
  ) {
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const bars = this.timeframeBars(tf, from - 2 * n, to);
    const gaps = findFvgs(bars.columns, bars.indexOf(from), bars.indexOf(to - 1), 0.02 * a);
    let best: { top: number; bottom: number; index: number } | null = null;
    for (const bear of gaps.filter((gap) => gap.direction === 'bearish')) {
      for (const bull of gaps.filter((gap) => gap.direction === 'bullish')) {
        const top = Math.min(bear.top, bull.top);
        const bottom = Math.max(bear.bottom, bull.bottom);
        if (top - bottom > 0.04 * a && (!best || top - bottom > best.top - best.bottom))
          best = { top, bottom, index: Math.max(bear.index, bull.index) };
      }
    }
    if (!best) return;
    this.zones.push(
      freshZone({
        id: this.id('bpr'),
        specId: event.id,
        role: 'array',
        arrayType: 'bpr',
        direction,
        top: best.top,
        bottom: best.bottom,
        timeframe: tf,
        formedAt: bars.start(best.index - 1),
        confirmedAt: bars.start(best.index + 1) + n,
      }),
    );
  }

  /** Displacement candles that open beyond the previous close: the body gap is a volume imbalance. */
  private volumeImbalanceGap(
    event: DisplacementEvent,
    tf: TimeframeId,
    s: 1 | -1,
    candleExtremes: { high: number; low: number }[],
    candle: number,
  ) {
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const previousClose = this.b.price;
    const gap = this.u(0.05, 0.12) * a;
    // The previous candle's wick reaches past the gap: wicks overlap while bodies do not.
    const reach = previousClose + s * (gap + this.u(0.03, 0.08) * a);
    const previous = candleExtremes[candle - 1];
    if (s > 0) {
      this.b.pinHigh(this.b.index - 1, reach);
      if (previous) previous.high = Math.max(previous.high, reach);
    } else {
      this.b.pinLow(this.b.index - 1, reach);
      if (previous) previous.low = Math.min(previous.low, reach);
    }
    this.b.gap(s * gap);
    this.zones.push(
      freshZone({
        id: this.id('vi'),
        specId: event.id,
        role: 'array',
        arrayType: 'volume-imbalance',
        direction: s > 0 ? 'bullish' : 'bearish',
        top: Math.max(previousClose, previousClose + s * gap),
        bottom: Math.min(previousClose, previousClose + s * gap),
        timeframe: tf,
        formedAt: this.b.index,
        confirmedAt: this.b.index + n,
      }),
    );
  }

  /** The swept candle's wick beyond its body: a rejection block. */
  private rejectionBlock(
    event: TakeLiquidityEvent,
    pool: RealizedPool,
    barStart: number,
    tf: TimeframeId,
    extreme: number,
  ) {
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const end = Math.min(this.b.index, barStart + n);
    const open = this.b.open[barStart]!;
    const close = this.b.close[end - 1]!;
    const buySide = pool.side === 'buy-side';
    let top = buySide ? extreme : Math.min(open, close);
    let bottom = buySide ? Math.max(open, close) : extreme;
    if (top - bottom < 0.15 * a) {
      if (buySide) bottom = top - 0.15 * a;
      else top = bottom + 0.15 * a;
    }
    this.zones.push(
      freshZone({
        id: this.id('rejection'),
        specId: event.id,
        role: 'array',
        arrayType: 'rejection-block',
        direction: buySide ? 'bearish' : 'bullish',
        top,
        bottom,
        timeframe: tf,
        formedAt: barStart,
        confirmedAt: end,
      }),
    );
  }

  /** The candle that tapped an order block becomes a propulsion block once it closes. */
  private propulsionBlock(event: RetraceEvent, zone: RealizedZone, tap: number, tf: TimeframeId) {
    const a = this.atr(tf);
    let barStart = tap;
    while (barStart > 0 && !this.b.isBoundary(barStart, tf)) barStart--;
    const bearish = zone.direction === 'bearish';
    this.align(tf, bearish ? { ceiling: zone.top + 0.02 * a } : { floor: zone.bottom - 0.02 * a });
    const end = this.b.index;
    const range = this.extremes(barStart, end);
    const open = this.b.open[barStart]!;
    const close = this.b.close[end - 1]!;
    let top = bearish ? range.high : Math.max(open, close);
    let bottom = bearish ? Math.min(open, close) : range.low;
    if (top - bottom < 0.15 * a) {
      if (bearish) bottom = top - 0.15 * a;
      else top = bottom + 0.15 * a;
    }
    this.zones.push(
      freshZone({
        id: this.id('propulsion'),
        specId: event.id,
        role: 'array',
        arrayType: 'propulsion-block',
        direction: zone.direction,
        top,
        bottom,
        timeframe: tf,
        formedAt: barStart,
        confirmedAt: end,
      }),
    );
  }

  /** The market reopens away from the last close: a new day opening gap. */
  private openingGap(event: OpeningGapEvent) {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const s = event.direction === 'up' ? 1 : -1;
    const start = this.b.index;
    const before = this.b.price;
    const size = event.sizeAtr * a * this.u(0.85, 1.15);
    this.releaseOpposing(before + s * (size + 0.4 * a));
    this.b.gap(s * size);
    const opened = this.b.price;
    // The first bars hold beyond the gap.
    this.b.bridge(
      this.bars(this.u(1.5, 3), tf),
      opened + s * this.u(0.15, 0.4) * a,
      s > 0 ? { floor: before + size * 0.6 } : { ceiling: before - size * 0.6 },
    );
    const zone = freshZone({
      id: this.id('ndog'),
      specId: event.id,
      role: 'array',
      arrayType: 'ndog',
      direction: s > 0 ? 'bullish' : 'bearish',
      top: Math.max(before, opened),
      bottom: Math.min(before, opened),
      timeframe: tf,
      formedAt: start,
      confirmedAt: start,
    });
    this.zones.push(zone);
    this.gaps.push({ index: start, from: before, to: opened, zoneId: zone.id });
    this.bias = event.direction;
    this.trend = event.direction;
    this.record({
      specId: event.id,
      type: 'opening-gap',
      label: event.label,
      timeframe: tf,
      startIndex: start,
      refs: [zone.id],
      resolution: null,
      detail: { direction: event.direction, sizeAtr: Number((size / a).toFixed(2)) },
    });
  }

  // ---- builds: candle formations ------------------------------------------------------------------------------

  /** A reference candle (candle range), a mother bar with inside bars, or a doji; its high and low become pools. */
  private buildCandle(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const s = this.sign(event.side);
    this.align(tf);
    const start = this.b.index;
    const open = this.b.price;
    let high: number;
    let low: number;
    let close: number;
    if (event.pattern === 'doji') {
      const range = this.u(0.8, 1.15) * a;
      high = open + this.u(0.38, 0.62) * range;
      low = high - range;
      close = open + this.u(-0.04, 0.04) * range;
    } else {
      const range = this.u(1.0, 1.45) * a;
      const body = this.u(0.5, 0.68) * range;
      close = open + s * body;
      const wicks = range - body;
      const far = clamp(this.u(0.25, 0.6) * wicks, 0.1 * range, wicks - 0.05 * range);
      if (s > 0) {
        high = close + far;
        low = open - (wicks - far);
      } else {
        low = close - far;
        high = open + (wicks - far);
      }
    }
    this.releaseOpposing(high + 0.02 * a);
    this.releaseOpposing(low - 0.02 * a);
    const highFirst = event.pattern === 'doji' ? this.r.next() < 0.5 : s < 0;
    this.writeCandle(tf, high, low, close, highFirst);
    const bars = [start];
    const points: RealizedPattern['points'] = [];
    if (event.pattern === 'inside-bar') {
      const count = clamp(Math.round(event.touches), 1, 3);
      const range = high - low;
      const top = high - 0.04 * range;
      const bottom = low + 0.04 * range;
      for (let k = 0; k < count; k++) {
        const o = this.b.price;
        const r = this.u(0.3, 0.55) * range;
        let lo = clamp(o - this.u(0.25, 0.75) * r, bottom, Math.min(o, top));
        const hi = clamp(lo + r, Math.max(o, bottom), top);
        if (hi - lo < 0.15 * range) lo = Math.max(bottom, hi - 0.15 * range);
        const c = lo + this.u(0.25, 0.75) * (hi - lo);
        bars.push(this.b.index);
        this.writeCandle(tf, hi, lo, c, this.r.next() < 0.5);
      }
      points.push({ index: start, price: high, label: 'Mother' });
    }
    const confirmedAt = this.b.index;
    const tier = event.tier;
    const highPool = this.addPool({
      specId: event.id,
      poolType: 'candle-high',
      side: 'buy-side',
      tier,
      zone: event.zone ?? this.zoneOf(high),
      level: high,
      line: null,
      timeframe: tf,
      touches: [start],
      formedAt: start,
      confirmedAt,
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: false,
      role: 'high',
    });
    const lowPool = this.addPool({
      specId: event.id,
      poolType: 'candle-low',
      side: 'sell-side',
      tier,
      zone: event.zone ?? this.zoneOf(low),
      level: low,
      line: null,
      timeframe: tf,
      touches: [start],
      formedAt: start,
      confirmedAt,
      state: 'resting',
      takenAt: null,
      engineered: true,
      minor: false,
      role: 'low',
    });
    this.guard(highPool.id, 'buy-side', high);
    this.guard(lowPool.id, 'sell-side', low);
    const breaksToward = event.pattern === 'candle-range' ? -s : s;
    this.pattern({
      specId: event.id,
      patternId: event.pattern === 'inside-bar' ? 'inside-bar' : event.pattern === 'doji' ? 'doji' : 'candle-range',
      family: 'candle',
      direction: breaksToward > 0 ? 'bullish' : 'bearish',
      timeframe: tf,
      points,
      bars,
      endIndex: this.b.index,
      confirmedAt,
      resolvePoolId: null,
    });
    return event.side === 'buy-side' ? [highPool.id, lowPool.id] : [lowPool.id, highPool.id];
  }

  // ---- builds: chart patterns ----------------------------------------------------------------------------------

  /** Minutes for a pattern leg: `share` of the event's duration, jittered. */
  private legMinutes(event: BuildLiquidityEvent, share: number): number {
    return Math.max(3, Math.round(this.bars(event.durationBars * share, event.timeframe) * this.u(0.85, 1.15)));
  }

  private patternPool(
    event: BuildLiquidityEvent,
    pool: Omit<RealizedPool, 'id' | 'specId' | 'timeframe' | 'state' | 'takenAt' | 'engineered'>,
  ): RealizedPool {
    const created = this.addPool({
      ...pool,
      specId: event.id,
      timeframe: event.timeframe,
      state: 'resting',
      takenAt: null,
      engineered: true,
    });
    if (created.line) {
      this.b.setGuard(
        created.id,
        created.side === 'buy-side'
          ? {
              ceiling: created.line.fromPrice,
              floor: null,
              slope: created.line.slope,
              anchorIndex: created.line.fromIndex,
            }
          : {
              ceiling: null,
              floor: created.line.fromPrice,
              slope: created.line.slope,
              anchorIndex: created.line.fromIndex,
            },
      );
    } else {
      this.guard(created.id, created.side, created.level);
    }
    return created;
  }

  /**
   * Converging lines would pin price at their apex while a later take waits for its window, so once the pattern
   * is drawn the line's guard stops sloping (the pool's line itself keeps its slope).
   */
  private freezeGuard(pool: RealizedPool) {
    const level = this.levelAt(pool, this.b.index);
    this.b.setGuard(
      pool.id,
      pool.side === 'buy-side' ? { ceiling: level, floor: null } : { ceiling: null, floor: level },
    );
  }

  /** Head and shoulders: a left shoulder, a head that sweeps it, a lower right shoulder, a neckline beneath. */
  private buildHeadAndShoulders(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const top: 'high' | 'low' = s > 0 ? 'high' : 'low';
    const trough: 'high' | 'low' = s > 0 ? 'low' : 'high';
    const start = this.b.price;
    const leftShoulder = start + s * this.u(0.9, 1.3) * a;
    const iLs = this.turn(leftShoulder, top, this.legMinutes(event, 0.17), tf);
    const firstTrough = leftShoulder - s * this.u(0.85, 1.2) * a;
    const iT1 = this.turn(firstTrough, trough, this.legMinutes(event, 0.15), tf);
    const shoulder = this.patternPool(event, {
      poolType: s > 0 ? 'swing-high' : 'swing-low',
      side: event.side,
      tier: 'internal',
      zone: this.zoneOf(leftShoulder),
      level: leftShoulder,
      line: null,
      touches: [iLs],
      formedAt: iLs,
      confirmedAt: iLs + 2 * n,
      minor: false,
      role: 'shoulder',
    });
    // The head runs the left shoulder's stops and closes back under it: a sweep.
    this.approach(shoulder, tf, 0.8);
    const head = this.wick(
      {
        id: event.id,
        type: 'take-liquidity',
        anchor: { type: 'focus-bar', index: 0 },
        timeframe: tf,
        label: null,
        target: { type: 'event-output', eventId: event.id },
        resolution: 'sweep',
        hybridSequence: null,
        penetrationAtr: [0.35, 0.65],
        closesBeyond: [0, 0],
        resolveWithinBars: 3,
        candle: null,
        rejectionBlock: false,
        imbalance: false,
        poi: null,
      },
      shoulder,
      'sweep',
      null,
      null,
    );
    const secondTrough = firstTrough + s * this.u(-0.12, 0.2) * a;
    const iT2 = this.turn(secondTrough, trough, this.legMinutes(event, 0.15), tf);
    let rightShoulder = leftShoulder + s * this.u(-0.3, 0.1) * a;
    rightShoulder =
      s > 0
        ? Math.min(rightShoulder, head.extremePrice - 0.3 * a)
        : Math.max(rightShoulder, head.extremePrice + 0.3 * a);
    const iRs = this.turn(rightShoulder, top, this.legMinutes(event, 0.17), tf);
    const slope = (secondTrough - firstTrough) / Math.max(1, iT2 - iT1);
    const neckAt = (index: number) => firstTrough + slope * (index - iT1);
    const neckline = this.patternPool(event, {
      poolType: 'neckline',
      side: event.side === 'buy-side' ? 'sell-side' : 'buy-side',
      tier: 'internal',
      zone: this.zoneOf(firstTrough),
      level: secondTrough,
      line: { fromIndex: iT1, fromPrice: firstTrough, slope },
      touches: [iT1, iT2],
      formedAt: iT1,
      confirmedAt: iRs + 2 * n,
      minor: false,
      role: 'neckline',
    });
    // Down toward the neckline, staying on the pattern's side of it.
    const toward = this.bars(this.u(3, 5), tf);
    this.b.bridge(toward, neckAt(this.b.index + toward) + s * this.u(0.25, 0.45) * a);
    this.pattern({
      specId: event.id,
      patternId: 'head-and-shoulders',
      family: 'chart',
      direction: s > 0 ? 'bearish' : 'bullish',
      timeframe: tf,
      points: [
        { index: iLs, price: leftShoulder, label: 'LS' },
        { index: iT1, price: firstTrough, label: '' },
        { index: head.extremeIndex, price: head.extremePrice, label: 'H' },
        { index: iT2, price: secondTrough, label: '' },
        { index: iRs, price: rightShoulder, label: 'RS' },
      ],
      bars: [],
      endIndex: this.b.index,
      confirmedAt: iRs + 2 * n,
      resolvePoolId: neckline.id,
    });
    return [neckline.id, shoulder.id];
  }

  /** Triple top: two equal tops and a neckline; the third top is the take that sweeps them. */
  private buildTripleTop(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const top: 'high' | 'low' = s > 0 ? 'high' : 'low';
    const trough: 'high' | 'low' = s > 0 ? 'low' : 'high';
    const level = this.b.price + s * this.u(0.9, 1.3) * a;
    const i1 = this.turn(level, top, this.legMinutes(event, 0.22), tf);
    const v1 = level - s * this.u(1.0, 1.4) * a;
    const iV1 = this.turn(v1, trough, this.legMinutes(event, 0.2), tf);
    const second = level - s * this.u(0, 0.06) * a;
    const i2 = this.turn(second, top, this.legMinutes(event, 0.22), tf);
    const v2 = v1 + s * this.u(-0.15, 0.2) * a;
    const iV2 = this.turn(v2, trough, this.legMinutes(event, 0.2), tf);
    const tops = this.patternPool(event, {
      poolType: s > 0 ? 'equal-highs' : 'equal-lows',
      side: event.side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(level),
      level: s > 0 ? Math.max(level, second) : Math.min(level, second),
      line: null,
      touches: [i1, i2],
      formedAt: i1,
      confirmedAt: i2 + 2 * n,
      minor: false,
      role: s > 0 ? 'high' : 'low',
    });
    const neckLevel = s > 0 ? Math.min(v1, v2) : Math.max(v1, v2);
    const neckline = this.patternPool(event, {
      poolType: 'neckline',
      side: event.side === 'buy-side' ? 'sell-side' : 'buy-side',
      tier: 'internal',
      zone: this.zoneOf(neckLevel),
      level: neckLevel,
      line: null,
      touches: [iV1, iV2],
      formedAt: iV1,
      confirmedAt: iV2 + 2 * n,
      minor: false,
      role: 'neckline',
    });
    this.pattern({
      specId: event.id,
      patternId: 'triple-top',
      family: 'chart',
      direction: s > 0 ? 'bearish' : 'bullish',
      timeframe: tf,
      points: [
        { index: i1, price: level, label: '1' },
        { index: iV1, price: v1, label: '' },
        { index: i2, price: second, label: '2' },
        { index: iV2, price: v2, label: '' },
      ],
      bars: [],
      endIndex: this.b.index,
      confirmedAt: iV2 + 2 * n,
      resolvePoolId: tops.id,
    });
    return [tops.id, neckline.id];
  }

  /** Ascending (buy-side) or descending (sell-side) triangle: a flat side touched three times, a sloped side twice. */
  private buildTriangle(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const flatSide: 'high' | 'low' = s > 0 ? 'high' : 'low';
    const slopedSide: 'high' | 'low' = s > 0 ? 'low' : 'high';
    const flat = this.b.price + s * this.u(0.8, 1.1) * a;
    const minutes = [0.17, 0.2, 0.18, 0.2, 0.17].map((share) => Math.max(3, this.legMinutes(event, share)));
    const start = this.b.index;
    const index = (leg: number) => start + minutes.slice(0, leg + 1).reduce((sum, m) => sum + m, 0) - 1;
    const firstLow = flat - s * this.u(1.2, 1.5) * a;
    const rise = this.u(0.55, 0.8) * a;
    const slope = (s * rise) / Math.max(1, index(3) - index(1));
    const lineAt = (i: number) => firstLow + slope * (i - index(1));
    const points: RealizedPattern['points'] = [];
    const touch = (leg: number, price: number, side: 'high' | 'low', label: string) => {
      const at = this.turn(price, side, minutes[leg]!, tf);
      points.push({ index: at, price, label });
      return at;
    };
    const a1 = touch(0, flat, flatSide, 'A');
    touch(1, firstLow, slopedSide, 'B');
    const c1 = touch(2, flat - s * this.u(0, 0.05) * a, flatSide, 'C');
    touch(3, lineAt(index(3)), slopedSide, 'D');
    const e1 = touch(4, flat - s * this.u(0, 0.05) * a, flatSide, 'E');
    const flatPool = this.patternPool(event, {
      poolType: s > 0 ? 'equal-highs' : 'equal-lows',
      side: event.side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(flat),
      level: flat,
      line: null,
      touches: [a1, c1, e1],
      formedAt: a1,
      confirmedAt: e1 + 2 * n,
      minor: false,
      role: s > 0 ? 'high' : 'low',
    });
    const line = this.patternPool(event, {
      poolType: 'trendline',
      side: event.side === 'buy-side' ? 'sell-side' : 'buy-side',
      tier: 'internal',
      zone: this.zoneOf(firstLow),
      level: lineAt(index(3)),
      line: { fromIndex: index(1), fromPrice: firstLow, slope },
      touches: [index(1), index(3)],
      formedAt: index(1),
      confirmedAt: index(3) + 2 * n,
      minor: false,
      role: 'line',
    });
    // A last swing toward the sloped side, then back up under the flat side.
    const back = this.bars(this.u(2, 4), tf);
    this.b.bridge(back, (flat + lineAt(this.b.index + back)) / 2);
    this.freezeGuard(line);
    this.pattern({
      specId: event.id,
      patternId: 'triangle',
      family: 'chart',
      direction: s > 0 ? 'bullish' : 'bearish',
      timeframe: tf,
      points,
      bars: [],
      endIndex: this.b.index,
      confirmedAt: e1 + 2 * n,
      resolvePoolId: flatPool.id,
    });
    return [flatPool.id, line.id];
  }

  /** Rising (buy-side) or falling (sell-side) wedge: two lines sloping the same way and converging. */
  private buildWedge(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const outer: 'high' | 'low' = s > 0 ? 'high' : 'low';
    const inner: 'high' | 'low' = s > 0 ? 'low' : 'high';
    const minutes = [0.18, 0.2, 0.2, 0.2, 0.18].map((share) => Math.max(3, this.legMinutes(event, share)));
    const start = this.b.index;
    const index = (leg: number) => start + minutes.slice(0, leg + 1).reduce((sum, m) => sum + m, 0) - 1;
    const span = Math.max(1, index(4) - index(0));
    const innerStart = this.b.price - s * this.u(0.2, 0.4) * a;
    const width0 = this.u(1.3, 1.6) * a;
    const width1 = this.u(0.5, 0.7) * a;
    const outerSlope = (s * this.u(0.5, 0.9) * a) / span;
    const innerSlope = outerSlope + (s * (width0 - width1)) / span;
    const innerAt = (i: number) => innerStart + innerSlope * (i - index(0));
    const outerAt = (i: number) => innerStart + s * width0 + outerSlope * (i - index(0));
    const points: RealizedPattern['points'] = [];
    const legs: ['inner' | 'outer', string][] = [
      ['inner', '1'],
      ['outer', '2'],
      ['inner', '3'],
      ['outer', '4'],
      ['inner', '5'],
    ];
    legs.forEach(([which, label], leg) => {
      const price = which === 'inner' ? innerAt(index(leg)) : outerAt(index(leg));
      const at = this.turn(price, which === 'inner' ? inner : outer, minutes[leg]!, tf);
      points.push({ index: at, price, label });
    });
    const outerPool = this.patternPool(event, {
      poolType: 'trendline',
      side: event.side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(outerAt(index(3))),
      level: outerAt(index(3)),
      line: { fromIndex: index(1), fromPrice: outerAt(index(1)), slope: outerSlope },
      touches: [index(1), index(3)],
      formedAt: index(1),
      confirmedAt: index(3) + 2 * n,
      minor: false,
      role: s > 0 ? 'upper' : 'lower',
    });
    const innerPool = this.patternPool(event, {
      poolType: 'trendline',
      side: event.side === 'buy-side' ? 'sell-side' : 'buy-side',
      tier: 'internal',
      zone: this.zoneOf(innerAt(index(4))),
      level: innerAt(index(4)),
      line: { fromIndex: index(0), fromPrice: innerAt(index(0)), slope: innerSlope },
      touches: [index(0), index(2), index(4)],
      formedAt: index(0),
      confirmedAt: index(4) + 2 * n,
      minor: false,
      role: s > 0 ? 'lower' : 'upper',
    });
    this.freezeGuard(outerPool);
    this.freezeGuard(innerPool);
    this.pattern({
      specId: event.id,
      patternId: 'wedge',
      family: 'chart',
      direction: s > 0 ? 'bearish' : 'bullish',
      timeframe: tf,
      points,
      bars: [],
      endIndex: this.b.index,
      confirmedAt: index(4) + 2 * n,
      resolvePoolId: outerPool.id,
    });
    return [outerPool.id, innerPool.id];
  }

  /** Bull (buy-side) or bear (sell-side) flag: a short counter-trend channel after a displacement (the pole). */
  private buildFlag(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const pole = [...this.displacements].reverse().find((record) => (record.direction === 'up') === s > 0);
    const poleTopIndex = (() => {
      if (!pole) return this.b.index - 1;
      const range = this.extremes(pole.startIndex, this.b.index);
      return s > 0 ? range.highIndex : range.lowIndex;
    })();
    const poleTop = s > 0 ? this.b.high[poleTopIndex]! : this.b.low[poleTopIndex]!;
    const poleBase = pole ? this.b.open[pole.startIndex]! : poleTop - s * 2 * a;
    const poleLength = Math.abs(poleTop - poleBase);
    const minutes = [0.25, 0.25, 0.25, 0.25].map((share) => Math.max(3, this.legMinutes(event, share)));
    const start = this.b.index;
    const index = (leg: number) => start + minutes.slice(0, leg + 1).reduce((sum, m) => sum + m, 0) - 1;
    const width = this.u(0.45, 0.7) * a;
    // Counter-trend drift, no deeper than half the pole.
    const depth = Math.min(this.u(0.3, 0.45) * poleLength, 0.5 * poleLength - width);
    const slope = (-s * Math.max(0.2 * a, depth)) / Math.max(1, index(3) - poleTopIndex);
    const upperAt = (i: number) => poleTop + slope * (i - poleTopIndex);
    const lowerAt = (i: number) => upperAt(i) - s * width;
    const points: RealizedPattern['points'] = [
      { index: pole?.startIndex ?? poleTopIndex, price: poleBase, label: 'Pole' },
      { index: poleTopIndex, price: poleTop, label: '' },
    ];
    const legs: ('lower' | 'upper')[] = ['lower', 'upper', 'lower', 'upper'];
    legs.forEach((which, leg) => {
      const price = which === 'lower' ? lowerAt(index(leg)) : upperAt(index(leg)) - s * this.u(0, 0.06) * a;
      const extreme: 'high' | 'low' = which === 'upper' ? (s > 0 ? 'high' : 'low') : s > 0 ? 'low' : 'high';
      const at = this.turn(price, extreme, minutes[leg]!, tf);
      points.push({ index: at, price, label: '' });
    });
    const upper = this.patternPool(event, {
      poolType: s > 0 ? 'channel-upper' : 'channel-lower',
      side: event.side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(upperAt(index(3))),
      level: upperAt(index(3)),
      line: { fromIndex: poleTopIndex, fromPrice: poleTop, slope },
      touches: [poleTopIndex, index(1), index(3)],
      formedAt: poleTopIndex,
      confirmedAt: index(3) + 2 * n,
      minor: false,
      role: s > 0 ? 'upper' : 'lower',
    });
    const lower = this.patternPool(event, {
      poolType: s > 0 ? 'channel-lower' : 'channel-upper',
      side: event.side === 'buy-side' ? 'sell-side' : 'buy-side',
      tier: 'internal',
      zone: this.zoneOf(lowerAt(index(2))),
      level: lowerAt(index(2)),
      line: { fromIndex: index(0), fromPrice: lowerAt(index(0)), slope },
      touches: [index(0), index(2)],
      formedAt: index(0),
      confirmedAt: index(2) + 2 * n,
      minor: false,
      role: s > 0 ? 'lower' : 'upper',
    });
    this.pattern({
      specId: event.id,
      patternId: 'flag',
      family: 'chart',
      direction: s > 0 ? 'bullish' : 'bearish',
      timeframe: tf,
      points,
      bars: [],
      endIndex: this.b.index,
      confirmedAt: index(3) + 2 * n,
      resolvePoolId: upper.id,
    });
    return [upper.id, lower.id];
  }

  /** Quasimodo: a high (the QM level) and the low after it; the take runs above the high, then breaks the low. */
  private buildQuasimodo(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const highSide: 'high' | 'low' = s > 0 ? 'high' : 'low';
    const lowSide: 'high' | 'low' = s > 0 ? 'low' : 'high';
    const level = this.b.price + s * this.u(0.9, 1.2) * a;
    const iH = this.turn(level, highSide, this.legMinutes(event, 0.4), tf);
    const low = level - s * this.u(1.0, 1.35) * a;
    const iL = this.turn(low, lowSide, this.legMinutes(event, 0.35), tf);
    const highPool = this.patternPool(event, {
      poolType: s > 0 ? 'swing-high' : 'swing-low',
      side: event.side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(level),
      level,
      line: null,
      touches: [iH],
      formedAt: iH,
      confirmedAt: iH + 2 * n,
      minor: false,
      role: s > 0 ? 'high' : 'low',
    });
    const lowPool = this.patternPool(event, {
      poolType: s > 0 ? 'swing-low' : 'swing-high',
      side: event.side === 'buy-side' ? 'sell-side' : 'buy-side',
      tier: 'internal',
      zone: this.zoneOf(low),
      level: low,
      line: null,
      touches: [iL],
      formedAt: iL,
      confirmedAt: iL + 2 * n,
      minor: false,
      role: s > 0 ? 'low' : 'high',
    });
    this.b.bridge(this.bars(this.u(3, 5), tf), low + s * this.u(0.4, 0.6) * a);
    this.pattern({
      specId: event.id,
      patternId: 'quasimodo',
      family: 'chart',
      direction: s > 0 ? 'bearish' : 'bullish',
      timeframe: tf,
      points: [
        { index: iH, price: level, label: 'QML' },
        { index: iL, price: low, label: '' },
      ],
      bars: [],
      endIndex: this.b.index,
      confirmedAt: iL + 2 * n,
      resolvePoolId: highPool.id,
    });
    return [highPool.id, lowPool.id];
  }

  /** Three drives: two pushes with shallow pullbacks; the third drive is the take that sweeps the second. */
  private buildThreeDrives(event: BuildLiquidityEvent): string[] {
    const tf = event.timeframe;
    const a = this.atr(tf);
    const n = tfMinutes(tf);
    const s = this.sign(event.side);
    const peak: 'high' | 'low' = s > 0 ? 'high' : 'low';
    const pullback: 'high' | 'low' = s > 0 ? 'low' : 'high';
    const d1 = this.b.price + s * this.u(0.9, 1.2) * a;
    const i1 = this.turn(d1, peak, this.legMinutes(event, 0.28), tf);
    const c1 = d1 - s * this.u(0.6, 0.85) * a;
    const iC1 = this.turn(c1, pullback, this.legMinutes(event, 0.2), tf);
    const d2 = d1 + s * this.u(0.35, 0.6) * a;
    const i2 = this.turn(d2, peak, this.legMinutes(event, 0.28), tf);
    let c2 = c1 + s * this.u(0.15, 0.35) * a;
    c2 = s > 0 ? Math.min(c2, d1 - 0.15 * a) : Math.max(c2, d1 + 0.15 * a);
    const iC2 = this.turn(c2, pullback, this.legMinutes(event, 0.2), tf);
    const second = this.patternPool(event, {
      poolType: s > 0 ? 'swing-high' : 'swing-low',
      side: event.side,
      tier: event.tier,
      zone: event.zone ?? this.zoneOf(d2),
      level: d2,
      line: null,
      touches: [i2],
      formedAt: i2,
      confirmedAt: i2 + 2 * n,
      minor: false,
      role: s > 0 ? 'high' : 'low',
    });
    this.pattern({
      specId: event.id,
      patternId: 'three-drives',
      family: 'chart',
      direction: s > 0 ? 'bearish' : 'bullish',
      timeframe: tf,
      points: [
        { index: i1, price: d1, label: '1' },
        { index: iC1, price: c1, label: '' },
        { index: i2, price: d2, label: '2' },
        { index: iC2, price: c2, label: '' },
      ],
      bars: [],
      endIndex: this.b.index,
      confirmedAt: iC2 + 2 * n,
      resolvePoolId: second.id,
    });
    return [second.id];
  }

  result(): Realization {
    return {
      pools: this.pools,
      zones: this.zones,
      swings: this.swings,
      breaks: this.breaks,
      interactions: this.interactions,
      displacements: this.displacements,
      events: this.events,
      news: this.news,
      plan: this.plan,
      smt: this.smt,
      focus: { from: this.focusFrom, to: this.b.index },
      mainInteractionId: this.mainInteractionId,
      dealingRange: this.dealingRange ? { high: this.dealingRange.high, low: this.dealingRange.low } : null,
      patterns: this.patterns,
      structure: this.s.structure,
      gaps: this.gaps,
    };
  }
}

/** Realizes the event list on the builder and returns what happened. */
export function realize(settings: RealizeSettings): Realization {
  const realizer = new Realizer(settings);
  realizer.context();
  settings.events.forEach((event, index) => realizer.run(event, index, settings.events.length));
  realizer.aftermath();
  realizer.settleYielded();
  return realizer.result();
}

/** True when a New York minute is inside any killzone or session of the default profile. */
export function sessionAt(minute: number): string | null {
  for (const window of DEFAULT_SESSION_PROFILE.windows)
    if (window.kind !== 'macro' && inWindow(minute, window.window)) return window.id;
  return null;
}

export { nyMinuteOfDay };
