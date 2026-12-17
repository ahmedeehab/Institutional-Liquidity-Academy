/**
 * Ground truth (Blueprint §14.1 steps 12–13): annotations with lifecycles, a narrative written from
 * what actually happened in the bars, and a QA report that re-measures every engineered event
 * against the rulebook's house definitions.
 */

import type {
  Annotation,
  AnnotationRelationType,
  BarColumns,
  InstrumentSpec,
  LiquidityClass,
  LiquidityScore,
  LiquidityScoreWeights,
  MarketCondition,
  ModelId,
  TimeframeId,
  UtcMs,
} from '../core';
import { formatPrice, TIMEFRAMES } from '../core';
import { aggregate, bucketStart, indexAtTime } from './bars';
import type { GroundTruthEvent, NarrativeStep, QaMismatch, ScenarioQaReport } from './bundle';
import { checkCandleFormation, checkChartPattern, patternName, zigzag } from './pattern-checks';
import type {
  RealizedEvent,
  RealizedInteraction,
  RealizedPattern,
  RealizedPool,
  RealizedZone,
  Realization,
} from './realize';
import { DEFAULT_SESSION_PROFILE, inWindow, nyMinuteOfDay } from './session-clock';

export interface GroundTruthInput {
  m1: BarColumns;
  realization: Realization;
  instrument: InstrumentSpec;
  correlated: InstrumentSpec | null;
  atr: (timeframe: TimeframeId) => number;
  conceptIds: string[];
  /** Spec ids of the events the concept is about (non-null labels). */
  focusSpecIds: Set<string>;
  scoreWeights: LiquidityScoreWeights;
  condition: MarketCondition | null;
  /** Reversal size, in ATR, of the swings structure mode labels (rulebook detection.zigzagAtr.intermediate). */
  swingAtr: number;
}

const POOL_LABELS: Record<string, { short: string; long: string }> = {
  'swing-high': { short: 'Swing H', long: 'Swing high — buy-side liquidity' },
  'swing-low': { short: 'Swing L', long: 'Swing low — sell-side liquidity' },
  'equal-highs': { short: 'EQH', long: 'Equal highs — engineered buy-side liquidity' },
  'equal-lows': { short: 'EQL', long: 'Equal lows — engineered sell-side liquidity' },
  'double-top': { short: 'Double top', long: 'Double top — buy-side liquidity above twin highs' },
  'double-bottom': { short: 'Double bottom', long: 'Double bottom — sell-side liquidity below twin lows' },
  'session-high': { short: 'Asia H', long: 'Asian session high — buy-side liquidity' },
  'session-low': { short: 'Asia L', long: 'Asian session low — sell-side liquidity' },
  'range-high': { short: 'Range H', long: 'Range high — buy-side liquidity' },
  'range-low': { short: 'Range L', long: 'Range low — sell-side liquidity' },
  trendline: { short: 'TL', long: 'Trendline liquidity' },
  'channel-upper': { short: 'Channel H', long: 'Upper channel line — buy-side liquidity' },
  'channel-lower': { short: 'Channel L', long: 'Lower channel line — sell-side liquidity' },
  'round-number': { short: 'Round number', long: 'Round number — resting orders cluster at big figures' },
  'candle-high': { short: 'Candle H', long: 'Candle high — buy-side liquidity' },
  'candle-low': { short: 'Candle L', long: 'Candle low — sell-side liquidity' },
  neckline: { short: 'Neckline', long: 'Neckline — stops rest beyond it' },
};

const ZONE_LABELS: Record<string, string> = {
  fvg: 'FVG',
  ifvg: 'IFVG',
  'order-block': 'OB',
  breaker: 'Breaker',
  'mitigation-block': 'Mitigation block',
  bpr: 'BPR',
  'volume-imbalance': 'VI',
  ndog: 'NDOG',
  nwog: 'NWOG',
  'rejection-block': 'RB',
  'propulsion-block': 'PB',
};

const VERBS: Record<LiquidityClass, AnnotationRelationType> = {
  sweep: 'sweeps',
  grab: 'grabs',
  reclaim: 'reclaims',
  breakout: 'breaks',
  hybrid: 'sweeps',
};

