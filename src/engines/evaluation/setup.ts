/**
 * The setup a generated market was built around, read from its ground truth: the take that sets it up and the extreme
 * it printed, the shift that confirms it, the model's own trade, the liquidity the move was drawn to, and the moments
 * worth showing in the debrief.
 */

import type { Annotation, AnnotationId, Direction, PoolAnnotation } from '../core';
import type { Market } from '../execution/market';
import { indexAtTime } from '../scenario/bars';
import type { GroundTruthEvent } from '../scenario/bundle';
import type { KeyMoment, SetupFacts } from './types';

const isPool = (annotation: Annotation | undefined): annotation is PoolAnnotation => annotation?.kind === 'pool';

/** A pool's name in a sentence: "the Asian session low". */
export function poolName(pool: PoolAnnotation): string {
  const text = (pool.labels.long ?? pool.labels.short).split(' — ')[0]!.trim();
  return `the ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

function poolOfEvent(byId: Map<AnnotationId, Annotation>, event: GroundTruthEvent | undefined) {
  if (!event) return undefined;
  for (const id of event.annotationIds) {
    const annotation = byId.get(id);
    if (isPool(annotation)) return annotation;
    if (annotation?.kind === 'event' && annotation.eventType === 'liquidity-interaction') {
      const pool = byId.get(annotation.poolId);
      if (isPool(pool)) return pool;
    }
  }
  return undefined;
}

export function setupFacts(market: Market): SetupFacts | null {
  const truth = market.groundTruth;
  if (!truth) return null;
  const byId = new Map(truth.annotations.map((annotation) => [annotation.id, annotation] as const));
  const takes = truth.events.filter((event) => event.type === 'take-liquidity');
  const take = takes.find((event) => event.specId === market.mainTakeId) ?? takes[0];
  if (!take) return null;
  const { base, instrument } = market;
  const price = (value: number) => value.toFixed(instrument.pricePrecision);

  const level = (id: string) => {
    const note = byId.get(id);
    return note?.kind === 'note' && note.geometry.type === 'level' ? note.geometry : null;
  };
  const entry = level('plan-entry');
  const stop = level('plan-stop');
  const target = level('plan-target');
  const plan =
    entry &&
    stop &&
    target &&
    entry.price !== target.price &&
    (entry.price - stop.price) * (target.price - entry.price) > 0
      ? { entry: entry.price, stop: stop.price, target: target.price, at: entry.from, until: entry.to }
      : null;

  const deliver = truth.events.find((event) => event.type === 'deliver' && event.startedAt >= take.startedAt);
  const drawn = poolOfEvent(byId, deliver);
  const drawnPrice = drawn?.geometry.type === 'level' ? drawn.geometry.price : null;
  const takeEnd = Math.max(0, indexAtTime(base, take.completedAt));
  let direction: Direction | null = plan ? (plan.target > plan.entry ? 'long' : 'short') : null;
  if (!direction && drawnPrice !== null) direction = drawnPrice > base.c[takeEnd]! ? 'long' : 'short';
  if (!direction) return null;
  const long = direction === 'long';

  // The take's extreme on the side the trade's stop belongs: the low a long's take printed, or a short's high.
  let extreme = long ? Infinity : -Infinity;
  for (let index = Math.max(0, indexAtTime(base, take.startedAt)); index <= takeEnd; index++)
    extreme = long ? Math.min(extreme, base.l[index]!) : Math.max(extreme, base.h[index]!);
  if (!Number.isFinite(extreme)) return null;

  const takenPool = poolOfEvent(byId, take);
  const takeLabel = takenPool ? poolName(takenPool) : `the ${long ? 'sell' : 'buy'}-side liquidity`;
  const shift = truth.events
    .filter(
      (event) => (event.type === 'displacement' || event.type === 'opening-gap') && event.completedAt >= take.startedAt,
    )
    .sort((a, b) => a.completedAt - b.completedAt)[0];
  // A model that enters before its shift (an array entered ahead of the run) needs no shift to time the entry.
  const shiftAt = shift && (!plan || shift.completedAt <= plan.at) ? shift.completedAt : null;
  const path = byId.get('delivery-path');
  const failed =
    (path?.kind === 'path' && path.labels.short === 'Stopped') ||
    truth.events.some((event) => event.specId.startsWith('failed'));
  const draw =
    drawn && drawnPrice !== null
      ? { price: drawnPrice, label: poolName(drawn), at: deliver?.completedAt ?? null }
      : plan
        ? { price: plan.target, label: 'the model’s target', at: plan.until }
        : null;

  const moments: KeyMoment[] = truth.narrative.map((step) => ({
    time: step.at,
    label: step.text,
    annotationIds: step.annotationIds,
    price: null,
    kind: 'narrative',
  }));
  moments.push({
    time: take.completedAt,
    label: `The take: price ran ${takeLabel}, printing ${price(extreme)}.`,
    annotationIds: take.annotationIds,
    price: extreme,
    kind: 'setup',
  });
  if (shiftAt !== null && shift)
    moments.push({
      time: shiftAt,
      label: `The shift: a ${shift.type === 'opening-gap' ? 'gap' : 'displacement'} ${long ? 'up' : 'down'} confirms the ${direction}.`,
      annotationIds: shift.annotationIds,
      price: null,
      kind: 'setup',
    });
  if (plan)
    moments.push({
      time: plan.at,
      label: `The model’s entry: ${direction} at ${price(plan.entry)}, stop ${price(plan.stop)}, target ${price(plan.target)}.`,
      annotationIds: ['plan-entry', 'plan-stop', 'plan-target'],
      price: plan.entry,
      kind: 'setup',
    });
  if (draw && draw.at !== null)
    moments.push({
      time: draw.at,
      label: failed
        ? `The setup failed: the model’s stop at ${price(plan?.stop ?? extreme)} was hit.`
        : `Delivered: price reached ${draw.label} at ${price(draw.price)}.`,
      annotationIds: deliver?.annotationIds ?? [],
      price: failed ? (plan?.stop ?? extreme) : draw.price,
      kind: 'setup',
    });
  moments.sort((a, b) => a.time - b.time);

  return {
    direction,
    take: {
      startedAt: take.startedAt,
      completedAt: take.completedAt,
      extreme,
      label: takeLabel,
      annotationIds: take.annotationIds,
    },
    shiftAt,
    plan,
    draw,
    failed,
    moments,
  };
}
