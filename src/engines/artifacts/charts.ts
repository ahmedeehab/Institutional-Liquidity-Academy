/**
 * Chart geometry shared by every format: the PDF renderer, the SVG of the HTML export and the in-app preview draw the
 * same shapes, so a figure looks the same everywhere. Coordinates are points from the top left of the chart box; text
 * `y` is the baseline. Colours are roles (see palette.ts).
 */

import { figureToneColors, toneColors, type ColorRole } from './palette';
import { fitText, measureText } from './pdf/fonts';
import type { BarItem, ChartFigure, LinePoint } from './types';

export type Shape =
  | {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      fill: ColorRole | null;
      stroke: ColorRole | null;
      width?: number;
      dash?: number[];
    }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: ColorRole; width: number; dash?: number[] }
  | {
      kind: 'poly';
      points: [number, number][];
      stroke: ColorRole | null;
      fill: ColorRole | null;
      width: number;
      close: boolean;
    }
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      color: ColorRole;
      anchor: 'start' | 'middle' | 'end';
      bold: boolean;
    };

export interface ShapeSet {
  width: number;
  height: number;
  shapes: Shape[];
}

/** Round, readable tick values between two prices. */
export function niceTicks(min: number, max: number, count = 5): { ticks: number[]; step: number } {
  const span = max - min;
  if (!(span > 0)) return { ticks: [min], step: 1 };
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= raw) ?? 10) * magnitude;
  const ticks: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step)
    ticks.push(Math.round(value / step) * step);
  return { ticks, step };
}

function decimalsFor(step: number, precision: number): number {
  return Math.max(0, Math.min(precision, Math.ceil(-Math.log10(step) + 1e-9)));
}

interface PlacedLabel {
  x: number;
  y: number;
  w: number;
  h: number;
}

