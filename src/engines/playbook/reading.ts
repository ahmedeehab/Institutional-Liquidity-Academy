/**
 * Reading a market at a moment (Blueprint §18.2): the facts a playbook rule can test, from a generated market's ground
 * truth and bars, seen as they stood at that moment, never after it. The measurements are the grader's own
 * (`engines/grading/measure.ts`) with the rubric's thresholds, so a playbook rule named like a rubric factor reads a
 * market exactly as its grade does. An imported dataset has no ground truth: only time and risk can be read there.
 */

import type { Annotation, ConceptId, Direction, MarketCondition, Price, UtcMs } from '../core';
import type { Market } from '../execution/market';
import {
  confluenceAssessment,
  dailyBiasMove,
  drawAssessment,
  inducementAssessment,
  legRetracement,
  liquidityAssessment,
  shiftAssessment,
  takeAnnotations,
  takeExtremeTime,
} from '../grading/measure';
import type { GradingParams } from '../grading/types';
import { indexAtTime } from '../scenario/bars';
import type { GroundTruthEvent } from '../scenario/bundle';
import { weekdayId, windowsAt } from './clock';
import type { FeatureSnapshot } from './types';

/** A market without a high-impact release reads this many minutes from news. */
export const NO_NEWS_MINUTES = 1440;

/** The trade being judged, at the moment of its entry. */
export interface PlanAt {
  direction: Direction;
  time: UtcMs;
  entry: Price;
  stop: Price | null;
  /** The final target. */
  target: Price | null;
  riskPercent: number | null;
  tradesToday: number | null;
}

export interface ReadingOptions {
  params: GradingParams;
  conceptIds: readonly ConceptId[];
  conditions: readonly MarketCondition[] | null;
  /**
   * Scans read a finished market as the grader does, which may name the draw from where price was delivered. Live
   * readings never look past the moment.
   */
  hindsight: boolean;
}

/** What the reading found about the take: what a scan needs to place the playbook's stop. */
export interface TakeReading {
  startedAt: UtcMs;
  completedAt: UtcMs;
  /** The minute the take printed its extreme. */
  clock: UtcMs;
  extreme: Price;
}

export interface MarketReading {
  snapshot: FeatureSnapshot;
  take: TakeReading | null;
  /** When the shift that confirms the setup completed, if it did by the moment. */
  shiftAt: UtcMs | null;
}

const MINUTE_MS = 60_000;

export { weekdayId, windowsAt };

const visible = (annotation: Annotation, time: UtcMs) => annotation.lifecycle.formedAt <= time;

/**
 * The main take by the moment: the concept's own take once it has completed, else (as the grader picks it) the last
 * completed take before the first displacement, else the first completed take.
 */
function mainTakeAt(events: readonly GroundTruthEvent[], mainTakeId: string | null, time: UtcMs) {
  const takes = events.filter(
    (event) => event.type === 'take-liquidity' && event.resolution !== null && event.completedAt <= time,
  );
  const own = mainTakeId ? takes.find((event) => event.specId === mainTakeId) : undefined;
  if (own) return own;
  const firstShift = events.find((event) => event.type === 'displacement' && event.completedAt <= time);
  const beforeShift = firstShift ? takes.filter((event) => event.startedAt < firstShift.startedAt) : [];
  return beforeShift.at(-1) ?? takes[0] ?? null;
}

