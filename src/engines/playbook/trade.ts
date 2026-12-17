/**
 * The playbook's own trade on a generated market's setup (Blueprint §18.4): the entry its model gives, the stop its
 * rule places, its targets and management, walked through the 1-minute bars. Conservative: when one bar reaches both
 * the stop and a target, the stop came first; the bar that fills the entry can stop it out but not reach a target.
 */

import type { Direction, PdArrayAnnotation, PdArrayType, Price, UtcMs } from '../core';
import { TIMEFRAMES } from '../core';
import type { Market } from '../execution/market';
import type { SetupFacts } from '../evaluation/types';
import { BREAKEVEN_BAND_R } from '../statistics/summary';
import { atr, indexAtTime } from '../scenario/bars';
import type { ManagementRule, PlaybookDefinition, PlaybookTrade, StopRule, TargetRule } from './types';

/** How long a limit entry waits for price to come back, after the setup's moment. */
export const MAX_FILL_WAIT_MS = 8 * 3_600_000;
/** The OTE entry: the sweet spot of the 62–79% band. */
export const OTE_LEVEL = 0.705;

const MINUTE_MS = 60_000;

export type EntryFill = { price: Price; time: UtcMs; index: number; array: PdArrayAnnotation | null };
export type Placed<T> = { ok: true; value: T } | { ok: false; reason: 'no-entry' | 'no-target'; detail: string };

const fail = (reason: 'no-entry' | 'no-target', detail: string) => ({ ok: false as const, reason, detail });

/** ATR(14) of the 15-minute bars at a moment: the last bar closed by then (stops and trails are sized on it). */
export function chartAtr(market: Market, time: UtcMs, cache = new WeakMap<Market, Float64Array>()): number {
  const m15 = market.bars.M15 ?? market.base;
  let series = cache.get(market);
  if (!series) {
    series = atr(m15, 14);
    cache.set(market, series);
  }
  const index = indexAtTime(m15, time) - 1;
  return index >= 0 ? series[index]! : (series[0] ?? 0);
}

const ARRAY_FOR_MODEL: Partial<Record<PlaybookDefinition['entry']['model'], PdArrayType>> = {
  'fvg-consequent-encroachment': 'fvg',
  'fvg-edge': 'fvg',
  'order-block-mean-threshold': 'order-block',
  'breaker-retest': 'breaker',
};

const ARRAY_WORDS: Partial<Record<PdArrayType, string>> = {
  fvg: 'fair value gap',
  'order-block': 'order block',
  breaker: 'breaker',
};

/** How far back before the take an entry array may have formed (a breaker or order block is often older). */
const ARRAY_LOOKBACK_MS = 12 * 3_600_000;

/**
 * The entry array: of the arrays of a type in the trade's direction that existed by half an hour after the shift
 * (and formed at most twelve hours before the take), the one that holds the setup's own entry level, else the latest
 * one formed after the take, else the latest one.
 */
function entryArray(market: Market, setup: SetupFacts, type: PdArrayType): PdArrayAnnotation | null {
  const direction = setup.direction === 'long' ? 'bullish' : 'bearish';
  const until = (setup.shiftAt ?? setup.take.completedAt) + 30 * MINUTE_MS;
  const candidates = (market.groundTruth?.annotations ?? [])
    .filter(
      (annotation): annotation is PdArrayAnnotation =>
        annotation.kind === 'pd-array' &&
        annotation.arrayType === type &&
        annotation.direction === direction &&
        annotation.geometry.type === 'zone' &&
        annotation.lifecycle.formedAt >= setup.take.startedAt - ARRAY_LOOKBACK_MS &&
        annotation.lifecycle.formedAt <= until,
    )
    .sort((a, b) => a.lifecycle.formedAt - b.lifecycle.formedAt);
  const entry = setup.plan?.entry;
  const holding =
    entry === undefined
      ? undefined
      : candidates.findLast(
          (annotation) =>
            annotation.geometry.type === 'zone' &&
            entry >= annotation.geometry.bottom - 1e-9 &&
            entry <= annotation.geometry.top + 1e-9,
        );
  const afterTake = candidates.filter((annotation) => annotation.lifecycle.formedAt >= setup.take.startedAt);
  return holding ?? afterTake.at(-1) ?? candidates.at(-1) ?? null;
}

/**
 * Waits for price to come back to a limit level from `from`: filled on the first bar that trades through it, unless
 * price reaches `runAway` first (the move left without the retrace).
 */