const overlaps = (a: PlacedLabel, b: PlacedLabel) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** A candlestick figure with its levels, zones, session bands, segments and markers, and a price axis on the right. */
export function figureShapes(figure: ChartFigure, width: number, height: number, fontSize = 7): ShapeSet {
  const shapes: Shape[] = [];
  const axisWidth = 46;
  const plot = { x0: 0, x1: width - axisWidth, y0: 4, y1: height - 4 };
  const count = Math.max(1, figure.bars.length);
  const slot = (plot.x1 - plot.x0) / count;
  const center = (index: number) => plot.x0 + (index + 0.5) * slot;
  const left = (index: number) => Math.max(plot.x0, plot.x0 + index * slot);
  const right = (index: number | null) => (index === null ? plot.x1 : Math.min(plot.x1, plot.x0 + (index + 1) * slot));

  let low = Infinity;
  let high = -Infinity;
  for (const [, barHigh, barLow] of figure.bars) {
    low = Math.min(low, barLow);
    high = Math.max(high, barHigh);
  }
  if (!Number.isFinite(low)) {
    low = 0;
    high = 1;
  }
  const range = high - low || Math.abs(high) * 0.01 || 1;
  const near = (price: number) => price >= low - range * 0.35 && price <= high + range * 0.35;
  for (const level of figure.levels)
    if (near(level.price)) {
      low = Math.min(low, level.price);
      high = Math.max(high, level.price);
    }
  for (const zone of figure.zones)
    if (near(zone.top) && near(zone.bottom)) {
      low = Math.min(low, zone.bottom);
      high = Math.max(high, zone.top);
    }
  const pad = (high - low || range) * 0.06;
  const min = low - pad;
  const max = high + pad;
  const y = (price: number) => plot.y0 + ((max - price) / (max - min)) * (plot.y1 - plot.y0);
  const clampY = (value: number) => Math.min(plot.y1, Math.max(plot.y0, value));

  // Session bands behind everything.
  for (const band of figure.bands) {
    const x0 = left(band.from);
    const x1 = right(band.to);
    if (x1 <= x0) continue;
    shapes.push({ kind: 'rect', x: x0, y: plot.y0, w: x1 - x0, h: plot.y1 - plot.y0, fill: 'band', stroke: null });
    if (band.label && x1 - x0 > 24)
      shapes.push({
        kind: 'text',
        x: x0 + 2,
        y: plot.y0 + fontSize,
        text: fitText(band.label, 'regular', fontSize - 0.5, x1 - x0 - 4),
        size: fontSize - 0.5,
        color: 'faint',
        anchor: 'start',
        bold: false,
      });
  }

  // Grid and price axis.
  const { ticks, step } = niceTicks(min, max, 5);
  const decimals = decimalsFor(step, figure.precision);
  for (const tick of ticks) {
    const tickY = y(tick);
    if (tickY < plot.y0 + 2 || tickY > plot.y1 - 2) continue;
    shapes.push({ kind: 'line', x1: plot.x0, y1: tickY, x2: plot.x1, y2: tickY, stroke: 'grid', width: 0.4 });
    shapes.push({
      kind: 'text',
      x: plot.x1 + 4,
      y: tickY + fontSize * 0.35,
      text: tick.toFixed(decimals),
      size: fontSize,
      color: 'muted',
      anchor: 'start',
      bold: false,
    });
  }

  // Zones.
  const zoneLabels: Shape[] = [];
  for (const zone of figure.zones) {
    if (!near(zone.top) || !near(zone.bottom)) continue;
    const x0 = left(zone.from);
    const x1 = right(zone.to);
    if (x1 <= x0) continue;
    const top = clampY(y(Math.max(zone.top, zone.bottom)));
    const bottom = clampY(y(Math.min(zone.top, zone.bottom)));
    const colors = figureToneColors(zone.tone);
    shapes.push({
      kind: 'rect',
      x: x0,
      y: top,
      w: x1 - x0,
      h: Math.max(0.8, bottom - top),
      fill: colors.soft,
      stroke: colors.strong,
      width: 0.4,
    });
    if (zone.label)
      zoneLabels.push({
        kind: 'text',
        x: x0 + 2,
        y: bottom - top > fontSize + 2 ? top + fontSize : top - 2,
        text: fitText(zone.label, 'regular', fontSize - 0.5, Math.max(30, x1 - x0 - 4)),
        size: fontSize - 0.5,
        color: colors.strong,
        anchor: 'start',
        bold: false,
      });
  }

  // Candles.
  const body = Math.max(0.6, Math.min(slot * 0.62, 7));
  figure.bars.forEach(([open, barHigh, barLow, close], index) => {
    const bull = close >= open;
    const color: ColorRole = bull ? 'bull' : 'bear';
    const x = center(index);
    shapes.push({ kind: 'line', x1: x, y1: y(barHigh), x2: x, y2: y(barLow), stroke: color, width: 0.6 });
    const top = y(Math.max(open, close));
    const bottom = y(Math.min(open, close));
    shapes.push({
      kind: 'rect',
      x: x - body / 2,
      y: top,
      w: body,
      h: Math.max(0.6, bottom - top),
      fill: color,
      stroke: null,
    });
  });

  // Levels, with their labels stacked at the right so none overlap.
  const levelLabels: { y: number; x: number; text: string; color: ColorRole }[] = [];
  for (const level of figure.levels) {
    if (!near(level.price)) continue;
    const x0 = left(level.from);
    const x1 = right(level.to);
    if (x1 <= x0) continue;
    const levelY = y(level.price);
    const colors = figureToneColors(level.tone);
    shapes.push({
      kind: 'line',
      x1: x0,
      y1: levelY,
      x2: x1,
      y2: levelY,
      stroke: colors.strong,
      width: 0.8,
      ...(level.dashed ? { dash: [3, 2] } : {}),
    });
    if (level.label) levelLabels.push({ y: levelY - 2, x: x1 - 2, text: level.label, color: colors.strong });
  }
  levelLabels.sort((a, b) => a.y - b.y);
  const gap = fontSize + 1.5;
  for (let index = 1; index < levelLabels.length; index += 1) {
    const previous = levelLabels[index - 1]!;
    const current = levelLabels[index]!;
    if (current.y - previous.y < gap && Math.abs(current.x - previous.x) < 120) current.y = previous.y + gap;
  }

  // Segments.
  for (const segment of figure.segments) {
    const colors = figureToneColors(segment.tone);
    shapes.push({
      kind: 'line',
      x1: center(segment.a.at),
      y1: clampY(y(segment.a.price)),
      x2: center(segment.b.at),
      y2: clampY(y(segment.b.price)),
      stroke: colors.strong,
      width: 0.9,
    });
  }

  // Markers.
  const placed: PlacedLabel[] = [];
  const markerLabels: Shape[] = [];
  for (const marker of figure.markers) {
    const x = center(marker.at);
    const colors = figureToneColors(marker.tone);
    const size = 3.4;
    const anchorY = clampY(y(marker.price));
    if (marker.position === 'above') {
      const tip = anchorY - 2;
      shapes.push({
        kind: 'poly',
        points: [
          [x, tip],
          [x - size, tip - size * 1.5],
          [x + size, tip - size * 1.5],
        ],
        fill: colors.strong,
        stroke: null,
        width: 0,
        close: true,
      });
      if (marker.label) {
        const labelWidth = measureText(marker.label, 'regular', fontSize - 0.5);
        const box = { x: x - labelWidth / 2, y: tip - size * 1.5 - fontSize - 1, w: labelWidth, h: fontSize };
        if (box.y > plot.y0 && !placed.some((other) => overlaps(other, box))) {
          placed.push(box);
          markerLabels.push({
            kind: 'text',
            x,
            y: box.y + fontSize - 1,
            text: marker.label,
            size: fontSize - 0.5,
            color: colors.strong,
            anchor: 'middle',
            bold: false,
          });
        }
      }
    } else {
      const tip = anchorY + 2;
      shapes.push({
        kind: 'poly',
        points: [
          [x, tip],
          [x - size, tip + size * 1.5],
          [x + size, tip + size * 1.5],
        ],
        fill: colors.strong,
        stroke: null,
        width: 0,
        close: true,
      });
      if (marker.label) {
        const labelWidth = measureText(marker.label, 'regular', fontSize - 0.5);
        const box = { x: x - labelWidth / 2, y: tip + size * 1.5 + 1, w: labelWidth, h: fontSize };
        if (box.y + box.h < plot.y1 && !placed.some((other) => overlaps(other, box))) {
          placed.push(box);
          markerLabels.push({
            kind: 'text',
            x,
            y: box.y + fontSize - 1,
            text: marker.label,
            size: fontSize - 0.5,
            color: colors.strong,
            anchor: 'middle',
            bold: false,
          });
        }
      }
    }
  }

  shapes.push(...zoneLabels);
  for (const label of levelLabels) {
    const textWidth = Math.min(measureText(label.text, 'regular', fontSize - 0.5), plot.x1 - plot.x0 - 4);
    const labelY = Math.min(plot.y1 - 1, Math.max(plot.y0 + fontSize, label.y));
    shapes.push({
      kind: 'rect',
      x: label.x - textWidth - 1,
      y: labelY - fontSize + 1,
      w: textWidth + 2,
      h: fontSize,
      fill: 'paper',
      stroke: null,
    });
    shapes.push({
      kind: 'text',
      x: label.x,
      y: labelY - 0.5,
      text: fitText(label.text, 'regular', fontSize - 0.5, plot.x1 - plot.x0 - 4),
      size: fontSize - 0.5,
      color: label.color,
      anchor: 'end',
      bold: false,
    });
  }
  shapes.push(...markerLabels);
  shapes.push({
    kind: 'rect',
    x: plot.x0,
    y: plot.y0,
    w: plot.x1 - plot.x0,
    h: plot.y1 - plot.y0,
    fill: null,
    stroke: 'rule',
    width: 0.5,
  });
  return { width, height, shapes };
}

