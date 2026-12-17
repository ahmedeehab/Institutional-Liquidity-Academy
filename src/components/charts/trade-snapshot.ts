/**
 * Chart snapshots for the journal (Blueprint §15.1 capture): the candles around a trade with its entry, stop, targets
 * and exit, drawn with Canvas 2D straight from the bars into a PNG and a thumbnail. Drawing from the bars (rather than
 * screenshotting the live chart) gives the same picture on every device and needs no chart on screen: "Add all to the
 * journal" snapshots every trade of a session.
 */

import type { BarColumns, Direction } from '@/engines/core';
import { readChartColors, type ChartColors } from '@/chart-engine/core/colors';
import { encodeCanvas, encodeScaled, makeCanvas, THUMBNAIL_SIDE } from '@/lib/images';

export const SNAPSHOT_WIDTH = 1200;
export const SNAPSHOT_HEIGHT = 675;

export interface SnapshotLevel {
  price: number;
  label: string;
  tone: 'entry' | 'stop' | 'target' | 'exit';
}

export interface SnapshotMarker {
  time: number;
  price: number;
  kind: 'entry' | 'exit';
}

export interface SnapshotInput {
  bars: BarColumns;
  /** First and last bar index to draw (inclusive). */
  from: number;
  to: number;
  title: string;
  subtitle: string;
  direction: Direction;
  precision: number;
  levels: SnapshotLevel[];
  markers: SnapshotMarker[];
  /** Shaded span of the trade, from entry to exit time. */
  span: { from: number; to: number } | null;
  formatTime: (time: number) => string;
}

export interface Snapshot {
  blob: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
}

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function toneColor(colors: ChartColors, tone: SnapshotLevel['tone']): string {
  switch (tone) {
    case 'stop':
      return colors.down;
    case 'target':
      return colors.up;
    case 'exit':
      return colors.warning;
    default:
      return colors.primary;
  }
}

/** Draws the snapshot; resolves to the PNG and its thumbnail. */
export async function renderTradeSnapshot(
  input: SnapshotInput,
  colors: ChartColors = readChartColors(),
): Promise<Snapshot> {
  const width = SNAPSHOT_WIDTH;
  const height = SNAPSHOT_HEIGHT;
  const canvas = makeCanvas(width, height);
  const context: Context | null = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw pictures.');
  const { bars } = input;
  const from = Math.max(0, input.from);
  const to = Math.min(bars.length - 1, input.to);
  const count = Math.max(1, to - from + 1);

  const left = 16;
  const right = width - 96;
  const top = 72;
  const bottom = height - 40;
  let low = Infinity;
  let high = -Infinity;
  for (let index = from; index <= to; index++) {
    low = Math.min(low, bars.l[index]!);
    high = Math.max(high, bars.h[index]!);
  }
  for (const level of input.levels) {
    low = Math.min(low, level.price);
    high = Math.max(high, level.price);
  }
  if (!Number.isFinite(low) || !Number.isFinite(high)) throw new Error('There are no bars to draw.');
  const pad = (high - low || Math.abs(high) * 0.001 || 1) * 0.08;
  low -= pad;
  high += pad;
  const slot = (right - left) / count;
  const x = (index: number) => left + (index - from + 0.5) * slot;
  const y = (price: number) => top + ((high - price) / (high - low)) * (bottom - top);
  const xAtTime = (time: number) => {
    let index = from;
    while (index < to && bars.t[index + 1]! <= time) index++;
    return x(index);
  };

  context.fillStyle = colors.background;
  context.fillRect(0, 0, width, height);
  context.font = '600 26px system-ui, sans-serif';
  context.fillStyle = colors.text;
  context.textBaseline = 'alphabetic';
  context.fillText(input.title, left, 36);
  context.font = '18px system-ui, sans-serif';
  context.fillStyle = colors.mutedText;
  context.fillText(input.subtitle, left, 60);

  // Grid and price scale.
  context.strokeStyle = colors.grid;
  context.lineWidth = 1;
  context.font = '15px ui-monospace, monospace';
  context.textBaseline = 'middle';
  for (let step = 0; step <= 4; step++) {
    const price = low + ((high - low) * step) / 4;
    const at = Math.round(y(price)) + 0.5;
    context.beginPath();
    context.moveTo(left, at);
    context.lineTo(right, at);
    context.stroke();
    context.fillStyle = colors.mutedText;
    context.fillText(price.toFixed(input.precision), right + 8, at);
  }

  if (input.span) {
    context.fillStyle = colors.grid;
    const start = xAtTime(input.span.from) - slot / 2;
    context.fillRect(start, top, Math.max(slot, xAtTime(input.span.to) + slot / 2 - start), bottom - top);
  }

  // Candles.
  const body = Math.max(1, Math.min(14, slot * 0.7));
  for (let index = from; index <= to; index++) {
    const open = bars.o[index]!;
    const close = bars.c[index]!;
    const color = close >= open ? colors.up : colors.down;
    const center = Math.round(x(index)) + 0.5;
    context.strokeStyle = color;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(center, y(bars.h[index]!));
    context.lineTo(center, y(bars.l[index]!));
    context.stroke();
    const yOpen = y(open);
    const yClose = y(close);
    context.fillRect(center - body / 2, Math.min(yOpen, yClose), body, Math.max(1, Math.abs(yClose - yOpen)));
  }

  // Levels, labelled on the right.
  context.font = '600 15px system-ui, sans-serif';
  for (const level of input.levels) {
    const color = toneColor(colors, level.tone);
    const at = Math.round(y(level.price)) + 0.5;
    context.strokeStyle = color;
    context.setLineDash(level.tone === 'exit' ? [2, 4] : [8, 6]);
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(left, at);
    context.lineTo(right, at);
    context.stroke();
    context.setLineDash([]);
    context.lineWidth = 1;
    const text = `${level.label} ${level.price.toFixed(input.precision)}`;
    const textWidth = context.measureText(text).width;
    context.fillStyle = color;
    context.fillRect(right - textWidth - 12, at - 11, textWidth + 10, 22);
    context.fillStyle = colors.background;
    context.fillText(text, right - textWidth - 7, at);
  }

  // Entry and exit markers: triangles pointing the way the fill went.
  for (const marker of input.markers) {
    const buy = (marker.kind === 'entry') === (input.direction === 'long');
    const cx = xAtTime(marker.time);
    const cy = y(marker.price);
    context.fillStyle = marker.kind === 'entry' ? colors.primary : colors.warning;
    context.beginPath();
    if (buy) {
      context.moveTo(cx, cy + 4);
      context.lineTo(cx - 9, cy + 20);
      context.lineTo(cx + 9, cy + 20);
    } else {
      context.moveTo(cx, cy - 4);
      context.lineTo(cx - 9, cy - 20);
      context.lineTo(cx + 9, cy - 20);
    }
    context.closePath();
    context.fill();
  }

  // Time labels: first, middle and last bar.
  context.font = '15px system-ui, sans-serif';
  context.fillStyle = colors.mutedText;
  context.textBaseline = 'alphabetic';
  for (const index of [from, Math.round((from + to) / 2), to]) {
    const text = input.formatTime(bars.t[index]!);
    const textWidth = context.measureText(text).width;
    context.fillText(text, Math.min(right - textWidth, Math.max(left, x(index) - textWidth / 2)), height - 14);
  }

  const blob = await encodeCanvas(canvas, 'image/png');
  const thumbnail = await encodeScaled(canvas, width, height, THUMBNAIL_SIDE, 'image/jpeg', 0.82);
  return { blob, thumbnail: thumbnail.blob, width, height };
}