function waitForFill(
  market: Market,
  level: Price,
  long: boolean,
  from: UtcMs,
  runAway: Price | null,
): { index: number; time: UtcMs } | 'ran' | 'timeout' {
  const { base } = market;
  // Bars are rounded to the tick and a setup's levels are not: a touch within a tick fills.
  const tolerance = market.instrument.tickSize;
  const start = Math.max(0, indexAtTime(base, from - 1) + 1);
  const last = Math.min(market.endIndex, indexAtTime(base, from + MAX_FILL_WAIT_MS));
  for (let index = start; index <= last; index++) {
    if (long ? base.l[index]! <= level + tolerance : base.h[index]! >= level - tolerance)
      return { index, time: base.t[index]! };
    if (runAway !== null && (long ? base.h[index]! >= runAway : base.l[index]! <= runAway)) return 'ran';
  }
  return 'timeout';
}

/** Where and when the entry model fills on this setup. */
export function placeEntry(market: Market, setup: SetupFacts, definition: PlaybookDefinition): Placed<EntryFill> {
  const long = setup.direction === 'long';
  const model = definition.entry.model;
  const after = setup.shiftAt ?? setup.take.completedAt;
  // The move leaves without the trade when price reaches where the setup aims (its own target, else its draw) first;
  // a draw on the wrong side of the trade (a setup built to fail) cannot.
  const aim = [setup.plan?.target, setup.draw?.price].find(
    (price): price is number =>
      price !== undefined &&
      (long ? price > (setup.plan?.entry ?? setup.take.extreme) : price < (setup.plan?.entry ?? setup.take.extreme)),
  );
  const runAway = aim ?? null;
  const fill = (level: Price, from: UtcMs, array: PdArrayAnnotation | null, what: string): Placed<EntryFill> => {
    const result = waitForFill(market, level, long, from, runAway);
    if (result === 'ran') return fail('no-entry', `Price ran to the draw without coming back to ${what}.`);
    if (result === 'timeout')
      return fail('no-entry', `Price did not come back to ${what} within ${MAX_FILL_WAIT_MS / 3_600_000} hours.`);
    return { ok: true, value: { price: level, time: result.time, index: result.index, array } };
  };

  if (model === 'market-on-confirmation') {
    if (setup.shiftAt === null) return fail('no-entry', 'No shift confirmed the setup.');
    const index = indexAtTime(market.base, setup.shiftAt);
    if (index < 0) return fail('no-entry', 'The shift is outside the market’s bars.');
    return {
      ok: true,
      value: {
        price: market.base.c[index]!,
        time: market.base.t[index]! + market.baseMs,
        index: index + 1,
        array: null,
      },
    };
  }
  if (model === 'limit-at-level') {
    if (!setup.plan) return fail('no-entry', 'The setup has no entry level of its own.');
    return fill(setup.plan.entry, setup.plan.at, null, 'the setup’s entry level');
  }
  if (model === 'ote') {
    if (setup.shiftAt === null) return fail('no-entry', 'No shift confirmed the setup, so the leg has no end.');
    const end = setup.shiftAt + 30 * MINUTE_MS;
    let far = long ? -Infinity : Infinity;
    const from = Math.max(0, indexAtTime(market.base, setup.take.startedAt));
    const to = indexAtTime(market.base, end);
    for (let index = from; index <= to; index++)
      far = long ? Math.max(far, market.base.h[index]!) : Math.min(far, market.base.l[index]!);
    if (!Number.isFinite(far)) return fail('no-entry', 'The leg could not be measured.');
    const level = far - (far - setup.take.extreme) * OTE_LEVEL;
    return fill(level, end, null, 'the OTE level');
  }
  const type = ARRAY_FOR_MODEL[model]!;
  const array = entryArray(market, setup, type);
  if (array?.geometry.type !== 'zone')
    return fail('no-entry', `No ${ARRAY_WORDS[type]} in the trade’s direction formed after the take.`);
  const level =
    model === 'fvg-edge' || model === 'breaker-retest'
      ? long
        ? array.geometry.top
        : array.geometry.bottom
      : array.consequentEncroachment;
  return fill(level, Math.max(array.lifecycle.formedAt, after), array, `the ${ARRAY_WORDS[type]}`);
}