export interface BarScale {
  low: number;
  high: number;
  labelWidth: number;
  valueWidth: number;
  rowHeight: number;
}

/** The scale of a bar chart, so a chart split across pages keeps one scale. */
export function barScale(items: readonly BarItem[], width: number, fontSize = 8): BarScale {
  return {
    low: Math.min(0, ...items.map((item) => item.value)),
    high: Math.max(0, ...items.map((item) => item.value)),
    labelWidth: Math.min(
      width * 0.42,
      Math.max(40, ...items.map((item) => measureText(item.label, 'regular', fontSize) + 8)),
    ),
    valueWidth: Math.min(
      width * 0.25,
      Math.max(28, ...items.map((item) => measureText(item.display, 'bold', fontSize) + 8)),
    ),
    rowHeight: Math.round(fontSize * 2.1 * 10) / 10,
  };
}

/** Horizontal bars with the labels on the left and the values in a right-aligned column; values may be negative. */
export function barShapes(
  items: readonly BarItem[],
  width: number,
  fontSize = 8,
  scale = barScale(items, width, fontSize),
): ShapeSet {
  const shapes: Shape[] = [];
  const { rowHeight, labelWidth, valueWidth, low, high } = scale;
  const barX0 = labelWidth;
  const barWidth = Math.max(20, width - labelWidth - valueWidth);
  const span = high - low || 1;
  const x = (value: number) => barX0 + ((value - low) / span) * barWidth;
  const zero = x(0);
  items.forEach((item, index) => {
    const top = index * rowHeight;
    const middle = top + rowHeight / 2;
    shapes.push({
      kind: 'text',
      x: 0,
      y: middle + fontSize * 0.35,
      text: fitText(item.label, 'regular', fontSize, labelWidth - 6),
      size: fontSize,
      color: 'text',
      anchor: 'start',
      bold: false,
    });
    const end = x(item.value);
    const color: ColorRole = item.tone ? toneColors(item.tone).strong : item.value < 0 ? 'bear' : 'accent';
    shapes.push({
      kind: 'rect',
      x: Math.min(zero, end),
      y: middle - rowHeight * 0.28,
      w: Math.max(item.value === 0 ? 0 : 0.8, Math.abs(end - zero)),
      h: rowHeight * 0.56,
      fill: color,
      stroke: null,
    });
    shapes.push({
      kind: 'text',
      x: width,
      y: middle + fontSize * 0.35,
      text: item.display,
      size: fontSize,
      color: 'text',
      anchor: 'end',
      bold: true,
    });
  });
  if (low < 0)
    shapes.push({
      kind: 'line',
      x1: zero,
      y1: 0,
      x2: zero,
      y2: items.length * rowHeight,
      stroke: 'muted',
      width: 0.5,
    });
  return { width, height: items.length * rowHeight, shapes };
}

