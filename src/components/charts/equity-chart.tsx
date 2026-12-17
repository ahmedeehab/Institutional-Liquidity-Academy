'use client';

/**
 * An equity curve: the cumulative result after each trade, from zero, with the zero line, in R or in money (Blueprint
 * §15.3; the simulator's debrief and the journal's analytics share it). Plain SVG; long curves are thinned to the
 * highest and lowest point of each pixel column, so 5,000 trades draw as fast as 500. Tables beside it carry the same
 * numbers for screen readers.
 */

import { useState } from 'react';
import type { CurrencyCode } from '@/engines/core';
import type { EquityPoint } from '@/engines/statistics/types';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { formatCurrency, formatR } from '@/lib/format';

const WIDTH = 600;
const PAD = 8;
/** Points beyond this are thinned per column; markers are drawn only for short curves. */
const MAX_COLUMNS = 600;
const MAX_MARKERS = 120;

export type EquityUnit = 'r' | 'money';

/** Index ranges thinned to the lowest and highest value of each column, in order, keeping first and last. */
function thin(values: readonly number[]): { index: number; value: number }[] {
  if (values.length <= MAX_COLUMNS * 2) return values.map((value, index) => ({ index, value }));
  const kept: { index: number; value: number }[] = [];
  const size = values.length / MAX_COLUMNS;
  for (let column = 0; column < MAX_COLUMNS; column++) {
    const from = Math.floor(column * size);
    const to = Math.min(values.length, Math.floor((column + 1) * size));
    let low = from;
    let high = from;
    for (let index = from; index < to; index++) {
      if (values[index]! < values[low]!) low = index;
      if (values[index]! > values[high]!) high = index;
    }
    for (const index of low < high ? [low, high] : low > high ? [high, low] : [low])
      kept.push({ index, value: values[index]! });
  }
  const last = values.length - 1;
  if (kept[kept.length - 1]!.index !== last) kept.push({ index: last, value: values[last]! });
  return kept;
}

export interface EquityChartProps {
  points: readonly EquityPoint[];
  /** Offers the money view when given (and the trades have money figures). */
  currency?: CurrencyCode;
  /** Height in pixels. */
  height?: number;
  className?: string;
}

export function EquityChart({ points, currency, height = 160, className }: EquityChartProps) {
  const [unit, setUnit] = useState<EquityUnit>('r');
  const money = unit === 'money' && currency !== undefined;
  const values = [0, ...points.map((point) => (money ? point.cumulativePnl : point.cumulativeR))];
  let max = money ? 1 : 0.5;
  let min = money ? -1 : -0.5;
  for (const value of values) {
    if (value > max) max = value;
    if (value < min) min = value;
  }
  const format = (value: number) => (money ? formatCurrency(value, currency, { showSign: true }) : formatR(value));
  const x = (index: number) => PAD + (index * (WIDTH - 2 * PAD)) / Math.max(1, values.length - 1);
  const y = (value: number) => PAD + ((max - value) * (height - 2 * PAD)) / (max - min);
  const drawn = thin(values);
  const line = drawn.map((point) => `${x(point.index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const area = `${x(0)},${y(0)} ${line} ${x(values.length - 1)},${y(0)}`;
  const last = values[values.length - 1] ?? 0;
  const deepest = points.reduce((worst, point) => Math.max(worst, point.drawdownR), 0);
  const high = Math.max(0, ...drawn.map((point) => point.value));
  const low = Math.min(0, ...drawn.map((point) => point.value));
  return (
    <figure className={className ? `flex flex-col gap-1 ${className}` : 'flex flex-col gap-1'}>
      {currency !== undefined && (
        <ToggleGroup
          type="single"
          value={unit}
          onValueChange={(value) => value && setUnit(value as EquityUnit)}
          aria-label="Show the curve in"
          className="gap-0 self-end"
        >
          <ToggleGroupItem value="r" className="h-7 px-2 text-xs">
            R
          </ToggleGroupItem>
          <ToggleGroupItem value="money" className="h-7 px-2 text-xs">
            {currency}
          </ToggleGroupItem>
        </ToggleGroup>
      )}
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`Equity curve over ${points.length} trades: ${format(last)} at the end, deepest drawdown ${deepest.toFixed(2)} R.`}
        className="w-full rounded-lg border bg-card"
        style={{ height }}
        preserveAspectRatio="none"
      >
        <line
          x1={PAD}
          x2={WIDTH - PAD}
          y1={y(0)}
          y2={y(0)}
          stroke="currentColor"
          strokeOpacity={0.25}
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        <polygon points={area} className={last >= 0 ? 'fill-bull/15' : 'fill-bear/15'} />
        <polyline
          points={line}
          fill="none"
          className={last >= 0 ? 'stroke-bull' : 'stroke-bear'}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        {values.length <= MAX_MARKERS &&
          values.map((value, index) => (
            <circle
              key={`point-${index + 1}`}
              cx={x(index)}
              cy={y(value)}
              r={2.5}
              className={value >= 0 ? 'fill-bull' : 'fill-bear'}
            />
          ))}
      </svg>
      <figcaption className="flex justify-between gap-2 text-xs tabular-nums text-muted-foreground">
        <span>Start: {money ? format(0) : '0 R'}</span>
        <span>
          High {format(high)} · low {format(low)} · end {format(last)}
        </span>
      </figcaption>
    </figure>
  );
}