/** The stop the rule places for this entry. */
export function placeStop(market: Market, setup: SetupFacts, entry: EntryFill, rule: StopRule | null): Placed<Price> {
  if (!rule) return fail('no-entry', 'The playbook has no stop rule.');
  const long = setup.direction === 'long';
  const range = chartAtr(market, entry.time);
  const buffer =
    (rule.bufferTicks ?? 0) * market.instrument.tickSize +
    (rule.anchor === 'fixed-atr' ? 0 : (rule.bufferAtr ?? 0) * range);
  const beyond = (price: Price) => (long ? price - buffer : price + buffer);
  let stop: Price;
  switch (rule.anchor) {
    case 'fixed-atr':
      stop = long ? entry.price - (rule.bufferAtr ?? 0) * range : entry.price + (rule.bufferAtr ?? 0) * range;
      break;
    case 'pd-array-edge':
      stop =
        entry.array?.geometry.type === 'zone'
          ? beyond(long ? entry.array.geometry.bottom : entry.array.geometry.top)
          : beyond(setup.take.extreme);
      break;
    case 'structure-invalidation': {
      const from = Math.max(0, indexAtTime(market.base, setup.shiftAt ?? setup.take.completedAt));
      let extreme = long ? Infinity : -Infinity;
      for (let index = from; index < entry.index; index++)
        extreme = long ? Math.min(extreme, market.base.l[index]!) : Math.max(extreme, market.base.h[index]!);
      const usable = Number.isFinite(extreme) && (long ? extreme < entry.price : extreme > entry.price);
      stop = beyond(usable ? extreme : setup.take.extreme);
      break;
    }
    default:
      stop = beyond(setup.take.extreme);
  }
  if (long ? stop >= entry.price : stop <= entry.price)
    return fail('no-entry', 'The stop rule puts the stop on the wrong side of the entry.');
  return { ok: true, value: stop };
}

/** The target prices, nearest first, with the share each closes (the last closes the rest). */
export function placeTargets(
  market: Market,
  setup: SetupFacts,
  entry: EntryFill,
  stop: Price,
  rules: readonly TargetRule[],
): Placed<{ price: Price; fraction: number }[]> {
  if (rules.length === 0) return fail('no-target', 'The playbook has no target.');
  const long = setup.direction === 'long';
  const risk = Math.abs(entry.price - stop);
  const beyond = (price: Price) => (long ? price > entry.price : price < entry.price);
  // Where the setup aims: its own target, else the pool it was drawn to (a setup built to fail draws the other way).
  const draw =
    [setup.plan?.target, setup.draw?.price].find((price): price is number => price !== undefined && beyond(price)) ??
    null;
  const placed: { price: Price; fraction: number }[] = [];
  for (const rule of rules) {
    let price: Price | null;
    if (rule.kind === 'fixed-r') price = long ? entry.price + rule.r * risk : entry.price - rule.r * risk;
    else if (rule.kind === 'opposing-pool') price = draw;
    else if (rule.kind === 'internal-to-external') {
      const side = long ? 'buy-side' : 'sell-side';
      const internal = (market.groundTruth?.annotations ?? [])
        .filter(
          (annotation) =>
            annotation.kind === 'pool' &&
            annotation.tier === 'internal' &&
            annotation.side === side &&
            annotation.geometry.type === 'level' &&
            annotation.lifecycle.formedAt <= entry.time &&
            beyond(annotation.geometry.price),
        )
        .map((annotation) => (annotation.geometry.type === 'level' ? annotation.geometry.price : 0))
        .sort((a, b) => Math.abs(a - entry.price) - Math.abs(b - entry.price))[0];
      price = internal ?? draw;
    } else {
      // The trading day's extreme so far, on the target side.
      const day = market.clock.dayOf(entry.time);
      let extreme = long ? -Infinity : Infinity;
      for (let index = entry.index - 1; index >= 0 && market.clock.dayOf(market.base.t[index]!) === day; index--)
        extreme = long ? Math.max(extreme, market.base.h[index]!) : Math.min(extreme, market.base.l[index]!);
      price = Number.isFinite(extreme) && beyond(extreme) ? extreme : draw;
    }
    if (price === null || !beyond(price))
      return fail(
        'no-target',
        `No ${rule.kind === 'fixed-r' ? 'room' : 'pool'} for target ${placed.length + 1} beyond the entry.`,
      );
    placed.push({ price, fraction: rule.fraction });
  }
  placed.sort((a, b) => Math.abs(a.price - entry.price) - Math.abs(b.price - entry.price));
  return { ok: true, value: placed };
}

