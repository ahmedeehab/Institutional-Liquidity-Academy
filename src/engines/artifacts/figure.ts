/**
 * A printable chart figure from a generated scenario: the bars of one timeframe around the scenario's focus, merged
 * when there are too many to read on paper, with the annotations the narrative refers to, the trade plan levels and
 * the session bands. Used by the content compiler for every concept's clean example.
 */

import type { Annotation, BarColumns, TimeframeId } from '../core';
import type { ScenarioBundle } from '../scenario/bundle';
import type { ChartFigure, FigureTone } from './types';

const MAX_BARS = 110;

function tone(annotation: Annotation): FigureTone {
  if (annotation.id === 'plan-entry') return 'accent';
  if (annotation.id === 'plan-stop') return 'bear';
  if (annotation.id === 'plan-target') return 'bull';
  switch (annotation.kind) {
    case 'pd-array':
    case 'pattern':
      return annotation.direction === 'bullish' ? 'bull' : 'bear';
    case 'model':
      return annotation.direction === 'up' ? 'bull' : 'bear';
    case 'structure':
      return 'direction' in annotation ? (annotation.direction === 'up' ? 'bull' : 'bear') : 'neutral';
    case 'event':
      return 'direction' in annotation ? (annotation.direction === 'up' ? 'bull' : 'bear') : 'accent';
    case 'path':
    case 'note':
      return 'muted';
    case 'pool':
    case 'session':
      return 'neutral';
  }
}

/** Index of the last bar starting at or before the time (clamped to the window). */
function indexAt(times: readonly number[], time: number): number {
  let low = 0;
  let high = times.length - 1;
  if (high < 0 || time <= times[0]!) return 0;
  if (time >= times[high]!) return high;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (times[middle]! <= time) low = middle;
    else high = middle - 1;
  }
  return low;
}

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/** The figure of a scenario on one timeframe; null when the timeframe has no bars. */
export function chartFigure(scenario: ScenarioBundle, timeframe: TimeframeId): ChartFigure | null {
  const columns: BarColumns | undefined = scenario.bars[timeframe];
  if (!columns || columns.length === 0) return null;
  const { from, to } = scenario.meta.focusRange;
  let first = 0;
  let last = columns.length - 1;
  for (let index = 0; index < columns.length; index += 1) {
    if (columns.t[index]! < from) first = index + 1;
    if (columns.t[index]! <= to) last = index;
  }
  if (first > last) {
    first = Math.max(0, columns.length - MAX_BARS);
    last = columns.length - 1;
  }
  // Some context before the focus.
  const context = Math.max(8, Math.round((last - first + 1) * 0.2));
  first = Math.max(0, first - context);
  const count = last - first + 1;
  const factor = Math.max(1, Math.ceil(count / MAX_BARS));
  const digits = scenario.instrument.pricePrecision + 1;

  const bars: ChartFigure['bars'] = [];
  const times: number[] = [];
  for (let start = first; start <= last; start += factor) {
    const end = Math.min(last, start + factor - 1);
    let high = -Infinity;
    let low = Infinity;
    for (let index = start; index <= end; index += 1) {
      high = Math.max(high, columns.h[index]!);
      low = Math.min(low, columns.l[index]!);
    }
    bars.push([
      round(columns.o[start]!, digits),
      round(high, digits),
      round(low, digits),
      round(columns.c[end]!, digits),
    ]);
    times.push(columns.t[start]!);
  }
  const windowStart = times[0]!;
  const windowEnd = columns.t[last]!;
  const at = (time: number) => indexAt(times, time);
  const inWindow = (start: number, end: number | null) => start <= windowEnd && (end === null || end >= windowStart);

  const wanted = new Set<string>(['plan-entry', 'plan-stop', 'plan-target']);
  for (const step of scenario.groundTruth.narrative) for (const id of step.annotationIds) wanted.add(id);
  const annotations = scenario.groundTruth.annotations.filter(
    (annotation) => wanted.has(annotation.id) || (annotation.kind === 'session' && annotation.geometry.type === 'band'),
  );

  const figure: ChartFigure = {
    instrument: scenario.instrument.symbol,
    timeframe,
    precision: scenario.instrument.pricePrecision,
    bars,
    levels: [],
    zones: [],
    markers: [],
    segments: [],
    bands: [],
  };
  const label = (annotation: Annotation) => annotation.labels.short;
  for (const annotation of annotations) {
    const geometry = annotation.geometry;
    const color = tone(annotation);
    switch (geometry.type) {
      case 'level':
        if (inWindow(geometry.from, geometry.to) && figure.levels.length < 9)
          figure.levels.push({
            price: round(geometry.price, digits),
            from: at(geometry.from),
            to: geometry.to === null ? null : at(geometry.to),
            label: label(annotation),
            tone: color,
            dashed: annotation.kind === 'pool' || annotation.id === 'plan-stop' || annotation.id === 'plan-target',
          });
        break;
      case 'zone':
        if (inWindow(geometry.from, geometry.to) && figure.zones.length < 6)
          figure.zones.push({
            top: round(geometry.top, digits),
            bottom: round(geometry.bottom, digits),
            from: at(geometry.from),
            to: geometry.to === null ? null : at(geometry.to),
            label: label(annotation),
            tone: color,
          });
        break;
      case 'marker':
        if (inWindow(geometry.point.time, geometry.point.time) && figure.markers.length < 8)
          figure.markers.push({
            at: at(geometry.point.time),
            price: round(geometry.point.price, digits),
            position: geometry.position === 'above' || geometry.shape === 'arrow-down' ? 'above' : 'below',
            label: label(annotation),
            tone: color === 'neutral' ? 'accent' : color,
          });
        break;
      case 'line':
        if (
          inWindow(Math.min(geometry.a.time, geometry.b.time), Math.max(geometry.a.time, geometry.b.time)) &&
          figure.segments.length < 10
        )
          figure.segments.push({
            a: { at: at(geometry.a.time), price: round(geometry.a.price, digits) },
            b: { at: at(geometry.b.time), price: round(geometry.b.price, digits) },
            label: label(annotation),
            tone: color,
          });
        break;
      case 'path':
        for (let index = 1; index < geometry.points.length && figure.segments.length < 10; index += 1) {
          const a = geometry.points[index - 1]!;
          const b = geometry.points[index]!;
          if (inWindow(a.time, b.time))
            figure.segments.push({
              a: { at: at(a.time), price: round(a.price, digits) },
              b: { at: at(b.time), price: round(b.price, digits) },
              label: '',
              tone: 'muted',
            });
        }
        break;
      case 'band':
        if (inWindow(geometry.from, geometry.to) && figure.bands.length < 3) {
          const start = at(geometry.from);
          const end = at(geometry.to);
          if (end > start) figure.bands.push({ from: start, to: end, label: label(annotation) });
        }
        break;
    }
  }
  return figure;
}
