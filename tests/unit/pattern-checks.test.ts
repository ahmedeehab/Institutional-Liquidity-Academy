/**
 * The pattern QA (src/engines/scenario/pattern-checks.ts): each candle formation and chart pattern against its house
 * definition, on hand-built bars and points, and the zigzag that labels swings.
 */

import { describe, expect, it } from 'vitest';
import type { BarColumns } from '@/engines/core';
import { checkCandleFormation, checkChartPattern, patternName, zigzag } from '@/engines/scenario/pattern-checks';

/** Bars from [open, high, low, close] rows, one minute apart. */
function bars(rows: [number, number, number, number][]): BarColumns {
  const column = (pick: (row: [number, number, number, number]) => number) => Float64Array.from(rows.map(pick));
  return {
    t: Float64Array.from(rows.map((_, index) => index * 60_000)),
    o: column((row) => row[0]),
    h: column((row) => row[1]),
    l: column((row) => row[2]),
    c: column((row) => row[3]),
    v: new Float64Array(rows.length),
    length: rows.length,
  };
}

const ATR = 1;
const point = (label: string, price: number, index = 0) => ({ index, price, label });

describe('candle formations', () => {
  it('pin bar: a nose at least twice the body and half the range, closing away from it', () => {
    const bullish = bars([[10, 10.3, 8, 10.2]]);
    expect(checkCandleFormation('pin-bar', true, bullish, [0], ATR).ok).toBe(true);
    const fat = bars([[10, 10.3, 9.6, 9.7]]);
    expect(checkCandleFormation('pin-bar', true, fat, [0], ATR).ok).toBe(false);
  });

  it('engulfing: the second body closes beyond the first open and takes its extreme', () => {
    const pair = bars([
      [10.5, 10.6, 10, 10.1],
      [10.1, 10.9, 9.9, 10.8],
    ]);
    expect(checkCandleFormation('engulfing', true, pair, [0, 1], ATR).ok).toBe(true);
    const short = bars([
      [10.5, 10.6, 10, 10.1],
      [10.1, 10.45, 10.05, 10.4],
    ]);
    expect(checkCandleFormation('engulfing', true, short, [0, 1], ATR).ok).toBe(false);
  });

  it('star: a large body, a small one past its extreme, and a close past the first body’s middle', () => {
    const star = bars([
      [11, 11.1, 10, 10.1],
      [10.1, 10.2, 9.8, 10],
      [10, 10.8, 9.95, 10.7],
    ]);
    expect(checkCandleFormation('star', true, star, [0, 1, 2], ATR).ok).toBe(true);
    const weak = bars([
      [11, 11.1, 10, 10.1],
      [10.1, 10.2, 9.8, 10],
      [10, 10.4, 9.95, 10.3],
    ]);
    expect(checkCandleFormation('star', true, weak, [0, 1, 2], ATR).ok).toBe(false);
  });

  it('inside and outside bars, judged on the range of the candle before', () => {
    const inside = bars([
      [10, 11, 9, 10.5],
      [10.5, 10.8, 9.5, 10],
    ]);
    expect(checkCandleFormation('inside-bar', true, inside, [0, 1], ATR).ok).toBe(true);
    const outside = bars([
      [10, 10.5, 9.8, 10.2],
      [10.2, 10.9, 9.6, 10.7],
    ]);
    expect(checkCandleFormation('outside-bar', true, outside, [0, 1], ATR).ok).toBe(true);
    expect(checkCandleFormation('outside-bar', false, outside, [0, 1], ATR).ok).toBe(false);
  });

  it('doji: a tiny body with wicks on both sides', () => {
    expect(checkCandleFormation('doji', true, bars([[10, 10.5, 9.5, 10.02]]), [0], ATR).ok).toBe(true);
    expect(checkCandleFormation('doji', true, bars([[10, 10.05, 9.5, 10.02]]), [0], ATR).ok).toBe(false);
  });

  it('power of three: open, a manipulation wick against the close, expansion and a close near the far end', () => {
    expect(checkCandleFormation('power-of-three', true, bars([[10, 11, 9.6, 10.9]]), [0], ATR).ok).toBe(true);
    expect(checkCandleFormation('power-of-three', true, bars([[10, 11, 9.98, 10.9]]), [0], ATR).ok).toBe(false);
  });
});

