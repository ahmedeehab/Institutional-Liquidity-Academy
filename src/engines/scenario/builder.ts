/**
 * Path builder: writes 1-minute bars one at a time (Blueprint §14.1, steps 3–4 and 9).
 *
 * Closes follow random walks or Brownian bridges whose step size comes from a GARCH(1,1)-style
 * clustering term, the intraday seasonality curve and fat-tailed innovations. Guards keep resting
 * liquidity intact (no premature takes) until an event releases them; pins force a bar's exact
 * high or low where an engineered event needs it.
 */

import type { Prng, TimeframeId, UtcMs } from '../core';
import { DAY_MINUTES, MINUTE_MS, nextTradingDay, nyMinuteOfDay, seasonality, tradingDayStart } from './session-clock';

export interface Guard {
  /** Highs may not exceed this; closes stay below it by the margin. */
  ceiling: number | null;
  /** Lows may not go under this; closes stay above it by the margin. */
  floor: number | null;
  /** Sloped guards (trendlines, channels): change per bar after `anchorIndex`. */
  slope?: number;
  anchorIndex?: number;
}

export interface StepOptions {
  /** Scales the step size for this stretch (e.g. 0.5 for an efficient delivery). */
  volScale?: number;
  /** Extra ceiling/floor for this stretch only, on top of the active guards. */
  ceiling?: number | null;
  floor?: number | null;
  /** Wick size relative to the step size. */
  wickScale?: number;
}

const TF_MINUTES: Record<TimeframeId, number> = {
  M1: 1,
  M5: 5,
  M15: 15,
  H1: 60,
  H4: 240,
  D1: 1440,
  W1: 10080,
  MN1: 43200,
};

export function tfMinutes(timeframe: TimeframeId): number {
  return TF_MINUTES[timeframe];
}

export interface BuilderSettings {
  startDay: string;
  startPrice: number;
  /** Per-minute standard deviation of the close at seasonality 1, in price units. */
  sigma: number;
  wickMultiplier: number;
  bodyJitter: number;
  garch: { alpha: number; beta: number };
  degreesOfFreedom: number;
  tickSize: number;
}

export class PathBuilder {
  times: Float64Array;
  open: Float64Array;
  high: Float64Array;
  low: Float64Array;
  close: Float64Array;
  volume: Float64Array;
  /** Next bar to write. */
  index = 0;
  price: number;
  /** Multiplies the step size for everything written next (condition ramps, news decay). */
  volMultiplier = 1;
  /**
   * Room a sloped guard keeps from a flat guard on the other side before the flat one gives way
   * (see `yieldSqueezed`); 0 turns yielding off. The realizer sets it from the main timeframe's ATR.
   */
  squeezeGap = 0;
  /** Flat guards that gave way to a sloped guard, and the bar at which they did. */
  readonly yielded: { id: string; index: number }[] = [];
  private variance = 1;
  private days: string[] = [];
  private readonly guards = new Map<string, Guard>();
  private readonly prng: Prng;
  readonly settings: BuilderSettings;
  /** Per-bar normalized innovation, used to build the correlated twin. */
  innovations: Float64Array;
  /** Per-bar sigma actually used, for the correlated twin. */
  stepSigmas: Float64Array;

  constructor(settings: BuilderSettings, prng: Prng) {
    this.settings = settings;
    this.prng = prng;
    this.price = settings.startPrice;
    const capacity = 16 * DAY_MINUTES;
    this.times = new Float64Array(capacity);
    this.open = new Float64Array(capacity);
    this.high = new Float64Array(capacity);
    this.low = new Float64Array(capacity);
    this.close = new Float64Array(capacity);
    this.volume = new Float64Array(capacity);
    this.innovations = new Float64Array(capacity);
    this.stepSigmas = new Float64Array(capacity);
    this.appendDay(settings.startDay);
  }

  // ---- Time grid ---------------------------------------------------------------------------

  private filledTimes = 0;

  private appendDay(day: string) {
    this.days.push(day);
    const start = tradingDayStart(day);
    this.ensureCapacity(this.filledTimes + DAY_MINUTES);
    for (let minute = 0; minute < DAY_MINUTES; minute++) {
      this.times[this.filledTimes++] = start + minute * MINUTE_MS;
    }
  }

