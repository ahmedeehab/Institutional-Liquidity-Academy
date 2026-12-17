/**
 * QA for price patterns: re-measures each candle formation and chart pattern the realizer drew against its house
 * definition, on the bars as they ended up (after rounding and every later event).
 */

import type { BarColumns, PricePatternId } from '../core';

export interface PatternCheck {
  ok: boolean;
  /** What was measured, for the QA report. */
  detail: string;
}

interface Candle {
  o: number;
  h: number;
  l: number;
  c: number;
}

const candleAt = (bars: BarColumns, index: number): Candle => ({
  o: bars.o[index]!,
  h: bars.h[index]!,
  l: bars.l[index]!,
  c: bars.c[index]!,
});

const body = (candle: Candle) => Math.abs(candle.c - candle.o);
const range = (candle: Candle) => Math.max(candle.h - candle.l, 1e-12);

/**
 * Candle formations, read on the bars of their own timeframe. `at` holds the formation's bar indices in order;
 * `bullish` is the formation's direction.
 */
export function checkCandleFormation(
  patternId: PricePatternId,
  bullish: boolean,
  bars: BarColumns,
  at: number[],
  atr: number,
): PatternCheck {
  const candles = at.filter((index) => index >= 0 && index < bars.length).map((index) => candleAt(bars, index));
  if (candles.length < at.length || candles.length === 0) return { ok: false, detail: 'bars missing' };
  const [first, second, third] = candles as [Candle, Candle | undefined, Candle | undefined];
  const up = (candle: Candle) => candle.c > candle.o;
  const down = (candle: Candle) => candle.c < candle.o;
  switch (patternId) {
    case 'pin-bar': {
      const nose = bullish ? Math.min(first.o, first.c) - first.l : first.h - Math.max(first.o, first.c);
      const closeAt = bullish ? (first.c - first.l) / range(first) : (first.h - first.c) / range(first);
      const ok = nose >= 2 * body(first) && nose >= 0.5 * range(first) && closeAt >= 0.6;
      return {
        ok,
        detail: `wick ${(nose / Math.max(body(first), 1e-12)).toFixed(1)}× body, close at ${(closeAt * 100).toFixed(0)}%`,
      };
    }
    case 'engulfing': {
      if (!second) return { ok: false, detail: 'second candle missing' };
      const ok = bullish
        ? down(first) && up(second) && second.c > first.o && second.l < first.l
        : up(first) && down(second) && second.c < first.o && second.h > first.h;
      return { ok, detail: ok ? 'second body engulfs the first and takes its extreme' : 'no engulfing pair' };
    }
    case 'star': {
      if (!second || !third) return { ok: false, detail: 'three candles needed' };
      const middle = (first.o + first.c) / 2;
      const ok =
        (bullish ? down(first) : up(first)) &&
        body(first) >= 0.25 * atr &&
        body(second) <= 0.6 * body(first) &&
        (bullish ? second.l < first.l : second.h > first.h) &&
        (bullish ? up(third) && third.c > middle : down(third) && third.c < middle);
      return { ok, detail: ok ? 'large, small, then a close past the first body’s middle' : 'not a star' };
    }
    case 'inside-bar': {
      const inside = candles.slice(1);
      const ok = inside.length > 0 && inside.every((candle) => candle.h < first.h && candle.l > first.l);
      return { ok, detail: `${inside.length} candle${inside.length === 1 ? '' : 's'} inside the mother bar` };
    }
    case 'outside-bar': {
      if (!second) return { ok: false, detail: 'second candle missing' };
      const ok = second.h > first.h && second.l < first.l && (bullish ? second.c > first.h : second.c < first.l);
      return { ok, detail: ok ? 'takes both extremes, closes beyond the far one' : 'not an outside bar' };
    }
    case 'doji': {
      const ok =
        body(first) <= 0.12 * range(first) &&
        first.h - Math.max(first.o, first.c) >= 0.2 * range(first) &&
        Math.min(first.o, first.c) - first.l >= 0.2 * range(first);
      return { ok, detail: `body ${((body(first) / range(first)) * 100).toFixed(0)}% of the range` };
    }
    case 'candle-range':
      return { ok: range(first) >= 0.6 * atr, detail: `range ${(range(first) / atr).toFixed(2)} ATR` };
    case 'power-of-three': {
      const r = range(first);
      const ok = bullish
        ? first.c > first.o && first.o - first.l >= 0.2 * r && (first.c - first.l) / r >= 0.6
        : first.c < first.o && first.h - first.o >= 0.2 * r && (first.h - first.c) / r >= 0.6;
      return { ok, detail: ok ? 'open, manipulation wick, expansion, close near the far end' : 'no power of three' };
    }
    default:
      return { ok: true, detail: 'not a candle formation' };
  }
}

/**
 * Chart patterns, read on their labelled points (and the take that resolved them, when known). `s` is +1 when the
 * pattern's liquidity sits above it (tops, rising wedges, bull flags break up), −1 for the mirror.
 */
