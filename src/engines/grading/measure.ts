/**
 * The measurements behind the rubric's factors, read from a market's ground truth and bars at a moment of entry. The
 * grader turns them into factors and evidence; the playbook engine turns the same measurements into features, so a
 * playbook rule and a grade can never read the same market differently.
 */

import {
  TIMEFRAMES,
  TIMEFRAME_IDS,
  type Annotation,
  type AnnotationId,
  type BarColumns,
  type DisplacementEventAnnotation,
  type InteractionEventAnnotation,
  type LiquidityPoolType,
  type PdArrayAnnotation,
  type PoolAnnotation,
  type StructureBreakAnnotation,
} from '../core';
import type { GroundTruthEvent } from '../scenario/bundle';
import type { GradingParams } from './types';

export const DAY_MS = 86_400_000;

/** Pools that carry session or higher-timeframe weight by their type alone. */
export const REFERENCE_POOLS: ReadonlySet<LiquidityPoolType> = new Set<LiquidityPoolType>([
  'session-high',
  'session-low',
  'previous-day-high',
  'previous-day-low',
  'previous-week-high',
  'previous-week-low',
  'previous-month-high',
  'previous-month-low',
]);

/**
 * The minute the take printed its extreme: the M1 bar inside the marked candle that came nearest the marked price
 * (bars are rounded to the instrument's tick, the marker is not). The narrative quotes the same minute; the marker
 * itself sits at the candle's open.
 */
export function takeExtremeTime(m1: BarColumns | undefined, interaction: InteractionEventAnnotation): number | null {
  if (interaction.geometry.type !== 'marker') return null;
  const { time, price } = interaction.geometry.point;
  if (!m1) return time;
  const span = Math.max(TIMEFRAMES[interaction.timeframe].durationMs ?? 0, 60_000);
  let best = time;
  let distance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < m1.length; index++) {
    const at = m1.t[index]!;
    if (at < time) continue;
    if (at >= time + span) break;
    const gap = Math.min(Math.abs(m1.h[index]! - price), Math.abs(m1.l[index]! - price));
    if (gap < distance) {
      distance = gap;
      best = at;
    }
  }
  return best;
}

/** Highest high and lowest low of the bars that open in [from, to). */
export function barExtremes(bars: BarColumns | undefined, from: number, to: number) {
  let high = -Infinity;
  let low = Infinity;
  if (bars)
    for (let index = 0; index < bars.length; index++) {
      const time = bars.t[index]!;
      if (time < from || time >= to) continue;
      high = Math.max(high, bars.h[index]!);
      low = Math.min(low, bars.l[index]!);
    }
  return { high, low };
}

/** The liquidity-interaction annotation of a take event, and the pool it took. */
export function takeAnnotations(byId: ReadonlyMap<AnnotationId, Annotation>, event: GroundTruthEvent | null) {
  const interaction =
    event?.annotationIds
      .map((id) => byId.get(id))
      .find(
        (annotation): annotation is InteractionEventAnnotation =>
          annotation?.kind === 'event' && annotation.eventType === 'liquidity-interaction',
      ) ?? null;
  const poolAnnotation = interaction ? byId.get(interaction.poolId) : undefined;
  return { interaction, pool: poolAnnotation?.kind === 'pool' ? poolAnnotation : null };
}

/**
 * The move of the completed daily closes over the lookback before `entryTime`, in daily ATR (signed: up is positive);
 * null without enough daily history.
 */
export function dailyBiasMove(daily: BarColumns | undefined, entryTime: number, days: number): number | null {
  let last = -1;
  if (daily) for (let index = 0; index < daily.length; index++) if (daily.t[index]! + DAY_MS <= entryTime) last = index;
  if (!daily || last - days < 0) return null;
  let range = 0;
  for (let index = last - days + 1; index <= last; index++) range += daily.h[index]! - daily.l[index]!;
  return (daily.c[last]! - daily.c[last - days]!) / (range / days);
}