  private ensureCapacity(size: number) {
    if (size <= this.times.length) return;
    const grow = (array: Float64Array) => {
      const next = new Float64Array(Math.max(size, array.length * 2));
      next.set(array);
      return next;
    };
    this.times = grow(this.times);
    this.open = grow(this.open);
    this.high = grow(this.high);
    this.low = grow(this.low);
    this.close = grow(this.close);
    this.volume = grow(this.volume);
    this.innovations = grow(this.innovations);
    this.stepSigmas = grow(this.stepSigmas);
  }

  /** Makes sure the time grid reaches `index`, adding trading days (weekends skipped). */
  ensureTime(index: number) {
    while (index >= this.filledTimes) {
      this.appendDay(nextTradingDay(this.days[this.days.length - 1]!));
    }
  }

  timeAt(index: number): UtcMs {
    this.ensureTime(index);
    return this.times[index]!;
  }

  /** Index of the first bar at or after `time`. */
  indexAtOrAfter(time: UtcMs): number {
    let index = this.index;
    this.ensureTime(index);
    while (this.timeAt(index) < time) index++;
    return index;
  }

  /** True when bar `index` opens a bar of `timeframe` (New York clock, 17:00 day boundary). */
  isBoundary(index: number, timeframe: TimeframeId): boolean {
    const time = this.timeAt(index);
    const minutes = tfMinutes(timeframe);
    if (minutes <= 60) return Math.round(time / MINUTE_MS) % minutes === 0;
    // H4 and daily buckets are anchored to the 17:00 New York trading-day open.
    const sinceDayOpen = (nyMinuteOfDay(time) - 17 * 60 + DAY_MINUTES) % DAY_MINUTES;
    return sinceDayOpen % Math.min(minutes, DAY_MINUTES) === 0;
  }

  /** First boundary of `timeframe` at or after `index`. */
  nextBoundary(index: number, timeframe: TimeframeId): number {
    let cursor = index;
    while (!this.isBoundary(cursor, timeframe)) cursor++;
    return cursor;
  }

  /** Index of the next time the New York clock reads hour:minute, at or after `from`. */
  nextClockIndex(from: number, hour: number, minute: number): number {
    const target = hour * 60 + minute;
    let cursor = from;
    while (nyMinuteOfDay(this.timeAt(cursor)) !== target) cursor++;
    return cursor;
  }

  // ---- Guards --------------------------------------------------------------------------------

  setGuard(id: string, guard: Guard) {
    this.guards.set(id, guard);
  }

  clearGuard(id: string) {
    this.guards.delete(id);
  }

  clearAllGuards() {
    this.guards.clear();
  }

  /** Removes guards that would stop a move from `from` to `to`; returns their ids. */
  clearGuardsBetween(from: number, to: number): string[] {
    const removed: string[] = [];
    for (const [id, guard] of this.guards) {
      const shift = guard.slope ? guard.slope * (this.index - (guard.anchorIndex ?? this.index)) : 0;
      if (to > from && guard.ceiling !== null && guard.ceiling + shift < to) removed.push(id);
      if (to < from && guard.floor !== null && guard.floor + shift > to) removed.push(id);
    }
    for (const id of removed) this.guards.delete(id);
    return removed;
  }

  /**
   * A falling ceiling line (lower highs) that closes in on a flat floor, or a rising floor line that
   * closes in on a flat ceiling, would pin price in a flat band between them. The flat guard gives
   * way, as support does under a descending triangle: price may now trade through it, and `yielded`
   * records which guard went and when, so the realizer can mark its pool broken where price crosses.
   */
  private yieldSqueezed() {
    if (this.squeezeGap <= 0 || this.guards.size < 2) return;
    let lineCeiling: number | null = null;
    let lineFloor: number | null = null;
    for (const guard of this.guards.values()) {
      if (!guard.slope) continue;
      const shift = guard.slope * (this.index - (guard.anchorIndex ?? this.index));
      if (guard.ceiling !== null)
        lineCeiling = lineCeiling === null ? guard.ceiling + shift : Math.min(lineCeiling, guard.ceiling + shift);
      if (guard.floor !== null)
        lineFloor = lineFloor === null ? guard.floor + shift : Math.max(lineFloor, guard.floor + shift);
    }
    if (lineCeiling === null && lineFloor === null) return;
    for (const [id, guard] of this.guards) {
      if (guard.slope) continue;
      const squeezed =
        (lineCeiling !== null && guard.floor !== null && lineCeiling - guard.floor < this.squeezeGap) ||
        (lineFloor !== null && guard.ceiling !== null && guard.ceiling - lineFloor < this.squeezeGap);
      if (squeezed) {
        this.guards.delete(id);
        this.yielded.push({ id, index: this.index });
      }
    }
  }