function clockLabel(time: UtcMs): string {
  const minute = nyMinuteOfDay(time);
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/** Session or killzone name for a time, e.g. "the New York AM killzone". */
export function sessionLabel(time: UtcMs): string | null {
  const minute = nyMinuteOfDay(time);
  for (const window of DEFAULT_SESSION_PROFILE.windows) {
    if (window.kind !== 'macro' && window.kind !== 'opening-range' && inWindow(minute, window.window))
      return window.label;
  }
  for (const transition of DEFAULT_SESSION_PROFILE.transitions) {
    if (inWindow(minute, transition.window))
      return transition.id === 'asia-to-london' ? 'the Asia-to-London handover' : 'the London-to-New York handover';
  }
  return null;
}

// ---- Measurement -----------------------------------------------------------------------------------------

export interface InteractionFeatures {
  penetrationAtr: number;
  closesBeyond: number;
  returnBars: number | null;
  heldBeyondAfter: number;
}

function levelAt(pool: RealizedPool, index: number): number {
  return pool.line ? pool.line.fromPrice + pool.line.slope * (index - pool.line.fromIndex) : pool.level;
}

/** Re-measures an interaction on its own timeframe's closes (rulebook §13.3 features). */
export function measureInteraction(
  interaction: RealizedInteraction,
  pool: RealizedPool,
  m1: BarColumns,
  tfBars: BarColumns,
  atr: number,
): InteractionFeatures {
  const level = levelAt(pool, interaction.extremeIndex);
  const s = pool.side === 'buy-side' ? 1 : -1;
  const first = indexAtTime(tfBars, m1.t[interaction.startIndex]!);
  const last = indexAtTime(
    tfBars,
    m1.t[Math.min(m1.length - 1, Math.max(interaction.startIndex, interaction.endIndex - 1))]!,
  );
  let closesBeyond = 0;
  let returnBars: number | null = null;
  let firstBeyond: number | null = null;
  for (let bar = first; bar <= last; bar++) {
    const close = tfBars.c[bar]!;
    if (s * (close - level) > 0) {
      closesBeyond++;
      firstBeyond ??= bar;
    } else if (firstBeyond !== null && returnBars === null) {
      returnBars = bar - firstBeyond;
    }
  }
  let heldBeyondAfter = 0;
  for (let bar = last + 1; bar < Math.min(tfBars.length, last + 4); bar++) {
    if (s * (tfBars.c[bar]! - level) > 0) heldBeyondAfter++;
  }
  return {
    penetrationAtr: Math.abs(interaction.extremePrice - level) / atr,
    closesBeyond,
    returnBars,
    heldBeyondAfter,
  };
}

// ---- Annotations ----------------------------------------------------------------------------------------------

export interface GroundTruthOutput {
  annotations: Annotation[];
  events: GroundTruthEvent[];
  narrative: NarrativeStep[];
  qa: ScenarioQaReport;
}

export function buildGroundTruth(input: GroundTruthInput): GroundTruthOutput {
  const { m1, realization: r, instrument, atr } = input;
  const time = (index: number) => m1.t[Math.max(0, Math.min(m1.length - 1, index))]!;
  const precision = instrument.pricePrecision;
  const price = (value: number) => formatPrice(value, precision);
  const tfCache = new Map<TimeframeId, BarColumns>();
  const tfBars = (timeframe: TimeframeId) => {
    let bars = tfCache.get(timeframe);
    if (!bars) {
      bars = timeframe === 'M1' ? m1 : aggregate(m1, timeframe);
      tfCache.set(timeframe, bars);
    }
    return bars;
  };
  const conceptFor = (specId: string | null) => (specId && input.focusSpecIds.has(specId) ? input.conceptIds : []);
  const annotations: Annotation[] = [];
  const poolById = new Map(r.pools.map((pool) => [pool.id, pool]));
  const mismatches: QaMismatch[] = [];
  let checks = 0;

  // Pools
  const shown = new Set<string>();
  for (const pool of r.pools) {
    const base = POOL_LABELS[pool.poolType] ?? { short: 'Liquidity', long: 'Liquidity pool' };
    const labels = pool.inducement
      ? { short: 'IDM', long: `Inducement (IDM) — ${base.long[0]?.toLowerCase()}${base.long.slice(1)}` }
      : base;
    const end = pool.takenAt;
    const touches = pool.touches.length;
    const geometry = pool.line
      ? {
          type: 'line' as const,
          a: { time: time(pool.formedAt), price: levelAt(pool, pool.formedAt) },
          b: { time: time(end ?? m1.length - 1), price: levelAt(pool, end ?? m1.length - 1) },
          extend: 'none' as const,
        }
      : { type: 'level' as const, price: pool.level, from: time(pool.formedAt), to: end === null ? null : time(end) };
    const score = liquidityScore(pool, input.scoreWeights, atr(pool.timeframe), instrument);
    annotations.push({
      id: pool.id,
      kind: 'pool',
      timeframe: pool.timeframe,
      source: 'engineered',
      geometry,
      lifecycle: {
        formedAt: time(pool.formedAt),
        confirmedAt: time(Math.min(pool.confirmedAt, m1.length - 1)),
        mitigatedAt: null,
        invalidatedAt: end === null ? null : time(end),
      },
      labels: { short: labels.short, long: `${labels.long}${touches > 1 ? ` (${touches} touches)` : ''}` },
      conceptIds: conceptFor(pool.specId),
      relations: [],
      poolType: pool.poolType,
      side: pool.side,
      tier: pool.tier,
      zone: pool.zone,
      state: pool.state,
      touches,
      score,
      engineered: pool.engineered,
    });
    shown.add(pool.id);
    if (
      pool.poolType === 'equal-highs' ||
      pool.poolType === 'equal-lows' ||
      pool.poolType === 'double-top' ||
      pool.poolType === 'double-bottom'
    ) {
      checks++;
      const bars = tfBars(pool.timeframe);
      const levels = pool.touches.map((index) => {
        const bar = indexAtTime(bars, time(index));
        return pool.side === 'buy-side' ? bars.h[bar]! : bars.l[bar]!;
      });
      const spread = Math.max(...levels) - Math.min(...levels);
      if (spread > 0.25 * atr(pool.timeframe)) {
        mismatches.push({
          annotationId: pool.id,
          expected: 'touches within tolerance',
          detected: `spread ${(spread / atr(pool.timeframe)).toFixed(2)} ATR`,
          severity: 'warning',
        });
      }
    }
  }

  // Interactions with their features
  const features = new Map<string, InteractionFeatures>();
  for (const interaction of r.interactions) {
    const pool = poolById.get(interaction.poolId);
    if (!pool) continue;
    const bars = tfBars(interaction.timeframe);
    const measured = measureInteraction(interaction, pool, m1, bars, atr(interaction.timeframe));
    features.set(interaction.id, measured);
    const s = pool.side === 'buy-side' ? 1 : -1;
    const expectedClass = interaction.resolution;
    const sequence = interaction.hybridSequence ?? [];
    let ok = true;
    if (
      expectedClass === 'sweep' ||
      expectedClass === 'grab' ||
      (expectedClass === 'hybrid' && (sequence[1] === 'sweep' || sequence[0] === 'sweep'))
    )
      ok = measured.closesBeyond === 0;
    else if (expectedClass === 'reclaim' || (expectedClass === 'hybrid' && sequence[1] === 'reclaim'))
      ok = measured.closesBeyond >= 1 && measured.returnBars !== null;
    else if (expectedClass === 'breakout') ok = measured.closesBeyond >= 1;
    if (interaction.specId !== 'archetype-trap' && pool.specId !== null) {
      checks++;
      if (!ok)
        mismatches.push({
          annotationId: interaction.id,
          expected: expectedClass,
          detected: `closes beyond ${measured.closesBeyond}`,
          severity: 'error',
        });
    }
    const verb = VERBS[expectedClass];
    const bars2 = tfBars(interaction.timeframe);
    const barTime = bars2.t[indexAtTime(bars2, time(interaction.extremeIndex))]!;
    const confidence = Math.max(
      0.55,
      Math.min(0.97, 0.9 - (expectedClass === 'grab' ? measured.penetrationAtr * 0.3 : 0)),
    );
    annotations.push({
      id: interaction.id,
      kind: 'event',
      timeframe: interaction.timeframe,
      source: 'engineered',
      geometry: {
        type: 'marker',
        point: { time: barTime, price: interaction.extremePrice },
        shape: s > 0 ? 'arrow-down' : 'arrow-up',
        position: s > 0 ? 'above' : 'below',
      },
      lifecycle: {
        formedAt: time(interaction.startIndex),
        confirmedAt: time(interaction.endIndex - 1),
        mitigatedAt: null,
        invalidatedAt: null,
      },
      labels: { short: classShort(interaction), long: classLong(interaction) },
      conceptIds:
        conceptFor(interaction.specId).length > 0 || interaction.id === r.mainInteractionId ? input.conceptIds : [],
      relations: [{ type: verb, targetId: pool.id }],
      eventType: 'liquidity-interaction',
      poolId: pool.id,
      classification: {
        class: expectedClass,
        hybridSequence: interaction.hybridSequence,
        confidence,
        ambiguous: false,
      },
      features: {
        penetrationAtr: Number(measured.penetrationAtr.toFixed(2)),
        closesBeyond: measured.closesBeyond,
        returnBars: measured.returnBars,
        heldBeyondAfter: measured.heldBeyondAfter,
        failed: interaction.failed,
        trap: interaction.trap,
      },
    });
  }

  // Swings referenced by structure breaks
  for (const structureBreak of r.breaks) {
    const swing = r.swings.find((candidate) => candidate.id === structureBreak.swingId);
    if (swing && !annotations.some((annotation) => annotation.id === swing.id)) {
      annotations.push({
        id: swing.id,
        kind: 'structure',
        timeframe: swing.timeframe,
        source: 'engineered',
        geometry: {
          type: 'marker',
          point: { time: time(swing.index), price: swing.price },
          shape: 'circle',
          position: swing.side === 'high' ? 'above' : 'below',
        },
        lifecycle: {
          formedAt: time(swing.index),
          confirmedAt: time(swing.index + (2 * (TIMEFRAMES[swing.timeframe].durationMs ?? 60_000)) / 60_000),
          mitigatedAt: null,
          invalidatedAt: time(structureBreak.index),
        },
        labels: {
          short: swing.side === 'high' ? 'Swing H' : 'Swing L',
          long: `${swing.scope === 'external' ? 'External' : 'Internal'} swing ${swing.side}`,
        },
        conceptIds: [],
        relations: [],
        structureType: 'swing',
        side: swing.side,
        label: null,
        tier: swing.tier,
        scope: swing.scope,
      });
    }
    annotations.push({
      id: structureBreak.id,
      kind: 'structure',
      timeframe: structureBreak.timeframe,
      source: 'engineered',
      geometry: {
        type: 'level',
        price: structureBreak.level,
        from: time(swing?.index ?? structureBreak.index),
        to: time(structureBreak.index),
      },
      lifecycle: {
        formedAt: time(structureBreak.index),
        confirmedAt: time(structureBreak.index),
        mitigatedAt: null,
        invalidatedAt: null,
      },
      labels: { short: structureBreak.kind.toUpperCase(), long: breakLong(structureBreak.kind, structureBreak.scope) },
      conceptIds: conceptFor(structureBreak.specId),
      relations: [{ type: 'invalidates', targetId: structureBreak.swingId }],
      structureType: 'break',
      breakKind: structureBreak.kind,
      direction: structureBreak.direction,
      brokenSwingId: structureBreak.swingId,
      withDisplacement: structureBreak.withDisplacement,
      scope: structureBreak.scope,
    });
  }

  // Zones
  for (const zone of r.zones) {
    const ended = zone.invalidatedAt ?? zone.mitigatedAt;
    if (zone.role === 'range' || zone.role === 'consolidation') {
      annotations.push({
        id: zone.id,
        kind: 'structure',
        timeframe: zone.timeframe,
        source: 'engineered',
        geometry: {
          type: 'zone',
          top: zone.top,
          bottom: zone.bottom,
          from: time(zone.formedAt),
          to: time(zone.confirmedAt),
          midline: (zone.top + zone.bottom) / 2,
        },
        lifecycle: {
          formedAt: time(zone.formedAt),
          confirmedAt: time(zone.confirmedAt),
          mitigatedAt: null,
          invalidatedAt: null,
        },
        labels: {
          short: zone.role === 'range' ? 'Range' : 'Consolidation',
          long: zone.role === 'range' ? 'Trading range' : 'Consolidation',
        },
        conceptIds: conceptFor(zone.specId),
        relations: [],
        structureType: 'dealing-range',
        high: zone.top,
        low: zone.bottom,
        equilibrium: (zone.top + zone.bottom) / 2,
        scope: 'internal',
      });
      continue;
    }
    if (zone.role === 'ote' || zone.role === 'equilibrium') {
      annotations.push({
        id: zone.id,
        kind: 'note',
        timeframe: zone.timeframe,
        source: 'engineered',
        geometry: {
          type: 'zone',
          top: zone.top,
          bottom: zone.bottom,
          from: time(zone.formedAt),
          to: ended === null ? null : time(ended),
          midline: (zone.top + zone.bottom) / 2,
        },
        lifecycle: {
          formedAt: time(zone.formedAt),
          confirmedAt: time(zone.confirmedAt),
          mitigatedAt: zone.mitigatedAt === null ? null : time(zone.mitigatedAt),
          invalidatedAt: zone.invalidatedAt === null ? null : time(zone.invalidatedAt),
        },
        labels: {
          short: zone.role === 'ote' ? (zone.poi === 'poi' ? 'OTE · POI' : 'OTE') : 'EQ',
          long: zone.role === 'ote' ? 'Optimal trade entry (62–79% retracement)' : 'Equilibrium of the leg',
        },
        conceptIds: [],
        relations: [],
        text: zone.role === 'ote' ? 'Optimal trade entry' : 'Equilibrium',
      });
      continue;
    }
    annotations.push({
      id: zone.id,
      kind: 'pd-array',
      timeframe: zone.timeframe,
      source: 'engineered',
      geometry: {
        type: 'zone',
        top: zone.top,
        bottom: zone.bottom,
        from: time(zone.formedAt),
        to: ended === null ? null : time(ended),
        midline: (zone.top + zone.bottom) / 2,
      },
      lifecycle: {
        formedAt: time(zone.formedAt),
        confirmedAt: time(Math.min(zone.confirmedAt, m1.length - 1)),
        mitigatedAt: zone.mitigatedAt === null ? null : time(zone.mitigatedAt),
        invalidatedAt: zone.invalidatedAt === null ? null : time(zone.invalidatedAt),
      },
      labels: {
        short: `${zone.direction === 'bearish' ? '−' : '+'}${ZONE_LABELS[zone.arrayType] ?? zone.arrayType}${zone.overlap ? ' ∩ FVG' : ''}${zone.poi === 'poi' ? ' · POI' : zone.poi === 'decoy' ? ' · decoy' : ''}`,
        long: `${zone.direction === 'bearish' ? 'Bearish' : 'Bullish'} ${zoneName(zone)}${zone.overlap ? ' overlapping a fair value gap (a unicorn)' : ''}${zone.poi === 'poi' ? ' — the point of interest' : zone.poi === 'decoy' ? ' — a decoy point of interest, traded through' : ''}`,
      },
      conceptIds: conceptFor(zone.specId),
      relations: [],
      arrayType: zone.arrayType,
      direction: zone.direction,
      state:
        zone.invalidatedAt !== null
          ? 'invalidated'
          : zone.mitigatedAt !== null
            ? 'mitigated'
            : zone.tappedAt !== null
              ? 'tapped'
              : 'fresh',
      zone: 'equilibrium',
      consequentEncroachment: (zone.top + zone.bottom) / 2,
      fillFraction: zone.fill,
    });
  }

  // Inducement Library: a point of interest must be reached by its take's wick; a decoy must close beyond its far edge.
  for (const zone of r.zones) {
    if (!zone.poi || zone.tappedAt === null) continue;
    const bars = tfBars(zone.timeframe);
    const a = atr(zone.timeframe);
    const bullish = zone.direction === 'bullish';
    checks++;
    if (zone.poi === 'poi') {
      const bar = indexAtTime(bars, time(zone.tappedAt));
      const reach = bullish ? bars.l[bar]! : bars.h[bar]!;
      if (reach > zone.top + 0.02 * a || reach < zone.bottom - 0.02 * a)
        mismatches.push({
          annotationId: zone.id,
          expected: 'the take reaches into the point of interest',
          detected: `${bullish ? 'low' : 'high'} ${(((bullish ? reach - zone.top : zone.bottom - reach) / a) * 1).toFixed(2)} ATR outside`,
          severity: 'error',
        });
    } else {
      const from = indexAtTime(bars, time(zone.tappedAt));
      const to = indexAtTime(bars, time(zone.invalidatedAt ?? m1.length - 1));
      let closed = false;
      for (let bar = from; bar <= to && !closed; bar++)
        closed = bullish ? bars.c[bar]! < zone.bottom : bars.c[bar]! > zone.top;
      if (!closed)
        mismatches.push({
          annotationId: zone.id,
          expected: 'a close beyond the decoy',
          detected: 'no close beyond the far edge',
          severity: 'error',
        });
    }
  }

  // Price patterns (Price Action Library): candle formations and chart patterns, re-measured for QA.
  const m1Extremes = (from: number, to: number) => {
    let high = -Infinity;
    let low = Infinity;
    let highIndex = from;
    let lowIndex = from;
    for (let index = from; index < Math.min(to, m1.length); index++) {
      if (m1.h[index]! > high) {
        high = m1.h[index]!;
        highIndex = index;
      }
      if (m1.l[index]! < low) {
        low = m1.l[index]!;
        lowIndex = index;
      }
    }
    return { high, low, highIndex, lowIndex };
  };
  for (const pattern of r.patterns) {
    const bullish = pattern.direction === 'bullish';
    const bars = tfBars(pattern.timeframe);
    const a = atr(pattern.timeframe);
    const points = resolvedPatternPoints(pattern, r, bullish, m1Extremes);
    const name = patternName(pattern.patternId, bullish);
    let check;
    let geometry: Annotation['geometry'];
    if (pattern.family === 'candle') {
      const at = pattern.bars.map((index) => indexAtTime(bars, time(index)));
      check = checkCandleFormation(pattern.patternId, bullish, bars, at, a);
      const first = at[0] ?? 0;
      const last = at[at.length - 1] ?? first;
      let top = -Infinity;
      let bottom = Infinity;
      for (let bar = first; bar <= last && bar < bars.length; bar++) {
        top = Math.max(top, bars.h[bar]!);
        bottom = Math.min(bottom, bars.l[bar]!);
      }
      geometry = {
        type: 'zone',
        top,
        bottom,
        from: bars.t[first]!,
        to: bars.t[last]! + (TIMEFRAMES[pattern.timeframe].durationMs ?? 60_000),
        midline: null,
      };
    } else {
      const s = (pattern.patternId === 'triangle' || pattern.patternId === 'flag' ? bullish : !bullish) ? 1 : -1;
      // A flag is judged on its own drift. Its break is drawn but not measured: after a trap or extra inducements it
      // comes late, far along the sloped line.
      check = checkChartPattern(pattern.patternId, s, pattern.patternId === 'flag' ? pattern.points : points, a);
      geometry = {
        type: 'path',
        points: [...points]
          .sort((x, y) => x.index - y.index)
          .map((point) => ({ time: time(point.index), price: point.price })),
      };
    }
    checks++;
    if (!check.ok)
      mismatches.push({ annotationId: pattern.id, expected: name, detected: check.detail, severity: 'error' });
    annotations.push({
      id: pattern.id,
      kind: 'pattern',
      timeframe: pattern.timeframe,
      source: 'engineered',
      geometry,
      lifecycle: {
        formedAt: time(pattern.bars[0] ?? pattern.points[0]?.index ?? 0),
        confirmedAt: time(Math.min(pattern.confirmedAt, m1.length - 1)),
        mitigatedAt: null,
        invalidatedAt: null,
      },
      labels: { short: name, long: `${name}: ${check.detail}` },
      conceptIds: conceptFor(pattern.specId),
      relations: pattern.resolvePoolId ? [{ type: 'targets', targetId: pattern.resolvePoolId }] : [],
      patternId: pattern.patternId,
      patternFamily: pattern.family,
      direction: pattern.direction,
      points: points
        .filter((point) => point.label !== '')
        .map((point) => ({ time: time(point.index), price: point.price, label: point.label })),
    });
  }

  // Structure mode: label every confirmed swing of the main timeframe (HH, HL, LH, LL) from the focus window on.
  if (r.structure) {
    const main = r.interactions.find((interaction) => interaction.id === r.mainInteractionId);
    const tf = main?.timeframe ?? r.displacements[0]?.timeframe ?? 'M15';
    const bars = tfBars(tf);
    const from = indexAtTime(bars, time(r.focus.from));
    let lastHigh: number | null = null;
    let lastLow: number | null = null;
    for (const pivot of zigzag(bars, from, bars.length, input.swingAtr * atr(tf))) {
      const high = pivot.side === 'high';
      const previous = high ? lastHigh : lastLow;
      const label =
        previous === null ? null : high ? (pivot.price > previous ? 'HH' : 'LH') : pivot.price > previous ? 'HL' : 'LL';
      if (high) lastHigh = pivot.price;
      else lastLow = pivot.price;
      annotations.push({
        id: `swing-label-${pivot.index}`,
        kind: 'structure',
        timeframe: tf,
        source: 'engineered',
        geometry: {
          type: 'marker',
          point: { time: bars.t[pivot.index]!, price: pivot.price },
          shape: 'circle',
          position: high ? 'above' : 'below',
        },
        lifecycle: {
          formedAt: bars.t[pivot.index]!,
          confirmedAt: bars.t[Math.min(pivot.confirmed, bars.length - 1)]!,
          mitigatedAt: null,
          invalidatedAt: null,
        },
        labels: {
          short: label ?? (high ? 'H' : 'L'),
          long: label
            ? `${label === 'HH' ? 'Higher high' : label === 'LH' ? 'Lower high' : label === 'HL' ? 'Higher low' : 'Lower low'}`
            : `Swing ${pivot.side}`,
        },
        conceptIds: [],
        relations: [],
        structureType: 'swing',
        side: pivot.side,
        label,
        tier: 'intermediate',
        scope: 'internal',
      });
    }
  }

  // Displacements
  for (const displacement of r.displacements) {
    const firstFvg = displacement.zoneIds.find((id) => id.startsWith('fvg')) ?? null;
    annotations.push({
      id: displacement.id,
      kind: 'event',
      timeframe: displacement.timeframe,
      source: 'engineered',
      geometry: {
        type: 'path',
        points: [
          { time: time(displacement.startIndex), price: m1.o[displacement.startIndex]! },
          { time: time(displacement.endIndex - 1), price: m1.c[displacement.endIndex - 1]! },
        ],
      },
      lifecycle: {
        formedAt: time(displacement.startIndex),
        confirmedAt: time(displacement.endIndex - 1),
        mitigatedAt: null,
        invalidatedAt: null,
      },
      labels: {
        short: 'Displacement',
        long: `Displacement ${displacement.direction === 'down' ? 'lower' : 'higher'}: ${displacement.moveAtr.toFixed(1)} ATR`,
      },
      conceptIds: conceptFor(displacement.specId),
      relations: firstFvg ? [{ type: 'creates', targetId: firstFvg }] : [],
      eventType: 'displacement',
      direction: displacement.direction,
      bodyAtr: Number(displacement.moveAtr.toFixed(2)),
      createdFvgId: firstFvg,
    });
    if (
      displacement.zoneIds.length === 0 &&
      r.events.find((event) => event.specId === displacement.specId)?.detail.fvgs === 0
    ) {
      // nothing to check
    }
  }
  for (const event of r.events) {
    if (event.type === 'displacement' && event.detail.fvgs === 0 && event.specId !== 'failed-reaction') {
      checks++;
      mismatches.push({ annotationId: event.specId, expected: 'fair value gap', detected: null, severity: 'warning' });
    } else if (event.type === 'displacement') checks++;
  }

  // News
  for (const news of r.news) {
    annotations.push({
      id: news.id,
      kind: 'event',
      timeframe: 'M1',
      source: 'engineered',
      geometry: {
        type: 'marker',
        point: { time: time(news.index), price: m1.h[news.index]! },
        shape: 'square',
        position: 'above',
      },
      lifecycle: { formedAt: time(news.index), confirmedAt: time(news.index), mitigatedAt: null, invalidatedAt: null },
      labels: { short: 'News', long: news.title },
      conceptIds: [],
      relations: [],
      eventType: 'news',
      title: news.title,
      impact: news.impact,
    });
  }

  // Sessions around the main interaction
  const main = r.interactions.find((interaction) => interaction.id === r.mainInteractionId) ?? r.interactions[0];
  if (main) {
    const dayStart = bucketStart(time(main.extremeIndex), 'D1');
    for (const window of DEFAULT_SESSION_PROFILE.windows.filter(
      (candidate) => candidate.kind === 'killzone' || candidate.id === 'asia',
    )) {
      let from = -1;
      let to = -1;
      for (let index = indexAtTime(m1, dayStart); index < m1.length && m1.t[index]! < dayStart + 86_400_000; index++) {
        if (inWindow(nyMinuteOfDay(m1.t[index]!), window.window)) {
          if (from < 0) from = index;
          to = index;
        }
      }
      if (from < 0) continue;
      annotations.push({
        id: `session-${window.id}`,
        kind: 'session',
        timeframe: 'M15',
        source: 'engineered',
        geometry: { type: 'band', from: time(from), to: time(to) },
        lifecycle: { formedAt: time(from), confirmedAt: time(from), mitigatedAt: null, invalidatedAt: null },
        labels: { short: window.label.replace(' killzone', ''), long: window.label },
        conceptIds: [],
        relations: [],
        sessionId: window.id,
        windowKind: window.kind,
        tradingDay: new Date(dayStart + 86_400_000).toISOString().slice(0, 10),
        high: null,
        low: null,
      });
    }
  }

  // Trade plan and delivery path
  const plan = r.plan;
  if (plan) {
    const exit = plan.exitIndex ?? m1.length - 1;
    const level = (id: string, value: number, short: string, long: string) =>
      annotations.push({
        id,
        kind: 'note',
        timeframe: 'M1',
        source: 'engineered',
        geometry: { type: 'level', price: value, from: time(plan.entryIndex), to: time(exit) },
        lifecycle: {
          formedAt: time(plan.entryIndex),
          confirmedAt: time(plan.entryIndex),
          mitigatedAt: null,
          invalidatedAt: null,
        },
        labels: { short, long },
        conceptIds: [],
        relations: [],
        text: long,
      });
    level('plan-entry', plan.entry, 'Entry', `Entry ${price(plan.entry)}`);
    level('plan-stop', plan.stop, 'Stop', `Stop ${price(plan.stop)}`);
    level('plan-target', plan.target, 'Target', `Target ${price(plan.target)}`);
    annotations.push({
      id: 'delivery-path',
      kind: 'path',
      timeframe: 'M1',
      source: 'engineered',
      geometry: {
        type: 'path',
        points: [
          { time: time(plan.entryIndex), price: plan.entry },
          { time: time(exit), price: plan.outcome === 'stop' ? plan.stop : plan.target },
        ],
      },
      lifecycle: { formedAt: time(plan.entryIndex), confirmedAt: time(exit), mitigatedAt: null, invalidatedAt: null },
      labels: {
        short: plan.outcome === 'stop' ? 'Stopped' : 'Delivery',
        long: plan.outcome === 'stop' ? 'The setup failed and the stop was hit' : 'Engineered delivery to the target',
      },
      conceptIds: [],
      relations: [],
      pathType: 'engineered-delivery',
      targetId: null,
      rank: 1,
    });
  }

  // Recognized models
  const models: { id: ModelId; steps: string[]; direction: 'up' | 'down' }[] = [];
  if (main) {
    const pool = poolById.get(main.poolId);
    const direction = pool?.side === 'buy-side' ? 'down' : 'up';
    const inKillzone = sessionLabel(time(main.extremeIndex))?.includes('killzone') ?? false;
    if (main.resolution === 'sweep' && inKillzone && pool?.tier === 'external')
      models.push({ id: 'stop-hunt', steps: [main.id], direction });
    if (main.hybridSequence?.[0] === 'breakout' && main.hybridSequence[1] === 'reclaim')
      models.push({ id: 'false-breakout', steps: [main.id], direction });
    if (main.hybridSequence?.[0] === 'sweep' && main.hybridSequence[1] === 'breakout')
      models.push({ id: 'power-of-three', steps: [main.id], direction });
    const inducements = r.interactions.filter(
      (interaction) => interaction.resolution === 'grab' && interaction.id !== main.id,
    );
    if (inducements.length > 0)
      models.push({
        id: 'engineered-inducement',
        steps: [...inducements.map((interaction) => interaction.id), main.id],
        direction,
      });
  }
  const swept = r.interactions.filter((interaction) =>
    r.events.some((event) => event.type === 'deliver' && event.refs.includes(interaction.poolId)),
  );
  if (swept.length >= 3)
    models.push({
      id: 'liquidity-cascade',
      steps: swept.map((interaction) => interaction.id),
      direction: r.plan?.direction === 'long' ? 'up' : 'down',
    });
  for (const model of models) {
    const first = annotations.find((annotation) => annotation.id === model.steps[0]);
    const last = annotations.find((annotation) => annotation.id === model.steps[model.steps.length - 1]);
    if (!first || !last) continue;
    annotations.push({
      id: `model-${model.id}`,
      kind: 'model',
      timeframe: first.timeframe,
      source: 'engineered',
      geometry: {
        type: 'band',
        from: first.lifecycle.formedAt,
        to: last.lifecycle.confirmedAt ?? last.lifecycle.formedAt,
      },
      lifecycle: {
        formedAt: first.lifecycle.formedAt,
        confirmedAt: last.lifecycle.confirmedAt,
        mitigatedAt: null,
        invalidatedAt: null,
      },
      labels: { short: MODEL_LABELS[model.id], long: MODEL_LABELS[model.id] },
      conceptIds: input.conceptIds,
      relations: [],
      modelId: model.id,
      stepIds: model.steps,
      direction: model.direction,
      confidence: 0.85,
    });
  }

  // Ground-truth events
  const events: GroundTruthEvent[] = r.events
    .filter(
      (event): event is RealizedEvent & { type: GroundTruthEvent['type'] } =>
        event.type !== 'context' && event.type !== 'aftermath',
    )
    .map((event) => ({
      specId: event.specId,
      type: event.type,
      startedAt: time(event.startIndex),
      completedAt: time(Math.max(event.startIndex, event.endIndex - 1)),
      annotationIds: event.refs.filter((ref) => annotations.some((annotation) => annotation.id === ref)),
      resolution: event.resolution,
    }));

  const narrative = writeNarrative(input, features, time, price);
  const passed = mismatches.every((mismatch) => mismatch.severity !== 'error');
  return {
    annotations,
    events,
    narrative,
    qa: {
      passed,
      detectorAgreement:
        checks === 0 ? 1 : (checks - mismatches.filter((mismatch) => mismatch.severity === 'error').length) / checks,
      mismatches,
      conditionLabels: input.condition ? [input.condition] : [],
    },
  };
}

/** "equal highs", "Asian session low", "trendline liquidity" — for use mid-sentence. */
function poolNoun(pool: RealizedPool): string {
  if (pool.inducement) return 'inducement (IDM)';
  const label = POOL_LABELS[pool.poolType]?.long.split(' — ')[0] ?? 'pool';
  return label.startsWith('Asian') ? label : `${label[0]?.toLowerCase()}${label.slice(1)}`;
}

const MODEL_LABELS: Record<ModelId, string> = {
  'stop-hunt': 'Stop hunt',
  'false-breakout': 'False breakout',
  'failure-auction': 'Failure auction',
  'engineered-inducement': 'Engineered inducement',
  'accumulation-campaign': 'Accumulation campaign',
  'distribution-campaign': 'Distribution campaign',
  'liquidity-cascade': 'Liquidity cascade',
  'internal-to-external-transfer': 'Internal → external transfer',
  'external-to-internal-transfer': 'External → internal transfer',
  'liquidity-cycling': 'Liquidity cycling',
  'power-of-three': 'Power of Three',
  'judas-swing': 'Judas swing',
  'engineered-reaction-point': 'Engineered reaction point',
};

function classShort(interaction: RealizedInteraction): string {
  if (interaction.resolution === 'hybrid' && interaction.hybridSequence)
    return interaction.hybridSequence.map((step) => step[0]?.toUpperCase() + step.slice(1)).join('→');
  return interaction.resolution[0]?.toUpperCase() + interaction.resolution.slice(1);
}

function classLong(interaction: RealizedInteraction): string {
  const name =
    interaction.resolution === 'hybrid' && interaction.hybridSequence
      ? `Hybrid: ${interaction.hybridSequence.join(' → ')}`
      : interaction.resolution;
  return `${name[0]?.toUpperCase()}${name.slice(1)}${interaction.failed ? ' (failed)' : ''}${interaction.trap ? ' (trap)' : ''}`;
}

function breakLong(kind: string, scope: string): string {
  const name =
    kind === 'mss' ? 'Market structure shift' : kind === 'choch' ? 'Change of character' : 'Break of structure';
  return `${name} (${scope})`;
}

function zoneName(zone: RealizedZone): string {
  switch (zone.arrayType) {
    case 'fvg':
      return 'fair value gap';
    case 'order-block':
      return 'order block';
    case 'breaker':
      return 'breaker block';
    case 'mitigation-block':
      return 'mitigation block';
    case 'ifvg':
      return 'inverse fair value gap';
    case 'bpr':
      return 'balanced price range';
    case 'volume-imbalance':
      return 'volume imbalance';
    case 'ndog':
      return 'new day opening gap';
    case 'nwog':
      return 'new week opening gap';
    case 'rejection-block':
      return 'rejection block';
    case 'propulsion-block':
      return 'propulsion block';
    default:
      return zone.arrayType;
  }
}

/** Estimated resting-order score (no order book exists; labelled an estimate in the UI). */
function liquidityScore(pool: RealizedPool, weights: LiquidityScoreWeights, atr: number, instrument: InstrumentSpec) {
  const touches = Math.min(100, pool.touches.length * 30);
  const equality = pool.touches.length > 1 ? 85 : 40;
  const age = Math.min(100, ((pool.takenAt ?? pool.formedAt + 600) - pool.formedAt) / 12);
  const htfSignificance = pool.tier === 'external' ? 80 : 35;
  const sessionSignificance = pool.poolType.startsWith('session') ? 85 : 30;
  const step = instrument.assetClass === 'fx' ? 0.005 : instrument.assetClass === 'index-future' ? 100 : 10;
  const distance = Math.abs(pool.level / step - Math.round(pool.level / step)) * step;
  const roundNumber = Math.max(0, 100 - (distance / Math.max(atr, 1e-12)) * 60);
  const stacking = pool.engineered ? 60 : 30;
  const parts = { touches, equality, age, htfSignificance, sessionSignificance, roundNumber, stacking };
  const rawWeightSum = (Object.values(weights) as number[]).reduce((sum, value) => sum + value, 0);
  const weightSum = rawWeightSum > 0 ? rawWeightSum : 1;
  const total =
    (Object.entries(parts) as [keyof typeof parts, number][]).reduce(
      (sum, [key, value]) => sum + value * (weights[key] ?? 0),
      0,
    ) / weightSum;
  return {
    total: Math.round(total),
    ...Object.fromEntries(Object.entries(parts).map(([key, value]) => [key, Math.round(value)])),
  } as LiquidityScore;
}

/** Narrative for a candle or chart pattern a build drew. */
function patternBuildText(
  pattern: RealizedPattern,
  event: RealizedEvent,
  r: Realization,
  input: GroundTruthInput,
  price: (value: number) => string,
  x: (value: number) => string,
  tfName: (timeframe: TimeframeId) => string,
): string | null {
  const m1 = input.m1;
  const bullish = pattern.direction === 'bullish';
  const at = (label: string) => pattern.points.find((point) => point.label === label)?.price;
  const pools = event.refs
    .map((id) => r.pools.find((pool) => pool.id === id))
    .filter((pool): pool is RealizedPool => !!pool);
  const high = pools.find((pool) => pool.side === 'buy-side');
  const low = pools.find((pool) => pool.side === 'sell-side');
  const tf = tfName(pattern.timeframe);
  const label = event.label ? ` (${event.label})` : '';
  switch (pattern.patternId) {
    case 'candle-range': {
      const start = pattern.bars[0] ?? event.startIndex;
      const end = Math.min(m1.length - 1, start + (TIMEFRAMES[pattern.timeframe].durationMs ?? 60_000) / 60_000 - 1);
      return `The ${tf} candle from ${price(m1.o[start]!)} to ${price(m1.c[end]!)} sets a range${label}: its high at ${price(high?.level ?? 0)} and its low at ${price(low?.level ?? 0)} hold the stops the next candles will run.`;
    }
    case 'inside-bar': {
      const inside = Math.max(1, pattern.bars.length - 1);
      return `A ${tf} mother bar spans ${price(low?.level ?? 0)}–${price(high?.level ?? 0)}; the next ${inside === 1 ? 'candle stays' : `${inside} candles stay`} inside it — an inside bar${label}. Range contracts while orders build above the mother bar's high and below its low.`;
    }
    case 'doji':
      return `A doji${label}: the ${tf} candle trades from ${price(low?.level ?? 0)} to ${price(high?.level ?? 0)} and closes back at its open — neither side won the bar. Stops now rest beyond both ends.`;
    case 'head-and-shoulders': {
      const neck = pools.find((pool) => pool.role === 'neckline');
      return bullish
        ? `Inverse head and shoulders${label}: the left shoulder bottoms at ${price(at('LS') ?? 0)}, the head runs its stops to ${price(at('H') ?? 0)} and fails (a sweep), and the right shoulder holds higher at ${price(at('RS') ?? 0)}. Buy stops rest above the neckline${neck ? ` near ${price(neck.level)}` : ''}.`
        : `Head and shoulders${label}: the left shoulder tops at ${price(at('LS') ?? 0)}, the head runs its stops to ${price(at('H') ?? 0)} and fails (a sweep), and the right shoulder stalls lower at ${price(at('RS') ?? 0)}. Sell stops rest under the neckline${neck ? ` near ${price(neck.level)}` : ''}.`;
    }
    case 'triple-top': {
      const one = at('1') ?? 0;
      const two = at('2') ?? 0;
      const neck = pools.find((pool) => pool.role === 'neckline');
      const a = input.atr(pattern.timeframe);
      return `Two ${bullish ? 'bottoms' : 'tops'} at ${price(one)} and ${price(two)}, within ${x(Math.max(0.01, Math.abs(one - two) / a))} ATR of each other, with the neckline at ${price(neck?.level ?? 0)}: the first two thirds of a triple ${bullish ? 'bottom' : 'top'}${label}. ${bullish ? 'Sell stops collect below both bottoms' : 'Buy stops collect above both tops'}.`;
    }
    case 'triangle':
      return bullish
        ? `An ascending triangle${label}: the flat top at ${price(at('A') ?? 0)} is tested three times while the lows rise along a line from ${price(at('B') ?? 0)} to ${price(at('D') ?? 0)}. Buy stops build above the flat side, and each higher low shows sellers giving ground.`
        : `A descending triangle${label}: the flat bottom at ${price(at('A') ?? 0)} is tested three times while the highs fall along a line from ${price(at('B') ?? 0)} to ${price(at('D') ?? 0)}. Sell stops build below the flat side, and each lower high shows buyers giving ground.`;
    case 'wedge':
      return bullish
        ? `A falling wedge${label}: lower lows and lower highs inside two converging lines, each push gaining less. Sell stops rest below the lower line; a close above the upper line ends the decline.`
        : `A rising wedge${label}: higher highs and higher lows inside two converging lines, each push gaining less. Buy stops rest above the upper line; a close below the lower line ends the advance.`;
    case 'flag': {
      const pole = at('Pole') ?? 0;
      const top = pattern.points[1]?.price ?? pole;
      const prices = pattern.points.slice(2).map((point) => point.price);
      const deepest = prices.length > 0 ? (bullish ? Math.min(...prices) : Math.max(...prices)) : top;
      const a = input.atr(pattern.timeframe);
      const length = Math.abs(top - pole);
      const share = length > 0 ? Math.round((Math.abs(top - deepest) / length) * 100) : 0;
      return `A ${bullish ? 'bull' : 'bear'} flag${label}: after a ${x(length / a)} ATR pole, price drifts ${bullish ? 'lower' : 'higher'} in a narrow channel and gives back only ${share}% of it. ${bullish ? 'Buy stops wait above the channel' : 'Sell stops wait below the channel'}.`;
    }
    case 'quasimodo':
      return bullish
        ? `The quasimodo's left side${label}: a low at ${price(at('QML') ?? 0)} — the QM level — and the high after it at ${price(high?.level ?? 0)}. Sell stops rest below the low, buy stops above the high.`
        : `The quasimodo's left side${label}: a high at ${price(at('QML') ?? 0)} — the QM level — and the low after it at ${price(low?.level ?? 0)}. Buy stops rest above the high, sell stops below the low.`;
    case 'three-drives':
      return `Two drives ${bullish ? 'down' : 'up'}${label}, to ${price(at('1') ?? 0)} and ${price(at('2') ?? 0)}, each with a shallow pullback. The second drive's ${bullish ? 'low' : 'high'} holds the stops a third drive will run.`;
    default:
      return null;
  }
}

/** Narrative for a take drawn as a candle formation. */
function candleTakeText(
  pattern: RealizedPattern,
  input: GroundTruthInput,
  price: (value: number) => string,
  x: (value: number) => string,
  tfName: (timeframe: TimeframeId) => string,
): string | null {
  const m1 = input.m1;
  const bullish = pattern.direction === 'bullish';
  const tf = tfName(pattern.timeframe);
  const n = (TIMEFRAMES[pattern.timeframe].durationMs ?? 60_000) / 60_000;
  const candle = (start: number) => {
    const end = Math.min(m1.length, start + n);
    let high = -Infinity;
    let low = Infinity;
    for (let index = start; index < end; index++) {
      high = Math.max(high, m1.h[index]!);
      low = Math.min(low, m1.l[index]!);
    }
    return { o: m1.o[start]!, h: high, l: low, c: m1.c[end - 1]! };
  };
  switch (pattern.patternId) {
    case 'pin-bar': {
      const bar = candle(pattern.bars[0] ?? 0);
      const body = Math.max(Math.abs(bar.c - bar.o), 1e-12);
      const wick = bullish ? Math.min(bar.o, bar.c) - bar.l : bar.h - Math.max(bar.o, bar.c);
      const closeShare = bullish ? (bar.c - bar.l) / (bar.h - bar.l) : (bar.h - bar.c) / (bar.h - bar.l);
      return `The sweep candle is a ${bullish ? 'bullish' : 'bearish'} pin bar: its ${bullish ? 'lower' : 'upper'} wick is ${x(wick / body)}× its body and it closes ${Math.round(closeShare * 100)}% of the way ${bullish ? 'up' : 'down'} its range — the rejection shows in one ${tf} candle.`;
    }
    case 'engulfing':
      return `The two ${tf} candles form a ${bullish ? 'bullish' : 'bearish'} engulfing pair: the second opens at the first candle's close, runs ${bullish ? 'below its low' : 'above its high'} and closes ${bullish ? 'above' : 'below'} its open.`;
    case 'star':
      return `Three ${tf} candles form ${bullish ? 'a morning star' : 'an evening star'}: a full ${bullish ? 'bearish' : 'bullish'} candle into the level, a small candle that sweeps it, and a ${bullish ? 'bullish' : 'bearish'} candle that closes beyond the first candle's midpoint.`;
    case 'power-of-three': {
      const bar = candle(pattern.bars[0] ?? 0);
      return `On the ${tf} candle this is the power of three: it opens at ${price(bar.o)}, runs ${bullish ? 'below' : 'above'} the open to ${price(bullish ? bar.l : bar.h)} (the manipulation), then expands and closes at ${price(bar.c)}, near its ${bullish ? 'high' : 'low'}.`;
    }
    case 'outside-bar': {
      const previous = candle(pattern.bars[0] ?? 0);
      return `One ${tf} candle takes the previous candle's ${bullish ? 'low' : 'high'} at ${price(bullish ? previous.l : previous.h)} and then closes ${bullish ? 'above its high' : 'below its low'} at ${price(bullish ? previous.h : previous.l)}: a ${bullish ? 'bullish' : 'bearish'} outside bar, sweep → breakout inside a single candle.`;
    }
    default:
      return null;
  }
}

/** A pattern's points plus the ones the take that resolved it supplies (third top, QM run and break). */
function resolvedPatternPoints(
  pattern: RealizedPattern,
  r: Realization,
  bullish: boolean,
  extremes: (from: number, to: number) => { high: number; low: number; highIndex: number; lowIndex: number },
): { index: number; price: number; label: string }[] {
  const points = pattern.points.map((point) => ({ ...point }));
  if (pattern.family !== 'chart' || !pattern.resolvePoolId) return points;
  const resolver = r.interactions.find(
    (interaction) => interaction.poolId === pattern.resolvePoolId && !interaction.trap,
  );
  if (!resolver) return points;
  if (pattern.patternId === 'quasimodo') {
    points.push({ index: resolver.extremeIndex, price: resolver.extremePrice, label: bullish ? 'LL' : 'HH' });
    const after = extremes(resolver.extremeIndex + 1, resolver.endIndex);
    if (Number.isFinite(after.high))
      points.push(
        bullish
          ? { index: after.highIndex, price: after.high, label: 'HH' }
          : { index: after.lowIndex, price: after.low, label: 'LL' },
      );
    return points;
  }
  const third = pattern.patternId === 'triple-top' || pattern.patternId === 'three-drives';
  points.push({ index: resolver.extremeIndex, price: resolver.extremePrice, label: third ? '3' : '' });
  return points;
}

// ---- Narrative ------------------------------------------------------------------------------------------------

function writeNarrative(
  input: GroundTruthInput,
  features: Map<string, InteractionFeatures>,
  time: (index: number) => UtcMs,
  price: (value: number) => string,
): NarrativeStep[] {
  const r = input.realization;
  const atr = input.atr;
  const steps: NarrativeStep[] = [];
  const poolById = new Map(r.pools.map((pool) => [pool.id, pool]));
  const tfName = (timeframe: TimeframeId) => TIMEFRAMES[timeframe].label;
  const x = (value: number) => (value >= 10 ? value.toFixed(0) : value.toFixed(value < 1 ? 2 : 1));
  const when = (index: number) => {
    const session = sessionLabel(time(index));
    return `at ${clockLabel(time(index))} New York time${session ? ` (${session.replace(/^the /, '')})` : ''}`;
  };
  const When = (index: number) => {
    const text = when(index);
    return `${text[0]?.toUpperCase()}${text.slice(1)},`;
  };
  const genericLabel = (label: string | null, ...generic: string[]) =>
    label && !generic.some((name) => label.toLowerCase().includes(name)) ? ` — ${label}` : '';
  const push = (index: number, ids: string[], text: string) =>
    steps.push({ id: `step-${steps.length + 1}`, at: time(index), annotationIds: ids, text });

  for (const event of r.events) {
    switch (event.type) {
      case 'context': {
        const high = Number(event.detail.high);
        const low = Number(event.detail.low);
        push(
          event.startIndex,
          event.refs,
          `The ${tfName(input.realization.events.find((candidate) => candidate.type === 'take-liquidity')?.timeframe ?? 'M15')} dealing range: buy-side liquidity rests above the ${price(high)} swing high and sell-side liquidity below the ${price(low)} swing low.`,
        );
        break;
      }
      case 'build-liquidity': {
        const pattern = r.patterns.find((candidate) => candidate.specId === event.specId);
        if (pattern) {
          const text = patternBuildText(pattern, event, r, input, price, x, tfName);
          if (text) {
            push(Math.max(event.startIndex, pattern.endIndex - 1), [...event.refs, pattern.id], text);
            break;
          }
        }
        const pool = poolById.get(event.refs[0] ?? '');
        if (!pool) break;
        const a = atr(pool.timeframe);
        const other = poolById.get(event.refs[1] ?? '');
        const label = genericLabel(event.label, 'equal', 'double', 'range', 'trendline', 'channel', 'session', 'swing');
        const touchPrices = pool.touches.map(
          (index) => (pool.side === 'buy-side' ? input.m1.h[index] : input.m1.l[index])!,
        );
        const spread = touchPrices.length > 1 ? (Math.max(...touchPrices) - Math.min(...touchPrices)) / a : 0;
        const touchSpread = pool.touches.length > 1 ? ` within ${x(Math.max(0.01, spread))} ATR of each other` : '';
        let text: string;
        switch (pool.poolType) {
          case 'equal-highs':
          case 'equal-lows': {
            const high = pool.side === 'buy-side';
            text = `${pool.touches.length} ${high ? 'rallies stall' : 'declines hold'} at ${price(pool.level)}${touchSpread}: equal ${high ? 'highs' : 'lows'}${label}. ${high ? 'Buy stops from short sellers and breakout buy orders' : 'Sell stops from buyers and breakout sell orders'} collect ${high ? 'above' : 'below'} them.`;
            break;
          }
          case 'double-top':
          case 'double-bottom':
            text = `Two pushes ${pool.side === 'buy-side' ? 'up into' : 'down into'} ${price(pool.level)} fail with a deeper ${pool.side === 'buy-side' ? 'trough' : 'rally'} between them: a ${pool.poolType.replace('-', ' ')}${label}. Its stops rest just ${pool.side === 'buy-side' ? 'above the twin highs' : 'below the twin lows'}.`;
            break;
          case 'range-high':
          case 'range-low':
            text = `Price rotates between ${price(pool.side === 'buy-side' ? pool.level : (other?.level ?? pool.level))} and ${price(pool.side === 'buy-side' ? (other?.level ?? pool.level) : pool.level)}${label}, leaving buy-side liquidity above the range high and sell-side liquidity below the range low.`;
            break;
          case 'trendline':
            text = `${pool.touches.length} ${pool.side === 'sell-side' ? 'higher lows line up along a rising' : 'lower highs line up along a falling'} trendline${label}. Traders who buy ${pool.side === 'sell-side' ? 'the line put their stops just below it' : 'short the line put their stops just above it'}.`;
            break;
          case 'channel-upper':
          case 'channel-lower':
            text = `Price respects a ${pool.line && pool.line.slope > 0 ? 'rising' : 'falling'} channel${label}: stops pile up above the upper line and below the lower line.`;
            break;
          case 'session-high':
          case 'session-low':
            text = `The Asian session holds a ${x(Math.abs(pool.level - (other?.level ?? pool.level)) / a)} ATR range from ${price(Math.min(pool.level, other?.level ?? pool.level))} to ${price(Math.max(pool.level, other?.level ?? pool.level))}${label}. Both extremes are resting liquidity for London and New York.`;
            break;
          default:
            text = `A swing ${pool.side === 'buy-side' ? 'high' : 'low'} forms at ${price(pool.level)}${label}.`;
        }
        push(pool.touches[pool.touches.length - 1] ?? event.startIndex, event.refs, text);
        break;
      }
      case 'inducement': {
        const pools = event.refs
          .map((id) => poolById.get(id))
          .filter((pool): pool is RealizedPool => pool !== undefined);
        if (pools.length === 0) break;
        const high = pools[0]?.side === 'buy-side';
        push(
          pools[pools.length - 1]?.takenAt ?? event.startIndex,
          event.refs,
          `${pools.length === 1 ? 'A minor' : `${pools.length} minor`} ${high ? 'high' : 'low'}${pools.length === 1 ? '' : 's'} form${pools.length === 1 ? 's' : ''} on the way and ${pools.length === 1 ? 'is' : 'each is'} grabbed by a short wick — inducement that baits early ${high ? 'sellers and breakout buyers' : 'buyers and breakout sellers'} before the real pool.`,
        );
        break;
      }
      case 'take-liquidity': {
        const pool = poolById.get(event.refs[0] ?? '');
        const interaction = r.interactions.find((candidate) => candidate.id === event.refs[1]);
        if (!pool || !interaction) break;
        const f = features.get(interaction.id);
        const above = pool.side === 'buy-side';
        const level = price(levelAt(pool, interaction.extremeIndex));
        const poolName = poolNoun(pool);
        const news = r.news.find((item) => Math.abs(item.index - interaction.extremeIndex) < 30);
        const on = news ? ` on the ${news.title} release` : '';
        const lead = (index: number) => `${When(index)}${on ? `${on},` : ''}`;
        const pen = f ? x(f.penetrationAtr) : '?';
        const tf = tfName(interaction.timeframe);
        let text: string;
        if (interaction.trap) {
          text = `Trap: price closes ${above ? 'above' : 'below'} the obvious ${level} level ${when(interaction.extremeIndex)} — the move breakout traders chase — then closes back inside within ${f?.closesBeyond ?? 1} ${tf} bar${(f?.closesBeyond ?? 1) === 1 ? '' : 's'} and runs the other way, trapping them.`;
        } else if (interaction.resolution === 'hybrid' && interaction.hybridSequence?.[0] === 'breakout') {
          text = `${lead(interaction.extremeIndex)} price closes ${above ? 'above' : 'below'} the ${poolName} at ${level} and holds there for ${f?.closesBeyond ?? 1} ${tf} close${(f?.closesBeyond ?? 1) === 1 ? '' : 's'}, then closes back inside and the retest from inside holds: breakout → reclaim, a false breakout.`;
        } else if (interaction.resolution === 'hybrid' && interaction.hybridSequence?.[0] === 'grab') {
          text = `First a minor ${above ? 'high' : 'low'} just inside is grabbed; then, ${when(interaction.extremeIndex)}${on}, price runs ${pen} ATR through the ${poolName} at ${level} and the ${tf} candle closes back inside: grab → sweep.`;
        } else if (interaction.resolution === 'hybrid' && interaction.hybridSequence?.[0] === 'sweep') {
          text = `The ${poolName} at ${level} is swept ${when(interaction.extremeIndex)}${on}, then price reverses through the opposite extreme with displacement: sweep → breakout, the Power of Three expansion.`;
        } else if (interaction.resolution === 'reclaim') {
          text = `Price closes ${f?.closesBeyond ?? 1} ${tf} candle${(f?.closesBeyond ?? 1) === 1 ? '' : 's'} ${above ? 'above' : 'below'} the ${poolName} at ${level}${on}, then closes back inside and a retest from ${above ? 'below' : 'above'} holds: a reclaim — acceptance beyond the level failed.`;
        } else if (interaction.resolution === 'breakout') {
          text = `A displacement candle closes ${above ? 'above' : 'below'} the ${poolName} at ${level} ${when(interaction.startIndex)}${on}, and the retest from ${above ? 'above' : 'below'} holds: a breakout — the level now acts as ${above ? 'support' : 'resistance'}.`;
        } else if (interaction.resolution === 'grab') {
          text = `${lead(interaction.extremeIndex)} a ${pen} ATR wick grabs the ${poolName} at ${level} and the ${tf} candle closes back inside: a grab of internal liquidity, with no structure shift.`;
        } else {
          text = `${lead(interaction.extremeIndex)} price runs ${pen} ATR through the ${poolName} at ${level} and the ${tf} candle closes back ${above ? 'below' : 'above'} it: a sweep — the stops are filled into resting ${above ? 'sell' : 'buy'} orders.`;
        }
        const structureBreak = r.breaks.find((candidate) => candidate.specId === event.specId);
        if (structureBreak)
          text += ` In structure terms: a ${breakLong(structureBreak.kind, structureBreak.scope).toLowerCase()}.`;
        push(interaction.extremeIndex, [pool.id, interaction.id, ...(structureBreak ? [structureBreak.id] : [])], text);
        const poiZone = r.zones.find((candidate) => candidate.id === event.detail.poi);
        if (poiZone) {
          const poiName = poiZone.role === 'ote' ? 'optimal trade entry zone (62–79% of the leg)' : zoneName(poiZone);
          push(
            interaction.extremeIndex,
            [poiZone.id],
            `The same wick reaches ${Math.round(poiZone.fill * 100)}% into the ${poiZone.direction} ${poiName} at ${price(poiZone.bottom)}–${price(poiZone.top)}: the point of interest the ${pool.inducement ? 'inducement' : poolName} was guarding is tapped in the candle that takes the liquidity in front of it.`,
          );
        }
        const formation = r.patterns.find(
          (candidate) => candidate.specId === event.specId && candidate.family === 'candle',
        );
        if (formation) {
          const formationText = candleTakeText(formation, input, price, x, tfName);
          if (formationText)
            push(Math.max(interaction.extremeIndex, formation.endIndex - 1), [formation.id], formationText);
        }
        for (const zone of r.zones.filter((candidate) => candidate.specId === event.specId)) {
          if (zone.role === 'array' && zone.arrayType === 'bpr')
            push(
              zone.confirmedAt,
              [zone.id],
              `The way ${zone.direction === 'bullish' ? 'down' : 'up'} left a ${zone.direction === 'bullish' ? 'bearish' : 'bullish'} fair value gap and the way back a ${zone.direction} one; they overlap from ${price(zone.bottom)} to ${price(zone.top)}: a balanced price range, where both sides were offered and the reclaim won.`,
            );
          if (zone.arrayType === 'rejection-block')
            push(
              zone.confirmedAt,
              [zone.id],
              `The swept candle's wick beyond its body, ${price(zone.bottom)} to ${price(zone.top)}, is a rejection block: if the sweep was real, price may revisit the body line but should not close back beyond the wick.`,
            );
        }
        break;
      }
      case 'opening-gap': {
        const gap = r.gaps.find((candidate) => candidate.zoneId === event.refs[0]);
        const zone = r.zones.find((candidate) => candidate.id === event.refs[0]);
        if (!gap || !zone) break;
        const up = gap.to > gap.from;
        push(
          gap.index,
          [zone.id],
          `${When(gap.index)} the market reopens ${x(Number(event.detail.sizeAtr ?? 0))} ATR ${up ? 'above' : 'below'} the last close: a new day opening gap from ${price(zone.bottom)} to ${price(zone.top)}. Its midpoint, ${price((zone.top + zone.bottom) / 2)}, is the consequent encroachment to watch.`,
        );
        break;
      }
      case 'displacement': {
        const displacement = r.displacements.find((candidate) => candidate.id === event.refs[0]);
        if (!displacement) break;
        const zones = displacement.zoneIds
          .map((id) => r.zones.find((zone) => zone.id === id))
          .filter((zone): zone is RealizedZone => zone !== undefined);
        const down = displacement.direction === 'down';
        const fvgs = zones.filter((zone) => zone.arrayType === 'fvg');
        // The gap price meets first on a retracement is the one closest to the end of the leg.
        const fvg = [...fvgs].sort((a, b) => (down ? a.bottom - b.bottom : b.top - a.top))[0];
        const structureBreak = r.breaks.find((candidate) => candidate.id === displacement.breakId);
        const parts = [
          `${down ? 'Bearish' : 'Bullish'} displacement: ${x(displacement.moveAtr)} ATR ${down ? 'lower' : 'higher'} in ${Math.max(1, Math.round((displacement.endIndex - displacement.startIndex) / (TIMEFRAMES[displacement.timeframe].durationMs! / 60_000)))} ${tfName(displacement.timeframe)} candle${displacement.endIndex - displacement.startIndex > TIMEFRAMES[displacement.timeframe].durationMs! / 60_000 ? 's' : ''}`,
        ];
        if (structureBreak)
          parts.push(
            `closing ${down ? 'below' : 'above'} the ${price(structureBreak.level)} swing ${down ? 'low' : 'high'} — ${breakLong(structureBreak.kind, structureBreak.scope).toLowerCase()}`,
          );
        if (fvg)
          parts.push(
            fvgs.length > 1
              ? `leaving ${fvgs.length} fair value gaps, the nearest from ${price(fvg.bottom)} to ${price(fvg.top)}`
              : `leaving a fair value gap from ${price(fvg.bottom)} to ${price(fvg.top)}`,
          );
        const imbalances = zones.filter((zone) => zone.arrayType === 'volume-imbalance');
        if (imbalances.length > 0)
          parts.push(
            `with ${imbalances.length} volume imbalance${imbalances.length === 1 ? '' : 's'} where candle bodies do not overlap`,
          );
        const failedReaction = event.specId === 'failed-reaction' || (!structureBreak && displacement.moveAtr < 1.3);
        push(
          displacement.endIndex - 1,
          [displacement.id, ...displacement.zoneIds, ...(structureBreak ? [structureBreak.id] : [])],
          `${parts.join(', ')}.${failedReaction ? ' The reaction is shallow and breaks no structure — a warning that the take may not hold.' : ''}`,
        );
        break;
      }
      case 'retrace': {
        const zone = r.zones.find((candidate) => candidate.id === event.refs[0]);
        if (!zone) break;
        // Only a take that reverses (sweep, grab or a hybrid ending in one) leaves a swept extreme behind.
        const swept = r.interactions.some(
          (interaction) =>
            interaction.startIndex < event.startIndex &&
            !interaction.trap &&
            (interaction.resolution === 'sweep' ||
              interaction.resolution === 'grab' ||
              (interaction.resolution === 'hybrid' && interaction.hybridSequence?.[0] !== 'breakout')),
        );
        const stopPhrase = swept ? 'beyond the swept extreme' : 'beyond the origin of the move';
        const name =
          zone.role === 'ote'
            ? 'optimal trade entry zone (62–79%)'
            : zone.role === 'equilibrium'
              ? 'equilibrium of the leg'
              : zone.overlap
                ? `unicorn, where the ${zoneName(zone)} and a fair value gap overlap,`
                : zoneName(zone);
        if (event.detail.decoy) {
          const early = zone.direction === 'bullish' ? 'buyers' : 'sellers';
          push(
            zone.tappedAt ?? event.startIndex,
            [zone.id],
            `Price taps the ${name} from ${price(zone.bottom)} to ${price(zone.top)} — the obvious point of interest — and reacts, pulling in early ${early}. Then it trades through and closes ${zone.direction === 'bullish' ? 'below' : 'above'} ${price(zone.direction === 'bullish' ? zone.bottom : zone.top)}: a decoy. The early ${early}' stops beyond it become fuel for the deeper array.`,
          );
        } else if (event.detail.respected) {
          const plan = r.plan;
          const risk = plan ? Math.abs(plan.stop - plan.entry) : 0;
          const reward = plan ? Math.abs(plan.target - plan.entry) : 0;
          const rText =
            plan && risk > 0
              ? ` A ${plan.direction} from ${price(plan.entry)} with the stop ${stopPhrase} at ${price(plan.stop)} risks ${price(risk)} to reach ${price(plan.target)}: about ${(reward / risk).toFixed(1)} R.`
              : '';
          push(
            zone.tappedAt ?? event.startIndex,
            [zone.id],
            `Price retraces into the ${name} from ${price(zone.bottom)} to ${price(zone.top)} and fills ${Math.round(zone.fill * 100)}% of it; the array holds.${rText}`,
          );
          const propulsion = r.zones.find(
            (candidate) => candidate.specId === event.specId && candidate.arrayType === 'propulsion-block',
          );
          if (propulsion)
            push(
              propulsion.confirmedAt,
              [propulsion.id],
              `The candle that tapped the ${name} closes as a propulsion block, ${price(propulsion.bottom)} to ${price(propulsion.top)}: a block inside the block, from which the next leg should launch.`,
            );
        } else {
          const plan = r.plan;
          push(
            zone.invalidatedAt ?? event.startIndex,
            [zone.id],
            `The ${name} does not hold: price trades through ${price(zone.bottom)}–${price(zone.top)} and closes ${stopPhrase}${plan ? `, hitting the ${price(plan.stop)} stop` : ''}. ${swept ? 'The take is invalidated — the move was acceptance, not manipulation.' : 'The setup is invalidated.'}`,
          );
        }
        break;
      }
      case 'deliver': {
        const target = poolById.get(event.refs[0] ?? '');
        if (!target) break;
        const intermediate = event.refs.length - 1;
        const failed = r.plan?.outcome === 'stop';
        push(
          target.takenAt ?? event.endIndex - 1,
          event.refs,
          `${failed ? 'Instead, price' : 'Price'} delivers to the ${poolNoun(target)} at ${price(levelAt(target, target.takenAt ?? event.endIndex - 1))}${intermediate > 0 ? `, taking ${intermediate} internal pool${intermediate === 1 ? '' : 's'} on the way` : ''} — ${failed ? 'liquidity on the opposite side was the real draw' : 'the opposing liquidity was the draw all along'}.`,
        );
        break;
      }
      case 'consolidate':
        push(
          event.endIndex - 1,
          event.refs,
          `Price compresses into a ${event.detail.heightAtr ?? '?'} ATR range, building resting orders on both sides.`,
        );
        break;
      case 'smt-divergence': {
        if (!input.correlated) break;
        const interaction = r.interactions.find((candidate) => candidate.id === event.refs[0]);
        if (!interaction) break;
        const high = event.detail.extreme === 'high';
        push(
          interaction.extremeIndex,
          event.refs,
          `${input.correlated.symbol} fails to confirm: as ${input.instrument.symbol} makes a ${high ? 'higher high' : 'lower low'}, ${input.correlated.symbol} prints a ${high ? 'lower high' : 'higher low'} — SMT divergence, a sign the run is a liquidity take rather than real strength.`,
        );
        break;
      }
      default:
        break;
    }
  }
  steps.sort((a, b) => a.at - b.at);
  return steps.map((step, index) => ({ ...step, id: `step-${index + 1}` }));
}

export { levelAt as poolLevelAt };
export type { RealizedInteraction, RealizedPool };
export type { LiquidityClass };