/** Walks the trade bar by bar with its management; the position closes at the stop, its targets, a time stop or the data's end. */
export function walkTrade(
  market: Market,
  direction: Direction,
  entry: EntryFill,
  initialStop: Price,
  targets: readonly { price: Price; fraction: number }[],
  management: readonly ManagementRule[],
): PlaybookTrade {
  const long = direction === 'long';
  const sign = long ? 1 : -1;
  const risk = Math.abs(entry.price - initialStop);
  const at = (r: number) => entry.price + sign * r * risk;
  const reached = (high: number, low: number, price: Price) => (long ? high >= price : low <= price);
  const { base } = market;

  // Partial exits and targets in the order price meets them.
  const exits = [
    ...targets.map((target, index) => ({
      price: target.price,
      fraction: index === targets.length - 1 ? Infinity : target.fraction,
      final: index === targets.length - 1,
    })),
    ...management.flatMap((rule) =>
      rule.kind === 'partial' ? [{ price: at(rule.atR), fraction: rule.fraction, final: false }] : [],
    ),
  ].sort((a, b) => sign * (a.price - b.price));
  const breakEven = management.find((rule) => rule.kind === 'break-even');
  const trail = management.find((rule) => rule.kind === 'trail' && rule.method === 'atr');
  const timeStop = management.find((rule) => rule.kind === 'time-stop');
  const deadline =
    timeStop?.kind === 'time-stop'
      ? entry.time + timeStop.bars * (TIMEFRAMES[timeStop.timeframe].durationMs ?? MINUTE_MS)
      : Infinity;

  let stop = initialStop;
  let stopKind: PlaybookTrade['exitReason'] = 'stop';
  let remaining = 1;
  let realized = 0;
  let next = 0;
  let exitTime: UtcMs | null = null;
  let exitReason: PlaybookTrade['exitReason'] = 'open';
  const close = (price: Price, share: number) => {
    const part = Math.min(share, remaining);
    realized += (part * sign * (price - entry.price)) / risk;
    remaining -= part;
  };

  const last = Math.max(entry.index, market.endIndex);
  for (let index = entry.index; index <= last && index < base.length; index++) {
    const high = base.h[index]!;
    const low = base.l[index]!;
    const time = base.t[index]!;
    if (long ? low <= stop : high >= stop) {
      close(stop, remaining);
      exitTime = time;
      exitReason = stopKind;
      break;
    }
    if (index === entry.index) continue;
    while (next < exits.length && reached(high, low, exits[next]!.price)) {
      const exit = exits[next]!;
      close(exit.price, exit.final ? remaining : exit.fraction);
      next++;
      if (remaining <= 1e-9) break;
    }
    if (remaining <= 1e-9) {
      exitTime = time;
      exitReason = 'target';
      break;
    }
    if (time + market.baseMs >= deadline) {
      close(base.c[index]!, remaining);
      exitTime = time + market.baseMs;
      exitReason = 'time-stop';
      break;
    }
    if (breakEven?.kind === 'break-even' && stopKind === 'stop' && reached(high, low, at(breakEven.atR))) {
      if (long ? entry.price > stop : entry.price < stop) {
        stop = entry.price;
        stopKind = 'break-even';
      }
    }
    if (trail?.kind === 'trail') {
      const distance = (trail.atrMultiple ?? 1) * chartAtr(market, time);
      const candidate = long ? high - distance : low + distance;
      if (long ? candidate > stop : candidate < stop) {
        stop = candidate;
        stopKind = 'trail';
      }
    }
  }
  if (remaining > 1e-9 && exitTime === null) {
    const index = Math.min(last, base.length - 1);
    close(base.c[index]!, remaining);
  }
  const rMultiple = Math.round(realized * 100) / 100;
  const finalTarget = targets[targets.length - 1]?.price ?? entry.price;
  return {
    direction,
    entryTime: entry.time,
    entry: entry.price,
    stop: initialStop,
    targets: targets.map((target) => ({ price: target.price, fraction: target.fraction })),
    plannedR: Math.round((Math.abs(finalTarget - entry.price) / risk) * 100) / 100,
    rMultiple,
    outcome:
      exitReason === 'open'
        ? 'open'
        : rMultiple > BREAKEVEN_BAND_R
          ? 'win'
          : rMultiple < -BREAKEVEN_BAND_R
            ? 'loss'
            : 'scratch',
    exitTime,
    exitReason,
  };
}