  /** Effective ceiling and floor for the next bar. */
  bounds(options: StepOptions = {}): Guard {
    let ceiling = options.ceiling ?? null;
    let floor = options.floor ?? null;
    for (const guard of this.guards.values()) {
      const shift = guard.slope ? guard.slope * (this.index - (guard.anchorIndex ?? this.index)) : 0;
      if (guard.ceiling !== null) {
        const value = guard.ceiling + shift;
        ceiling = ceiling === null ? value : Math.min(ceiling, value);
      }
      if (guard.floor !== null) {
        const value = guard.floor + shift;
        floor = floor === null ? value : Math.max(floor, value);
      }
    }
    return { ceiling, floor };
  }

  // ---- Volatility -----------------------------------------------------------------------------

  /** Step size for the bar about to be written. */
  stepSigma(volScale = 1): number {
    const time = this.timeAt(this.index);
    return (
      this.settings.sigma *
      this.volMultiplier *
      volScale *
      Math.sqrt(this.variance) *
      (0.35 + 0.65 * seasonalityAt(time))
    );
  }

  private innovation(): number {
    return this.prng.studentT(this.settings.degreesOfFreedom);
  }

  private updateVariance(z: number) {
    const { alpha, beta } = this.settings.garch;
    const omega = Math.max(0, 1 - alpha - beta);
    this.variance = Math.min(9, Math.max(0.15, omega + alpha * z * z + beta * this.variance));
  }

  // ---- Writing bars ----------------------------------------------------------------------------

  /** Writes one bar that closes at `close`, with wicks from the noise model and the bounds. */
  writeBar(close: number, sigma: number, options: StepOptions = {}, z = 0): number {
    this.ensureTime(this.index);
    this.yieldSqueezed();
    const index = this.index;
    const { ceiling, floor } = this.bounds(options);
    const open = this.price;
    const wickScale = (options.wickScale ?? 1) * this.settings.wickMultiplier;
    let high = Math.max(open, close) + Math.abs(this.prng.normal(0, sigma * 0.55 * wickScale));
    let low = Math.min(open, close) - Math.abs(this.prng.normal(0, sigma * 0.55 * wickScale));
    if (ceiling !== null) high = Math.max(Math.min(high, ceiling), Math.max(open, close));
    if (floor !== null) low = Math.min(Math.max(low, floor), Math.min(open, close));
    this.open[index] = open;
    this.high[index] = high;
    this.low[index] = low;
    this.close[index] = close;
    const minute = nyMinuteOfDay(this.times[index]!);
    this.volume[index] = Math.round(
      100 *
        (0.4 + seasonalityAt(this.times[index]!)) *
        (1 + Math.abs(close - open) / Math.max(sigma, 1e-12)) *
        (0.7 + 0.6 * this.prng.next()) *
        (minute >= 17 * 60 && minute < 18 * 60 ? 0.4 : 1),
    );
    this.innovations[index] = z;
    this.stepSigmas[index] = sigma;
    this.price = close;
    this.index++;
    return index;
  }

  /** Clamps a candidate close into the bounds, reflecting off them like a barrier. */
  private reflect(value: number, bounds: Guard, margin: number): number {
    let next = value;
    for (let pass = 0; pass < 3; pass++) {
      if (bounds.ceiling !== null && next > bounds.ceiling - margin) next = 2 * (bounds.ceiling - margin) - next;
      if (bounds.floor !== null && next < bounds.floor + margin) next = 2 * (bounds.floor + margin) - next;
    }
    if (bounds.ceiling !== null) next = Math.min(next, bounds.ceiling - margin);
    if (bounds.floor !== null) next = Math.max(next, bounds.floor + margin);
    return next;
  }

