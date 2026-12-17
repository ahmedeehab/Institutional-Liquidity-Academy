/**
 * Builds a lab task from a generated scenario: where the chart stops, what the learner may see, and the answer read
 * from the scenario's ground truth. Returns null when the market lacks what the lab needs (no horizontal pool to call,
 * no plan to grade); the run then draws another market.
 */

import {
  TIMEFRAMES,
  type Annotation,
  type AnnotationId,
  type BarColumns,
  type InteractionEventAnnotation,
  type PoolAnnotation,
  type TimeframeId,
  type UtcMs,
} from '../core';
import { gradeScenario } from '../grading/grade';
import type { GradingRubric, ModelGrading } from '../grading/types';
import type { GroundTruthEvent, ScenarioBundle } from '../scenario/bundle';
import type { ExampleArchetype } from '../core';
import type { LabId, LabPool, LabTask } from './types';

export interface TaskContext {
  /** Spec id of the recipe's main take (see mainTake in the scenario engine); null means the first take. */
  mainTakeId: string | null;
  /** The chart's timeframe: the concept's primary timeframe for the archetype. */
  timeframe: TimeframeId;
  rubric: GradingRubric | null;
  /** An A+ model's own gates and windows; null grades with the house rubric alone. */
  model: ModelGrading | null;
}

const barMs = (timeframe: TimeframeId) => TIMEFRAMES[timeframe].durationMs ?? 60_000;

/** The map's window: this many bars before the take, or more to reach its key pools, up to the maximum. */
export const MAP_VIEW_BARS = 200;
export const MAP_MAX_VIEW_BARS = 400;