export function checkChartPattern(
  patternId: PricePatternId,
  s: 1 | -1,
  points: { price: number; label: string }[],
  atr: number,
): PatternCheck {
  const price = (label: string) => points.find((point) => point.label === label)?.price;
  const beyond = (x: number | undefined, y: number | undefined) =>
    x !== undefined && y !== undefined && s * (x - y) > 0;
  switch (patternId) {
    case 'head-and-shoulders': {
      const ok = beyond(price('H'), price('LS')) && beyond(price('H'), price('RS'));
      return { ok, detail: ok ? 'head beyond both shoulders' : 'head not beyond the shoulders' };
    }
    case 'triple-top': {
      const one = price('1');
      const two = price('2');
      const ok = one !== undefined && two !== undefined && Math.abs(one - two) <= 0.2 * atr;
      return { ok, detail: ok ? 'first two tops level' : 'tops not level' };
    }
    case 'triangle': {
      const flat = ['A', 'C', 'E'].map(price).filter((value): value is number => value !== undefined);
      const level = flat.length === 3 && Math.max(...flat) - Math.min(...flat) <= 0.2 * atr;
      const closing = beyond(price('D'), price('B'));
      return {
        ok: level && closing,
        detail: level && closing ? 'flat side level, sloped side closing in' : 'not a triangle',
      };
    }
    case 'wedge': {
      const rising = beyond(price('4'), price('2')) && beyond(price('3'), price('1')) && beyond(price('5'), price('3'));
      return { ok: rising, detail: rising ? 'both sides sloping the same way' : 'sides do not slope together' };
    }
    case 'flag': {
      const prices = points.filter((point) => point.label === '').map((point) => point.price);
      const top = prices[0];
      const deepest = prices.length > 1 ? (s > 0 ? Math.min(...prices.slice(1)) : Math.max(...prices.slice(1))) : top;
      const pole = price('Pole');
      const ok =
        top !== undefined &&
        deepest !== undefined &&
        pole !== undefined &&
        Math.abs(top - deepest) <= 0.6 * Math.abs(top - pole) &&
        s * (top - deepest) > 0;
      return { ok, detail: ok ? 'shallow counter-trend drift after the pole' : 'flag too deep or not counter-trend' };
    }
    case 'quasimodo': {
      // The run beyond the QM level is a higher high for a bearish quasimodo and a lower low for a bullish one.
      const ok = beyond(price(s > 0 ? 'HH' : 'LL'), price('QML'));
      return { ok, detail: ok ? 'the run went beyond the QM level' : 'no run beyond the QM level' };
    }
    case 'three-drives': {
      const ok = beyond(price('2'), price('1')) && (price('3') === undefined || beyond(price('3'), price('2')));
      return { ok, detail: ok ? 'each drive beyond the last' : 'drives do not extend' };
    }
    default:
      return { ok: true, detail: 'not a chart pattern' };
  }
}

/** Display name of a pattern in its direction. */
export function patternName(patternId: PricePatternId, bullish: boolean): string {
  switch (patternId) {
    case 'pin-bar':
      return bullish ? 'Bullish pin bar' : 'Bearish pin bar';
    case 'engulfing':
      return bullish ? 'Bullish engulfing' : 'Bearish engulfing';
    case 'star':
      return bullish ? 'Morning star' : 'Evening star';
    case 'inside-bar':
      return 'Inside bar';
    case 'outside-bar':
      return bullish ? 'Bullish outside bar' : 'Bearish outside bar';
    case 'doji':
      return 'Doji';
    case 'candle-range':
      return 'Candle range';
    case 'power-of-three':
      return bullish ? 'Bullish power of three' : 'Bearish power of three';
    case 'head-and-shoulders':
      return bullish ? 'Inverse head and shoulders' : 'Head and shoulders';
    case 'triple-top':
      return bullish ? 'Triple bottom' : 'Triple top';
    case 'triangle':
      return bullish ? 'Ascending triangle' : 'Descending triangle';
    case 'wedge':
      return bullish ? 'Falling wedge' : 'Rising wedge';
    case 'flag':
      return bullish ? 'Bull flag' : 'Bear flag';
    case 'quasimodo':
      return bullish ? 'Bullish quasimodo' : 'Bearish quasimodo';
    case 'three-drives':
      return bullish ? 'Three drives down' : 'Three drives up';
  }
}

/** Zigzag turning points with a reversal threshold, in [from, to): each confirmed when price has turned enough. */
export function zigzag(
  bars: BarColumns,
  from: number,
  to: number,
  threshold: number,
): { index: number; side: 'high' | 'low'; price: number; confirmed: number }[] {
  const pivots: { index: number; side: 'high' | 'low'; price: number; confirmed: number }[] = [];
  const end = Math.min(to, bars.length);
  let high = from;
  let low = from;
  let direction = 0;
  let extreme = from;
  let index = from;
  for (; index < end; index++) {
    if (bars.h[index]! > bars.h[high]!) high = index;
    if (bars.l[index]! < bars.l[low]!) low = index;
    if (bars.h[high]! - bars.l[low]! >= threshold) {
      direction = high > low ? 1 : -1;
      extreme = direction > 0 ? high : low;
      break;
    }
  }
  if (direction === 0) return pivots;
  pivots.push(
    direction > 0
      ? { index: low, side: 'low', price: bars.l[low]!, confirmed: index }
      : { index: high, side: 'high', price: bars.h[high]!, confirmed: index },
  );
  for (index += 1; index < end; index++) {
    if (direction > 0) {
      if (bars.h[index]! >= bars.h[extreme]!) extreme = index;
      else if (bars.h[extreme]! - bars.l[index]! >= threshold) {
        pivots.push({ index: extreme, side: 'high', price: bars.h[extreme]!, confirmed: index });
        direction = -1;
        extreme = index;
      }
    } else if (bars.l[index]! <= bars.l[extreme]!) extreme = index;
    else if (bars.h[index]! - bars.l[extreme]! >= threshold) {
      pivots.push({ index: extreme, side: 'low', price: bars.l[extreme]!, confirmed: index });
      direction = 1;
      extreme = index;
    }
  }
  return pivots;
}