/** Reads a market at the plan's moment into a feature snapshot. */
export function readMarket(market: Market, plan: PlanAt, options: ReadingOptions): MarketReading {
  const { params } = options;
  const long = plan.direction === 'long';
  const time = plan.time;
  const snapshot: FeatureSnapshot = {
    'trade.direction': plan.direction,
    'time.weekday': weekdayId(market.clock.weekday(time)),
    'entry.windows': windowsAt(market.clock.minuteOfDay(time)),
    'risk.percent': plan.riskPercent,
    'account.tradesToday': plan.tradesToday,
    'setup.concepts': [...options.conceptIds],
    'condition.labels': options.conditions ? [...options.conditions] : null,
  };
  const releases = market.news.filter((item) => item.impact === 'high');
  snapshot['news.minutesAway'] =
    releases.length === 0
      ? NO_NEWS_MINUTES
      : Math.min(
          NO_NEWS_MINUTES,
          Math.round(Math.min(...releases.map((item) => Math.abs(item.time - time))) / MINUTE_MS),
        );
  // The reward as the grader measures it: the target's distance over the stop's (the ticket refuses a stop on the
  // wrong side before it gets here).
  const risk = plan.stop !== null ? Math.abs(plan.entry - plan.stop) : 0;
  snapshot['risk.plannedR'] =
    plan.target !== null && risk > 0 && (long ? plan.target > plan.entry : plan.target < plan.entry)
      ? Math.abs(plan.target - plan.entry) / risk
      : null;

  // Daily bias reads from bars alone, so imported data has it too.
  const move = dailyBiasMove(market.bars.D1, time, params.htfLookbackDays);
  if (move !== null) {
    snapshot['htf.bias'] =
      move >= params.htfMinMoveAtr ? 'bullish' : move <= -params.htfMinMoveAtr ? 'bearish' : 'neutral';
    snapshot['htf.withBias'] = (long ? move : -move) >= params.htfMinMoveAtr;
  }

  const truth = market.groundTruth;
  if (!truth) return { snapshot, take: null, shiftAt: null };

  // A live reading sees only what had formed by the moment; a scan reads the finished market as the grader does.
  const annotations = options.hindsight
    ? truth.annotations
    : truth.annotations.filter((annotation) => visible(annotation, time));
  const byId = new Map(truth.annotations.map((annotation) => [annotation.id, annotation] as const));
  const events = options.hindsight ? truth.events : truth.events.filter((event) => event.completedAt <= time);
  snapshot['smt.divergence'] = events.some((event) => event.type === 'smt-divergence');

  const main = mainTakeAt(truth.events, market.mainTakeId, options.hindsight ? Infinity : time);
  const { interaction, pool } = takeAnnotations(byId, main);
  let take: TakeReading | null = null;
  let takeStart = time;
  if (main) {
    const takeTime = interaction?.geometry.type === 'marker' ? interaction.geometry.point.time : main.completedAt;
    const clock = (interaction ? takeExtremeTime(market.base, interaction) : null) ?? takeTime;
    takeStart = main.startedAt;
    // The take's extreme on the stop's side: the low a long's take printed, or a short's high.
    const from = Math.max(0, indexAtTime(market.base, main.startedAt));
    const to = Math.max(0, indexAtTime(market.base, main.completedAt));
    let extreme = long ? Infinity : -Infinity;
    for (let index = from; index <= to; index++)
      extreme = long ? Math.min(extreme, market.base.l[index]!) : Math.max(extreme, market.base.h[index]!);
    if (Number.isFinite(extreme)) {
      take = { startedAt: main.startedAt, completedAt: main.completedAt, clock, extreme };
      let held = true;
      const until = indexAtTime(market.base, time - 1);
      for (let index = to + 1; index <= until; index++)
        if (long ? market.base.l[index]! < extreme : market.base.h[index]! > extreme) {
          held = false;
          break;
        }
      snapshot['take.extremeHeld'] = held;
      if (plan.stop !== null) snapshot['risk.stopBeyondSweep'] = long ? plan.stop < extreme : plan.stop > extreme;
    }
    const takeClass = interaction?.classification?.class ?? main.resolution ?? 'sweep';
    snapshot['take.class'] = takeClass;
    snapshot['take.windows'] = windowsAt(market.clock.minuteOfDay(clock));
    snapshot['take.minutesAgo'] = Math.max(0, Math.round((time - clock) / MINUTE_MS));
    snapshot['take.meaningful'] = liquidityAssessment(annotations, interaction, pool, params).meaningful;
    snapshot['take.inducementCleared'] = inducementAssessment(annotations, byId, interaction, pool, takeTime).cleared;
    if (pool) {
      snapshot['take.tier'] = pool.tier;
      snapshot['take.poolType'] = pool.poolType;
      snapshot['take.score'] = pool.score.total;
      snapshot['take.stopSide'] = long ? pool.side === 'sell-side' : pool.side === 'buy-side';
    }
  }

  const shift = shiftAssessment(annotations, long, takeStart, time);
  const confirmed = main !== null && (shift.structureBreak !== null || shift.bodyAtr >= params.shiftMinBodyAtr);
  snapshot['shift.confirmed'] = confirmed;
  snapshot['entry.afterConfirmation'] = confirmed;
  snapshot['shift.bodyAtr'] = main ? Math.round(shift.bodyAtr * 10) / 10 : null;
  if (shift.structureBreak) snapshot['shift.structureBreak'] = shift.structureBreak.breakKind;
  const shiftAt = confirmed
    ? (shift.structureBreak?.lifecycle.formedAt ?? displacementEnd(annotations, long, takeStart, time))
    : null;

  if (main) {
    const { retracement } = legRetracement(market.base, takeStart, time, plan.entry, long);
    if (Number.isFinite(retracement)) {
      snapshot['entry.retracement'] = Math.round(retracement * 1000) / 10;
      snapshot['entry.inDiscount'] = retracement >= params.locationMinRetracement;
      snapshot['entry.inOte'] = retracement >= params.ote[0] && retracement <= params.ote[1];
    }
    const confluence = confluenceAssessment(annotations, plan.entry, time, long, interaction, retracement, params);
    snapshot['entry.pdArrays'] = [...new Set(confluence.atEntry.map((annotation) => annotation.arrayType))];
    snapshot['entry.confluence'] = confluence.met;
  } else snapshot['entry.pdArrays'] = [];

  if (plan.target !== null) {
    const draw = drawAssessment(annotations, events, byId, plan.entry, plan.target, params);
    snapshot['draw.real'] = draw.draws;
  }
  return { snapshot, take, shiftAt };
}

/** When the strongest displacement after the take ended (the shift's time without a structure break). */
function displacementEnd(annotations: readonly Annotation[], long: boolean, from: UtcMs, to: UtcMs): UtcMs | null {
  const direction = long ? 'up' : 'down';
  let best: { atr: number; end: UtcMs } | null = null;
  for (const annotation of annotations) {
    if (annotation.kind !== 'event' || annotation.eventType !== 'displacement' || annotation.direction !== direction)
      continue;
    if (annotation.geometry.type !== 'path') continue;
    const start = annotation.geometry.points[0]?.time ?? 0;
    const end = annotation.geometry.points.at(-1)?.time ?? start;
    if (start < from || start > to) continue;
    if (!best || annotation.bodyAtr > best.atr) best = { atr: annotation.bodyAtr, end };
  }
  return best?.end ?? null;
}