describe('chart patterns', () => {
  it('head and shoulders: the head beyond both shoulders', () => {
    const points = [point('LS', 10), point('H', 11), point('RS', 10.2)];
    expect(checkChartPattern('head-and-shoulders', 1, points, ATR).ok).toBe(true);
    expect(checkChartPattern('head-and-shoulders', 1, [point('LS', 10), point('H', 9.8), point('RS', 9)], ATR).ok).toBe(
      false,
    );
  });

  it('triple top: the first two tops level within 0.2 ATR', () => {
    expect(checkChartPattern('triple-top', 1, [point('1', 10), point('2', 10.15)], ATR).ok).toBe(true);
    expect(checkChartPattern('triple-top', 1, [point('1', 10), point('2', 10.4)], ATR).ok).toBe(false);
  });

  it('triangle: a level flat side and a sloped side closing in', () => {
    const points = [point('A', 10), point('B', 9), point('C', 10.05), point('D', 9.5), point('E', 9.98)];
    expect(checkChartPattern('triangle', 1, points, ATR).ok).toBe(true);
    const widening = [point('A', 10), point('B', 9.5), point('C', 10.05), point('D', 9), point('E', 9.98)];
    expect(checkChartPattern('triangle', 1, widening, ATR).ok).toBe(false);
  });

  it('wedge: both sides sloping the same way', () => {
    const rising = [point('1', 10), point('2', 11), point('3', 10.5), point('4', 11.3), point('5', 10.8)];
    expect(checkChartPattern('wedge', 1, rising, ATR).ok).toBe(true);
    const mixed = [point('1', 10), point('2', 11), point('3', 9.5), point('4', 11.3), point('5', 9.2)];
    expect(checkChartPattern('wedge', 1, mixed, ATR).ok).toBe(false);
  });

  it('flag: a counter-trend drift no deeper than 60% of the pole', () => {
    const shallow = [point('Pole', 10), point('', 12), point('', 11.4), point('', 11.7), point('', 11.2)];
    expect(checkChartPattern('flag', 1, shallow, ATR).ok).toBe(true);
    const deep = [point('Pole', 10), point('', 12), point('', 10.5), point('', 11), point('', 10.4)];
    expect(checkChartPattern('flag', 1, deep, ATR).ok).toBe(false);
  });

  it('quasimodo and three drives: the run goes beyond the level, each drive beyond the last', () => {
    expect(checkChartPattern('quasimodo', 1, [point('QML', 10), point('HH', 10.4)], ATR).ok).toBe(true);
    expect(checkChartPattern('quasimodo', -1, [point('QML', 10), point('LL', 9.7)], ATR).ok).toBe(true);
    expect(checkChartPattern('three-drives', 1, [point('1', 10), point('2', 10.5), point('3', 10.8)], ATR).ok).toBe(
      true,
    );
    expect(checkChartPattern('three-drives', 1, [point('1', 10), point('2', 10.5), point('3', 10.3)], ATR).ok).toBe(
      false,
    );
  });

  it('names each pattern by its direction', () => {
    expect(patternName('head-and-shoulders', true)).toBe('Inverse head and shoulders');
    expect(patternName('wedge', false)).toBe('Rising wedge');
    expect(patternName('star', true)).toBe('Morning star');
  });
});

describe('zigzag', () => {
  it('confirms a turning point only once price has reversed by the threshold', () => {
    // Up to 12, down to 10.5, up to 13, down to 11.
    const path = [10, 11, 12, 11.5, 10.5, 11.5, 13, 12, 11];
    const series = bars(path.map((price) => [price, price + 0.05, price - 0.05, price]));
    const pivots = zigzag(series, 0, series.length, 1);
    expect(pivots.map((pivot) => [pivot.side, pivot.index])).toEqual([
      ['low', 0],
      ['high', 2],
      ['low', 4],
      ['high', 6],
    ]);
    for (const pivot of pivots) expect(pivot.confirmed).toBeGreaterThan(pivot.index);
    expect(zigzag(series, 0, 3, 5)).toEqual([]);
  });
});