export const poolSignificant = (pool: PoolAnnotation, params: GradingParams) =>
  REFERENCE_POOLS.has(pool.poolType) ||
  pool.score.sessionSignificance >= params.significanceMin ||
  pool.score.htfSignificance >= params.significanceMin;

/**
 * The draw: the pool at the target price (within a tenth of the reward), else the pool the delivery aims for; it
 * draws when external, significant, or resting liquidity touched twice or more.
 */
export function drawAssessment(
  annotations: readonly Annotation[],
  events: readonly GroundTruthEvent[],
  byId: ReadonlyMap<AnnotationId, Annotation>,
  entry: number,
  target: number,
  params: GradingParams,
) {
  const tolerance = 0.1 * Math.abs(target - entry);
  const atTarget = annotations
    .filter((annotation): annotation is PoolAnnotation => {
      if (annotation.kind !== 'pool' || annotation.geometry.type !== 'level') return false;
      return Math.abs(annotation.geometry.price - target) <= tolerance;
    })
    .sort(
      (x, y) =>
        Math.abs((x.geometry.type === 'level' ? x.geometry.price : 0) - target) -
        Math.abs((y.geometry.type === 'level' ? y.geometry.price : 0) - target),
    )[0];
  const deliver = events.find((event) => event.type === 'deliver');
  const delivered = deliver?.annotationIds.map((id) => byId.get(id)).find((item) => item?.kind === 'pool');
  const pool = atTarget ?? (delivered?.kind === 'pool' ? delivered : null);
  if (!pool) return { pool: null, resting: false, draws: false };
  // An internal level touched more than once (relative equal highs, a range edge) also rests real liquidity.
  const resting = pool.touches >= 2 && pool.score.total >= params.liquidityMinScore;
  return { pool, resting, draws: pool.tier === 'external' || poolSignificant(pool, params) || resting };
}

export type LiquidityKind = 'none' | 'idm-poi' | 'idm-decoy' | 'higher-timeframe' | 'scored';

/**
 * Whether the pool taken was meaningful: the IDM run into a point of interest (or past a decoy toward one), a pool
 * from a higher timeframe than the chart it was taken on, or an external, well-scored or session-weighted pool.
 */
export function liquidityAssessment(
  annotations: readonly Annotation[],
  interaction: InteractionEventAnnotation | null,
  pool: PoolAnnotation | null,
  params: GradingParams,
): { kind: LiquidityKind; meaningful: boolean; poiTapped: boolean } {
  const poiTapped = annotations.some(
    (annotation) => annotation.kind === 'pd-array' && annotation.labels.short.endsWith('· POI'),
  );
  const decoyTraded = annotations.some(
    (annotation) => annotation.kind === 'pd-array' && annotation.labels.short.endsWith('· decoy'),
  );
  if (!pool) return { kind: 'none', meaningful: false, poiTapped };
  if (pool.labels.short === 'IDM' && (poiTapped || decoyTraded))
    return { kind: poiTapped ? 'idm-poi' : 'idm-decoy', meaningful: true, poiTapped };
  const takeTimeframe = TIMEFRAME_IDS.indexOf(interaction?.timeframe ?? 'M15');
  if (TIMEFRAME_IDS.indexOf(pool.timeframe) < takeTimeframe)
    return { kind: 'higher-timeframe', meaningful: true, poiTapped };
  const meaningful =
    pool.tier === 'external' ||
    pool.score.total >= params.liquidityMinScore ||
    pool.score.sessionSignificance >= params.significanceMin;
  return { kind: 'scored', meaningful, poiTapped };
}

/** The inducement: the take ran the IDM, or pools on the same side were taken in the day before it. */
export function inducementAssessment(
  annotations: readonly Annotation[],
  byId: ReadonlyMap<AnnotationId, Annotation>,
  interaction: InteractionEventAnnotation | null,
  pool: PoolAnnotation | null,
  takeTime: number,
) {
  const idmTaken = pool?.labels.short === 'IDM';
  const earlier = annotations.filter((annotation) => {
    if (annotation.kind !== 'event' || annotation.eventType !== 'liquidity-interaction' || annotation === interaction)
      return false;
    if (annotation.geometry.type !== 'marker') return false;
    const time = annotation.geometry.point.time;
    if (time >= takeTime || time < takeTime - DAY_MS) return false;
    const taken = byId.get(annotation.poolId);
    return taken?.kind === 'pool' && (!pool || taken.side === pool.side);
  }).length;
  return { idmTaken, earlier, cleared: idmTaken || earlier > 0 };
}