  /**
   * Free walk for `bars` minutes: drift per bar, optional mean reversion to a centre, bounded by
   * the guards. Returns the index after the last bar written.
   */
  walk(
    bars: number,
    drift = 0,
    options: StepOptions & { meanReversion?: { center: number; kappa: number } | null } = {},
  ): number {
    for (let step = 0; step < bars; step++) {
      this.yieldSqueezed();
      const sigma = this.stepSigma(options.volScale);
      const z = this.innovation();
      let next = this.price + drift + sigma * z;
      if (options.meanReversion) next -= options.meanReversion.kappa * (this.price - options.meanReversion.center);
      next = this.reflect(next, this.bounds(options), sigma * 0.3);
      this.writeBar(next, sigma, options, z);
      this.updateVariance(z);
    }
    return this.index;
  }

  /**
   * Brownian bridge to `target` over `bars` minutes: the last bar closes exactly at the target.
   * Bounds are respected on the way (the target itself is clamped into them).
   */
  bridge(bars: number, target: number, options: StepOptions = {}): number {
    const steps = Math.max(1, Math.round(bars));
    let goal = target;
    for (let step = 0; step < steps; step++) {
      const remaining = steps - step;
      const yieldedBefore = this.yielded.length;
      this.yieldSqueezed();
      const bounds = this.bounds(options);
      // A guard that gave way mid-bridge frees the path: aim at the real target again.
      if (remaining === 1 || step === 0 || this.yielded.length !== yieldedBefore) {
        goal = target;
        if (bounds.ceiling !== null) goal = Math.min(goal, bounds.ceiling - this.settings.sigma * 0.05);
        if (bounds.floor !== null) goal = Math.max(goal, bounds.floor + this.settings.sigma * 0.05);
      }
      const sigma = this.stepSigma(options.volScale);
      const z = this.innovation();
      let next =
        remaining === 1
          ? goal
          : this.price + (goal - this.price) / remaining + sigma * Math.sqrt((remaining - 1) / remaining) * z;
      if (remaining > 1) next = this.reflect(next, bounds, sigma * 0.25);
      this.writeBar(next, sigma, options, z);
      this.updateVariance(z * 0.6);
    }
    return this.index;
  }

  /** Forces the high of an already written bar (keeps OHLC consistent). */
  pinHigh(index: number, price: number) {
    this.high[index] = Math.max(price, this.open[index]!, this.close[index]!);
  }

  /** Forces the low of an already written bar. */
  pinLow(index: number, price: number) {
    this.low[index] = Math.min(price, this.open[index]!, this.close[index]!);
  }

  /** Opens the next bar away from the previous close (news jumps, crisis gaps). */
  gap(amount: number) {
    this.price += amount;
  }

  // ---- Reading back -------------------------------------------------------------------------------

  /** Highest high and lowest low of bars [from, to). */
  extremes(from: number, to: number): { high: number; low: number; highIndex: number; lowIndex: number } {
    let high = -Infinity;
    let low = Infinity;
    let highIndex = from;
    let lowIndex = from;
    for (let index = from; index < to; index++) {
      if (this.high[index]! > high) {
        high = this.high[index]!;
        highIndex = index;
      }
      if (this.low[index]! < low) {
        low = this.low[index]!;
        lowIndex = index;
      }
    }
    return { high, low, highIndex, lowIndex };
  }

  /** Columns trimmed to the bars written so far. */
  finish() {
    const length = this.index;
    return {
      t: this.times.slice(0, length),
      o: this.open.slice(0, length),
      h: this.high.slice(0, length),
      l: this.low.slice(0, length),
      c: this.close.slice(0, length),
      v: this.volume.slice(0, length),
      length,
    };
  }
}

/** Seasonality at a UTC time, via the New York clock. */
function seasonalityAt(time: UtcMs): number {
  return seasonality(nyMinuteOfDay(time));
}
