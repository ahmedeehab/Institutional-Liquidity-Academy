/**
 * Columnar bar utilities: aggregation that nests every timeframe exactly (Blueprint §13.7),
 * ATR, and the small detectors the generator uses to read back what it drew.
 */

import type { Bar, BarColumns, TimeframeId, UtcMs } from '../core';
import { DAY_MINUTES, MINUTE_MS, nyMinuteOfDay, tradingDayOf, tradingDayStart } from './session-clock';

export function emptyColumns(length: number): BarColumns {
  return {
    t: new Float64Array(length),
    o: new Float64Array(length),
    h: new Float64Array(length),
    l: new Float64Array(length),
    c: new Float64Array(length),
    v: new Float64Array(length),
    length,
  };
}

export function barAt(columns: BarColumns, index: number): Bar {
  return {
    t: columns.t[index]!,
    o: columns.o[index]!,
    h: columns.h[index]!,
    l: columns.l[index]!,
    c: columns.c[index]!,
    v: columns.v[index]!,
  };
}

export function toBars(columns: BarColumns): Bar[] {
  return Array.from({ length: columns.length }, (_, index) => barAt(columns, index));
}

export function concatColumns(a: BarColumns, b: BarColumns): BarColumns {
  const out = emptyColumns(a.length + b.length);
  for (const key of ['t', 'o', 'h', 'l', 'c', 'v'] as const) {
    out[key].set(a[key].subarray(0, a.length), 0);
    out[key].set(b[key].subarray(0, b.length), a.length);
  }
  return out;
}

/** Bucket start of an intraday or daily bar; trading days and 4H bars start at 17:00 New York. */
export function bucketStart(time: UtcMs, timeframe: TimeframeId): UtcMs {
  switch (timeframe) {
    case 'M1':
    case 'M5':
    case 'M15':
    case 'H1': {
      const minutes = { M1: 1, M5: 5, M15: 15, H1: 60 }[timeframe] * MINUTE_MS;
      return Math.floor(time / minutes) * minutes;
    }
    case 'H4': {
      const dayStart = tradingDayStart(tradingDayOf(time));
      const step = 240 * MINUTE_MS;
      return dayStart + Math.floor((time - dayStart) / step) * step;
    }
    case 'D1':
      return tradingDayStart(tradingDayOf(time));
    case 'W1': {
      // The trading week opens Sunday 17:00 New York, i.e. the start of Monday's trading day.
      const day = tradingDayOf(time);
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const monday = new Date(Date.parse(`${day}T00:00:00Z`) - ((weekday + 6) % 7) * DAY_MINUTES * MINUTE_MS)
        .toISOString()
        .slice(0, 10);
      return tradingDayStart(monday);
    }
    case 'MN1': {
      const month = tradingDayOf(time).slice(0, 7);
      return Date.parse(`${month}-01T00:00:00Z`);
    }
  }
}

/**
 * Aggregates bars into `timeframe`. Intraday buckets take the bucket start as their time; weekly
 * and monthly bars take the time of their first constituent bar, so charts show real session opens.
 */
export function aggregate(columns: BarColumns, timeframe: TimeframeId): BarColumns {
  const keys: number[] = [];
  const starts: number[] = [];
  let previousKey = Number.NaN;
  for (let index = 0; index < columns.length; index++) {
    const key = bucketStart(columns.t[index]!, timeframe);
    if (key !== previousKey) {
      keys.push(key);
      starts.push(index);
      previousKey = key;
    }
  }
  const out = emptyColumns(keys.length);
  for (let bucket = 0; bucket < keys.length; bucket++) {
    const from = starts[bucket]!;
    const to = bucket + 1 < starts.length ? starts[bucket + 1]! : columns.length;
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (let index = from; index < to; index++) {
      high = Math.max(high, columns.h[index]!);
      low = Math.min(low, columns.l[index]!);
      volume += columns.v[index]!;
    }
    out.t[bucket] = timeframe === 'W1' || timeframe === 'MN1' ? columns.t[from]! : keys[bucket]!;
    out.o[bucket] = columns.o[from]!;
    out.h[bucket] = high;
    out.l[bucket] = low;
    out.c[bucket] = columns.c[to - 1]!;
    out.v[bucket] = volume;
  }
  return out;
}

/** Index of the bar containing `time` (bars sorted by time); -1 before the first bar. */
export function indexAtTime(columns: BarColumns, time: UtcMs): number {
  let lo = 0;
  let hi = columns.length - 1;
  if (hi < 0 || time < columns.t[0]!) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (columns.t[mid]! <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Wilder ATR; entries before `period` bars use the running mean of true ranges. */
export function atr(columns: BarColumns, period = 14): Float64Array {
  const out = new Float64Array(columns.length);
  let value = 0;
  for (let index = 0; index < columns.length; index++) {
    const high = columns.h[index]!;
    const low = columns.l[index]!;
    const previousClose = index > 0 ? columns.c[index - 1]! : columns.o[index]!;
    const trueRange = Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose));
    value = index < period ? (value * index + trueRange) / (index + 1) : (value * (period - 1) + trueRange) / period;
    out[index] = value;
  }
  return out;
}

export interface Gap {
  /** Index of the middle (displacement) candle. */
  index: number;
  direction: 'bullish' | 'bearish';
  top: number;
  bottom: number;
}

/** Three-candle fair value gaps whose middle candle lies in [from, to]. */
export function findFvgs(columns: BarColumns, from: number, to: number, minGap = 0): Gap[] {
  const gaps: Gap[] = [];
  for (let index = Math.max(1, from); index <= Math.min(to, columns.length - 2); index++) {
    const firstHigh = columns.h[index - 1]!;
    const firstLow = columns.l[index - 1]!;
    const thirdHigh = columns.h[index + 1]!;
    const thirdLow = columns.l[index + 1]!;
    if (thirdLow - firstHigh > minGap) gaps.push({ index, direction: 'bullish', top: thirdLow, bottom: firstHigh });
    if (firstLow - thirdHigh > minGap) gaps.push({ index, direction: 'bearish', top: firstLow, bottom: thirdHigh });
  }
  return gaps;
}

/** Fractal swing points with `left`/`right` bars on each side, in [from, to). */
export function findSwings(
  columns: BarColumns,
  from: number,
  to: number,
  left = 2,
  right = 2,
): { index: number; side: 'high' | 'low'; price: number }[] {
  const swings: { index: number; side: 'high' | 'low'; price: number }[] = [];
  for (let index = Math.max(left, from); index < Math.min(to, columns.length - right); index++) {
    const high = columns.h[index]!;
    const low = columns.l[index]!;
    let isHigh = true;
    let isLow = true;
    for (let offset = 1; offset <= Math.max(left, right); offset++) {
      if (offset <= left) {
        if (columns.h[index - offset]! >= high) isHigh = false;
        if (columns.l[index - offset]! <= low) isLow = false;
      }
      if (offset <= right) {
        if (columns.h[index + offset]! > high) isHigh = false;
        if (columns.l[index + offset]! < low) isLow = false;
      }
    }
    if (isHigh) swings.push({ index, side: 'high', price: high });
    if (isLow) swings.push({ index, side: 'low', price: low });
  }
  return swings;
}

/** Minutes after midnight New York for a bar time; re-exported for callers that only have bars. */
export function barMinuteOfDay(time: UtcMs): number {
  return nyMinuteOfDay(time);
}