/**
 * The shift after the take and by the entry: a structure break with displacement in the trade's direction, and the
 * strongest displacement in ATR of bodies.
 */
export function shiftAssessment(
  annotations: readonly Annotation[],
  long: boolean,
  takeStart: number,
  entryTime: number,
): { structureBreak: StructureBreakAnnotation | null; bodyAtr: number } {
  const direction = long ? 'up' : 'down';
  const found = annotations.find(
    (annotation) =>
      annotation.kind === 'structure' &&
      annotation.structureType === 'break' &&
      annotation.direction === direction &&
      annotation.withDisplacement &&
      (annotation.geometry.type === 'level' ? (annotation.geometry.to ?? 0) : annotation.lifecycle.formedAt) >=
        takeStart &&
      annotation.lifecycle.formedAt <= entryTime,
  );
  const bodyAtr = annotations
    .filter(
      (annotation): annotation is DisplacementEventAnnotation =>
        annotation.kind === 'event' &&
        annotation.eventType === 'displacement' &&
        annotation.direction === direction &&
        annotation.geometry.type === 'path' &&
        (annotation.geometry.points[0]?.time ?? 0) >= takeStart &&
        (annotation.geometry.points[0]?.time ?? 0) <= entryTime,
    )
    .reduce((best, annotation) => Math.max(best, annotation.bodyAtr), 0);
  return {
    structureBreak: found?.kind === 'structure' && found.structureType === 'break' ? found : null,
    bodyAtr,
  };
}

/** How far back into the leg from the take's start to the entry the entry sits (0.5 = equilibrium); NaN unmeasurable. */
export function legRetracement(
  m1: BarColumns | undefined,
  takeStart: number,
  entryTime: number,
  entry: number,
  long: boolean,
) {
  const leg = barExtremes(m1, takeStart, entryTime);
  const span = leg.high - leg.low;
  const retracement = span > 0 ? (long ? leg.high - entry : entry - leg.low) / span : Number.NaN;
  return { leg, retracement };
}

/** A second reason at the entry price: overlapping arrays, a higher-timeframe array, a tapped POI or the OTE band. */
export function confluenceAssessment(
  annotations: readonly Annotation[],
  entry: number,
  entryTime: number,
  long: boolean,
  interaction: InteractionEventAnnotation | null,
  retracement: number,
  params: GradingParams,
) {
  const arrayDirection = long ? 'bullish' : 'bearish';
  const atEntry = annotations.filter(
    (annotation): annotation is PdArrayAnnotation =>
      annotation.kind === 'pd-array' &&
      annotation.direction === arrayDirection &&
      annotation.geometry.type === 'zone' &&
      annotation.lifecycle.formedAt <= entryTime &&
      entry >= annotation.geometry.bottom - 1e-9 &&
      entry <= annotation.geometry.top + 1e-9,
  );
  const overlap = atEntry.find((annotation) => annotation.labels.short.includes('∩')) ?? null;
  const poi =
    annotations.find(
      (annotation): annotation is PdArrayAnnotation =>
        annotation.kind === 'pd-array' && annotation.labels.short.endsWith('· POI'),
    ) ?? null;
  const takeRank = TIMEFRAME_IDS.indexOf(interaction?.timeframe ?? 'M15');
  const higher = atEntry.find((annotation) => TIMEFRAME_IDS.indexOf(annotation.timeframe) < takeRank) ?? null;
  const inOte = retracement >= params.ote[0] && retracement <= params.ote[1];
  const met = overlap !== null || atEntry.length >= 2 || higher !== null || poi !== null || inOte;
  return { atEntry, overlap, poi, higher, inOte, met };
}