/** A line over ordered points (an equity curve): grid at the extremes and zero, first and last labels below. */
export function lineShapes(
  points: readonly LinePoint[],
  width: number,
  height: number,
  unit: string,
  fontSize = 7.5,
): ShapeSet {
  const shapes: Shape[] = [];
  const axisWidth = 42;
  const plot = { x0: axisWidth, x1: width - 4, y0: 6, y1: height - fontSize - 8 };
  const values = points.map((point) => point.value);
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const { ticks, step } = niceTicks(min, max, 4);
  min = Math.min(min, ticks[0] ?? min);
  max = Math.max(max, ticks[ticks.length - 1] ?? max);
  const y = (value: number) => plot.y0 + ((max - value) / (max - min)) * (plot.y1 - plot.y0);
  const x = (index: number) =>
    points.length <= 1 ? (plot.x0 + plot.x1) / 2 : plot.x0 + (index / (points.length - 1)) * (plot.x1 - plot.x0);
  const decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  for (const tick of ticks) {
    const tickY = y(tick);
    shapes.push({
      kind: 'line',
      x1: plot.x0,
      y1: tickY,
      x2: plot.x1,
      y2: tickY,
      stroke: tick === 0 ? 'muted' : 'grid',
      width: tick === 0 ? 0.6 : 0.4,
    });
    shapes.push({
      kind: 'text',
      x: plot.x0 - 4,
      y: tickY + fontSize * 0.35,
      text: `${tick.toFixed(decimals)}${unit}`,
      size: fontSize,
      color: 'muted',
      anchor: 'end',
      bold: false,
    });
  }
  if (points.length > 0) {
    shapes.push({
      kind: 'poly',
      points: points.map((point, index) => [x(index), y(point.value)]),
      stroke: 'accent',
      fill: null,
      width: 1.3,
      close: false,
    });
    const last = points[points.length - 1]!;
    shapes.push({
      kind: 'rect',
      x: x(points.length - 1) - 1.6,
      y: y(last.value) - 1.6,
      w: 3.2,
      h: 3.2,
      fill: 'accent',
      stroke: null,
    });
    const first = points[0]!;
    shapes.push({
      kind: 'text',
      x: plot.x0,
      y: height - 2,
      text: first.label,
      size: fontSize,
      color: 'muted',
      anchor: 'start',
      bold: false,
    });
    if (points.length > 1)
      shapes.push({
        kind: 'text',
        x: plot.x1,
        y: height - 2,
        text: last.label,
        size: fontSize,
        color: 'muted',
        anchor: 'end',
        bold: false,
      });
  }
  return { width, height, shapes };
}