function lastIndexAtOrBefore(bars: BarColumns, time: number): number {
  let lo = 0;
  let hi = bars.length - 1;
  if (bars.length === 0 || bars.t[0]! > time) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars.t[mid]! <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Mean true range of the `period` bars up to `index`. */
function atrAt(bars: BarColumns, index: number, period = 30): number {
  const from = Math.max(1, index - period + 1);
  let sum = 0;
  let count = 0;
  for (let i = from; i <= index; i++) {
    const previous = bars.c[i - 1]!;
    sum += Math.max(bars.h[i]! - bars.l[i]!, Math.abs(bars.h[i]! - previous), Math.abs(bars.l[i]! - previous));
    count++;
  }
  return count > 0 ? sum / count : bars.h[index]! - bars.l[index]!;
}

/** Visible when its formation is knowable at the time (as the chart's annotation layer decides). */
const knowable = (annotation: Annotation, time: UtcMs) =>
  (annotation.lifecycle.confirmedAt ?? annotation.lifecycle.formedAt) <= time;

const restingAt = (annotation: Annotation, time: UtcMs) =>
  knowable(annotation, time) &&
  (annotation.lifecycle.invalidatedAt === null || annotation.lifecycle.invalidatedAt > time);

/** A pool as the lab shows it, or null for a pool that is not a horizontal level. */
export function labPool(pool: PoolAnnotation): LabPool | null {
  if (pool.geometry.type !== 'level') return null;
  const kind = (pool.labels.long ?? pool.labels.short).split(' — ')[0]!;
  return {
    id: pool.id,
    price: pool.geometry.price,
    side: pool.side,
    tier: pool.tier,
    label: pool.labels.short,
    name: `${pool.tier} ${kind.charAt(0).toLowerCase()}${kind.slice(1)}`,
  };
}

/** Horizontal pools resting at the time, drawn on the chart's timeframe or a higher one, highest price first. */
function restingPools(annotations: Annotation[], time: UtcMs, timeframe: TimeframeId): LabPool[] {
  const rank = TIMEFRAMES[timeframe].rank;
  return annotations
    .filter(
      (annotation): annotation is PoolAnnotation =>
        annotation.kind === 'pool' && TIMEFRAMES[annotation.timeframe].rank <= rank && restingAt(annotation, time),
    )
    .map(labPool)
    .filter((pool): pool is LabPool => pool !== null)
    .sort((a, b) => b.price - a.price);
}

function poolOf(annotations: Map<AnnotationId, Annotation>, event: GroundTruthEvent | undefined) {
  return event?.annotationIds
    .map((id) => annotations.get(id))
    .find((item): item is PoolAnnotation => item?.kind === 'pool');
}

export function buildTask(lab: LabId, bundle: ScenarioBundle, context: TaskContext): LabTask | null {
  const bars = bundle.bars[context.timeframe];
  if (!bars || bars.length < 40) return null;
  const truth = bundle.groundTruth;
  const byId = new Map(truth.annotations.map((annotation) => [annotation.id, annotation]));
  const takes = truth.events.filter((event) => event.type === 'take-liquidity');
  // Mapping and classifying need the take. The draw, the plan and the grade also work from a structure break alone,
  // for the setups that take no liquidity (a mitigation block after a failure swing).
  const take = takes.find((event) => event.specId === context.mainTakeId) ?? takes[0] ?? null;
  const interaction = take?.annotationIds
    .map((id) => byId.get(id))
    .find(
      (item): item is InteractionEventAnnotation =>
        item?.kind === 'event' && item.eventType === 'liquidity-interaction',
    );
  const step = barMs(context.timeframe);
  const after = take?.startedAt ?? Number.NEGATIVE_INFINITY;
  const displacement = truth.events.find((event) => event.type === 'displacement' && event.startedAt >= after);
  const deliver = truth.events.find((event) => event.type === 'deliver' && event.startedAt >= after);
  const failed = truth.events.some((event) => event.specId.startsWith('failed'));

  const base = (cursor: UtcMs, focusTime: UtcMs = cursor) => {
    const index = lastIndexAtOrBefore(bars, cursor);
    if (index < 30) return null;
    return {
      timeframe: context.timeframe,
      cursor,
      focusTime,
      atr: atrAt(bars, index),
      precision: bundle.instrument.pricePrecision,
      lastClose: bars.c[index]!,
      takeSpecId: take?.specId ?? null,
    };
  };

  switch (lab) {
    case 'map': {
      if (!take) return null;
      // Stop one bar before the take begins: everything that rests there is what the take can run.
      const common = base(take.startedAt - step);
      if (!common) return null;
      const resting = restingPools(truth.annotations, common.cursor, context.timeframe);
      const formed = (id: string) => byId.get(id)?.lifecycle.formedAt ?? common.cursor;
      const taken = interaction ? interaction.poolId : poolOf(byId, take)?.id;
      const drawn = failed ? undefined : poolOf(byId, deliver)?.id;
      const keys = [...new Set([taken, drawn])].filter(
        (id): id is string => id !== undefined && resting.some((pool) => pool.id === id),
      );
      // The map covers what the chart shows: the pools formed in its window, which reaches back to the key pools
      // (up to a limit). Older levels are not asked for.
      const earliestKey = Math.min(common.cursor, ...keys.map(formed));
      const viewFrom = Math.max(
        common.cursor - MAP_MAX_VIEW_BARS * step,
        Math.min(common.cursor - MAP_VIEW_BARS * step, earliestKey - 4 * step),
      );
      const pools = resting.filter((pool) => formed(pool.id) >= viewFrom);
      if (pools.length < 2) return null;
      return {
        lab: 'map',
        ...common,
        viewFrom,
        pools,
        keyPoolIds: keys.filter((id) => pools.some((pool) => pool.id === id)),
        tolerance: Math.max(common.atr * 0.4, 3 * 10 ** -common.precision),
      };
    }

    case 'classify': {
      if (!take) return null;
      const cls = interaction?.classification?.class ?? take.resolution;
      if (!cls) return null;
      const common = base(take.startedAt - step * 8, take.startedAt);
      if (!common) return null;
      const options = restingPools(truth.annotations, common.cursor, context.timeframe);
      const poolId = interaction?.poolId ?? poolOf(byId, take)?.id ?? null;
      const poolShown = poolId !== null && options.some((pool) => pool.id === poolId);
      return {
        lab: 'classify',
        ...common,
        replayTo: take.completedAt + step * 2,
        answer: {
          cls,
          hybridSequence: interaction?.classification?.hybridSequence ?? null,
          poolId: poolShown ? poolId : null,
        },
        options: poolShown ? options : [],
        interactionId: interaction?.id ?? null,
      };
    }

    case 'draw': {
      if (failed || !deliver) return null;
      const move = displacement ?? take;
      if (!move) return null;
      const common = base(move.completedAt + step, move.completedAt);
      if (!common || deliver.completedAt <= common.cursor) return null;
      const target = poolOf(byId, deliver);
      const resting = restingPools(truth.annotations, common.cursor, context.timeframe);
      if (!target || !resting.some((pool) => pool.id === target.id)) return null;
      // The pool the take just ran is the other reading: a learner who reads the take as a breakout (or a sweep as
      // a breakout) expects price to carry on through it.
      const takenAnnotation = byId.get((interaction ? interaction.poolId : poolOf(byId, take ?? undefined)?.id) ?? '');
      const taken = takenAnnotation?.kind === 'pool' ? labPool(takenAnnotation) : null;
      const options =
        taken && !resting.some((pool) => pool.id === taken.id)
          ? [...resting, { ...taken, name: `${taken.name} it just ran`, taken: true }].sort((a, b) => b.price - a.price)
          : resting;
      if (options.length < 2) return null;
      return {
        lab: 'draw',
        ...common,
        options,
        answer: { poolId: target.id, side: target.side },
        revealTo: deliver.completedAt + step * 4,
      };
    }

    case 'plan': {
      const level = (id: string) => {
        const note = byId.get(id);
        return note?.kind === 'note' && note.geometry.type === 'level' ? note.geometry : null;
      };
      const entry = level('plan-entry');
      const stop = level('plan-stop');
      const target = level('plan-target');
      if (!entry || !stop || !target) return null;
      // The shift the entry answers: the last displacement (or opening gap) to finish before the entry, else the take
      // itself. In most recipes the shift follows the take; in a few (an array entered before the run) it comes first.
      const shift =
        truth.events
          .filter(
            (event) =>
              (event.type === 'displacement' || event.type === 'opening-gap') && event.completedAt <= entry.from,
          )
          .at(-1) ?? (take && take.completedAt <= entry.from ? take : undefined);
      if (!shift) return null;
      const retrace = truth.events.find((event) => event.type === 'retrace' && event.startedAt >= shift.startedAt);
      const zone = retrace?.annotationIds.map((id) => byId.get(id)).find((item) => item?.geometry.type === 'zone');
      // Plan once the shift has finished and its array is on the chart, before price comes back to the entry.
      const ready = Math.max(
        shift.completedAt,
        zone ? (zone.lifecycle.confirmedAt ?? zone.lifecycle.formedAt) : shift.completedAt,
      );
      const cursor = ready + step < entry.from ? ready + step : entry.from - step;
      if (cursor < ready) return null;
      const common = base(cursor, shift.completedAt);
      if (!common) return null;
      // The leg runs from the take when the take set the shift up, else from the shift's own start.
      const legStart = take && take.startedAt <= shift.startedAt ? take.startedAt : shift.startedAt;
      const long = target.price > entry.price;
      // A plan whose stop is not on the far side of its entry cannot be practised (a few recipes enter beyond the
      // last take, and the engine's stop stays at that take).
      if ((entry.price - stop.price) * (long ? 1 : -1) <= 0) return null;
      const tolerance = Math.max(common.atr * 0.4, 3 * 10 ** -common.precision);
      // The array the model enters, or a narrow band around its entry when the entry is not inside a drawn array.
      const slack = common.atr * 0.1;
      const area =
        zone?.geometry.type === 'zone' &&
        entry.price >= zone.geometry.bottom - slack &&
        entry.price <= zone.geometry.top + slack
          ? { id: zone.id, top: zone.geometry.top, bottom: zone.geometry.bottom, label: zone.labels.short }
          : {
              id: 'plan-entry',
              top: entry.price + common.atr * 0.25,
              bottom: entry.price - common.atr * 0.25,
              label: 'entry area',
            };
      // The leg's extremes up to the cursor: its midpoint splits discount from premium.
      const m1 = bundle.bars.M1 ?? bars;
      let low = Infinity;
      let high = -Infinity;
      for (let i = 0; i < m1.length; i++) {
        const time = m1.t[i]!;
        if (time < legStart || time > common.cursor) continue;
        low = Math.min(low, m1.l[i]!);
        high = Math.max(high, m1.h[i]!);
      }
      if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
      const risk = Math.abs(entry.price - stop.price);
      if (risk <= 0) return null;
      const ahead = (price: number) => (long ? price > entry.price : price < entry.price);
      // Targets: resting pools on the trade's side, and the model's own target when no pool sits there.
      const targets = restingPools(truth.annotations, common.cursor, context.timeframe).filter((pool) =>
        ahead(pool.price),
      );
      if (!targets.some((pool) => Math.abs(pool.price - target.price) <= tolerance))
        targets.push({
          id: 'plan-target',
          price: target.price,
          side: long ? 'buy-side' : 'sell-side',
          tier: 'internal',
          label: 'Target',
          name: "model's target",
        });
      const reward = (price: number) => Math.abs(price - entry.price) / risk;
      // The best target: the nearest one that pays 2 R, else the one that pays most.
      const byDistance = [...targets].sort((a, b) => reward(a.price) - reward(b.price));
      const best = byDistance.find((pool) => reward(pool.price) >= 2) ?? byDistance[byDistance.length - 1]!;
      return {
        lab: 'plan',
        ...common,
        direction: long ? 'long' : 'short',
        answer: { entry: entry.price, stop: stop.price, target: target.price },
        best: { entry: entry.price, stop: stop.price, target: best.price },
        rewardGoal: Math.min(2, reward(best.price)),
        zone: area,
        leg: long ? { from: low, to: high } : { from: high, to: low },
        targets: targets.sort((a, b) => b.price - a.price),
        tolerance,
        revealTo: (entry.to ?? deliver?.completedAt ?? entry.from) + step * 4,
      };
    }

    case 'grade': {
      if (!context.rubric) return null;
      const report = gradeScenario(bundle, context.rubric, context.model);
      const entry = byId.get('plan-entry');
      if (!report || entry?.kind !== 'note' || entry.geometry.type !== 'level') return null;
      const common = base(entry.geometry.from + step, entry.geometry.from);
      if (!common) return null;
      const offChart = report.factors
        .filter(
          (factor) =>
            factor.id === 'htf-bias' || factor.id === 'calendar' || (factor.id === 'smt' && bundle.correlated !== null),
        )
        .map((factor) => ({ id: factor.id, evidence: factor.evidence }));
      return { lab: 'grade', ...common, report, offChart };
    }
  }
}

/**
 * The charts a round can be played on, in order: the archetype's own chart, then the concept's execution chart (the
 * clean example's). A multi-timeframe market is shown on the higher timeframe, where the run-up to the take is often
 * too short to work on; the lab then plays it on the execution chart.
 */
export function roundTimeframes(
  timeframes: Partial<Record<ExampleArchetype, TimeframeId>>,
  archetype: ExampleArchetype,
): TimeframeId[] {
  return [
    ...new Set([timeframes[archetype], timeframes.clean].filter((item): item is TimeframeId => item !== undefined)),
  ];
}

/** Builds the task on the first of the charts that can hold it. */
export function buildTaskOn(
  lab: LabId,
  bundle: ScenarioBundle,
  timeframes: readonly TimeframeId[],
  context: Omit<TaskContext, 'timeframe'>,
): LabTask | null {
  for (const timeframe of timeframes) {
    const task = buildTask(lab, bundle, { ...context, timeframe });
    if (task) return task;
  }
  return null;
}
