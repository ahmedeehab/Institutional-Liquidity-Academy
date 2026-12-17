/**
 * Draws scenario annotations on a Lightweight Charts 5 series as one primitive: session bands, zones,
 * pool levels, structure breaks, event markers, trade-plan levels and the delivery path (Blueprint §13).
 *
 * Time is mapped through the displayed bars' open times to fractional logical indices, so annotations
 * line up on any timeframe. With a cursor set, only what was knowable at the cursor is drawn (decision
 * D8): an annotation appears once confirmed, and pools change state only after they are taken.
 */

import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts';
import type { Annotation, OverlayLayerId, PoolAnnotation, TimeframeId } from '@/engines/core';
import { TIMEFRAME_IDS } from '@/engines/core';
import { withAlpha, type ChartColors } from '../core/colors';

type Ctx = CanvasRenderingContext2D;

export interface AnnotationLayerState {
  annotations: Annotation[];
  /** Open times (UTC ms) of the displayed bars, ascending. */
  times: number[];
  barMs: number;
  timeframe: TimeframeId;
  /** Reveal limit (UTC ms); null shows everything. */
  cursor: number | null;
  layers: ReadonlySet<OverlayLayerId>;
  highlight: ReadonlySet<string>;
  colors: ChartColors;
  /** Quiz mode: events are marked but not named, and pools do not show how they were taken. */
  masked?: boolean;
}

const KIND_LAYER: Record<Annotation['kind'], OverlayLayerId> = {
  pool: 'liquidity',
  'pd-array': 'pd-arrays',
  structure: 'structure',
  event: 'events',
  session: 'sessions',
  model: 'models',
  pattern: 'patterns',
  path: 'delivery-path',
  note: 'notes',
};

const TF_INDEX = new Map(TIMEFRAME_IDS.map((tf, index) => [tf, index]));

/** Higher-timeframe annotations show on lower charts; lower ones only one step down. */
function timeframeVisible(annotation: Annotation, chartTimeframe: TimeframeId): boolean {
  if (
    annotation.kind === 'session' ||
    annotation.kind === 'event' ||
    annotation.kind === 'model' ||
    annotation.kind === 'path' ||
    annotation.kind === 'note'
  )
    return true;
  const own = TF_INDEX.get(annotation.timeframe) ?? 0;
  const chart = TF_INDEX.get(chartTimeframe) ?? 0;
  // TIMEFRAME_IDS runs from MN1 (0) down to M1 (7): a larger index is a lower timeframe.
  return own <= chart + 1;
}

function knowable(annotation: Annotation, cursor: number | null): boolean {
  if (cursor === null) return true;
  return (annotation.lifecycle.confirmedAt ?? annotation.lifecycle.formedAt) <= cursor;
}

/**
 * X coordinate of a fractional bar index. Lightweight Charts converts whole indexes only (a fractional
 * one comes back as 0), so a time inside a bar is placed between the bars on either side.
 */
export function coordinateAt(logical: number, convert: (whole: number) => number | null): number | null {
  const base = Math.floor(logical);
  const left = convert(base);
  if (left === null) return null;
  const fraction = logical - base;
  if (fraction === 0) return Number(left);
  const right = convert(base + 1);
  return right === null ? Number(left) : Number(left) + (Number(right) - Number(left)) * fraction;
}

/** What happened to a pool, for its label once the take is visible ("Swing H · swept"). */
function stateSuffix(annotation: PoolAnnotation, taken: boolean): string {
  if (!taken) return '';
  switch (annotation.state) {
    case 'broken':
      return ' · broken';
    case 'grabbed':
      return ' · grabbed';
    case 'reclaimed':
      return ' · reclaimed';
    default:
      return ' · swept';
  }
}

class Renderer implements IPrimitivePaneRenderer {
  constructor(
    private readonly layer: AnnotationLayer,
    private readonly background: boolean,
  ) {}

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    if (this.background) return;
    target.useMediaCoordinateSpace(({ context, mediaSize }) =>
      this.layer.drawForeground(context, mediaSize.width, mediaSize.height),
    );
  }

  drawBackground(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    if (!this.background) return;
    target.useMediaCoordinateSpace(({ context, mediaSize }) =>
      this.layer.drawBackground(context, mediaSize.width, mediaSize.height),
    );
  }
}

class View implements IPrimitivePaneView {
  private readonly rendererInstance: Renderer;
  constructor(
    layer: AnnotationLayer,
    private readonly order: 'bottom' | 'normal',
  ) {
    this.rendererInstance = new Renderer(layer, order === 'bottom');
  }
  zOrder() {
    return this.order;
  }
  renderer() {
    return this.rendererInstance;
  }
}

export class AnnotationLayer implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<SeriesType> | null = null;
  private requestUpdate: (() => void) | null = null;
  private readonly views = [new View(this, 'bottom'), new View(this, 'normal')];
  private state: AnnotationLayerState | null = null;

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
  }

  paneViews() {
    return this.views;
  }

  setState(state: AnnotationLayerState): void {
    this.state = state;
    this.requestUpdate?.();
  }

  /** New theme colours without touching the rest of the state. */
  setColors(colors: ChartColors): void {
    if (this.state) this.state = { ...this.state, colors };
    this.requestUpdate?.();
  }

  // ---- Coordinates ---------------------------------------------------------------------------------

  private logical(time: number): number {
    const state = this.state;
    if (!state || state.times.length === 0) return 0;
    const { times, barMs } = state;
    const last = times.length - 1;
    const first = times[0]!;
    if (time <= first) return (time - first) / barMs;
    const end = times[last]!;
    if (time >= end) return last + (time - end) / barMs;
    let lo = 0;
    let hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid]! <= time) lo = mid;
      else hi = mid;
    }
    const start = times[lo]!;
    const next = times[lo + 1]!;
    return lo + Math.min(1, (time - start) / Math.max(1, Math.min(next - start, barMs)));
  }

  private x(time: number): number | null {
    if (!this.chart) return null;
    const timeScale = this.chart.timeScale();
    return coordinateAt(this.logical(time), (logical) => timeScale.logicalToCoordinate(logical as Logical));
  }

  private y(price: number): number | null {
    const coordinate = this.series?.priceToCoordinate(price);
    return coordinate === null || coordinate === undefined ? null : Number(coordinate);
  }

  /** Right end for open-ended geometry: the cursor, the last bar, or the pane edge. */
  private endX(to: number | null, width: number): number {
    const state = this.state;
    if (!state) return width;
    const lastTime = state.times[state.times.length - 1];
    const limit = state.cursor ?? (lastTime === undefined ? null : lastTime + state.barMs * 4);
    const time = to === null ? limit : limit === null ? to : Math.min(to, limit);
    if (time === null) return width;
    return this.x(time) ?? width;
  }

  private visible(): Annotation[] {
    const state = this.state;
    if (!state) return [];
    return state.annotations.filter(
      (annotation) =>
        state.layers.has(KIND_LAYER[annotation.kind]) &&
        timeframeVisible(annotation, state.timeframe) &&
        knowable(annotation, state.cursor),
    );
  }

  private emphasis(annotation: Annotation): number {
    const highlight = this.state?.highlight;
    if (!highlight || highlight.size === 0) return 1;
    return highlight.has(annotation.id) ? 1 : 0.45;
  }

  // ---- Drawing ------------------------------------------------------------------------------------------

  drawBackground(ctx: Ctx, width: number, height: number): void {
    const state = this.state;
    if (!state) return;
    for (const annotation of this.visible()) {
      if (annotation.kind !== 'session' || annotation.geometry.type !== 'band') continue;
      const left = this.x(annotation.geometry.from);
      const right = this.endX(annotation.geometry.to, width);
      if (left === null || right <= left) continue;
      const color = annotation.sessionId.startsWith('asia')
        ? state.colors.asia
        : annotation.sessionId.startsWith('london')
          ? state.colors.london
          : state.colors.newYork;
      ctx.fillStyle = withAlpha(color, annotation.windowKind === 'killzone' ? 0.08 : 0.05);
      ctx.fillRect(left, 0, right - left, height);
      if (right - left > 36) {
        ctx.fillStyle = withAlpha(color, 0.9);
        ctx.font = '600 10px var(--font-sans, system-ui), system-ui, sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillText(annotation.labels.short, left + 4, 4);
      }
    }
  }

  drawForeground(ctx: Ctx, width: number, height: number): void {
    const state = this.state;
    if (!state) return;
    const annotations = this.visible();
    // Priority decides which label stays when two would overlap: interactions, then trade notes and
    // structure breaks, then pools, then zones.
    const labels: {
      x: number;
      y: number;
      text: string;
      color: string;
      align: CanvasTextAlign;
      alpha: number;
      priority: number;
    }[] = [];
    ctx.save();
    ctx.font = '500 10px var(--font-sans, system-ui), system-ui, sans-serif';

    // Zones first (PD arrays, ranges, OTE/EQ), then levels, then marks on top. Candle formations are zones too, but
    // they get their own frame below.
    for (const annotation of annotations) {
      if (annotation.geometry.type !== 'zone' || annotation.kind === 'session' || annotation.kind === 'pattern')
        continue;
      const { top, bottom, from, to } = annotation.geometry;
      const left = this.x(from);
      const right = this.endX(to, width);
      const yTop = this.y(top);
      const yBottom = this.y(bottom);
      if (left === null || yTop === null || yBottom === null || right <= left) continue;
      const alpha = this.emphasis(annotation);
      let color = state.colors.primary;
      let fill = 0.1;
      if (annotation.kind === 'pd-array') {
        color = annotation.direction === 'bullish' ? state.colors.up : state.colors.down;
        fill = annotation.state === 'mitigated' || annotation.state === 'invalidated' ? 0.06 : 0.14;
      } else if (annotation.kind === 'structure') {
        color = state.colors.equilibrium;
        fill = 0.05;
      } else if (annotation.kind === 'note') {
        color = state.colors.warning;
        fill = 0.08;
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = withAlpha(color, fill);
      ctx.fillRect(left, Math.min(yTop, yBottom), right - left, Math.abs(yBottom - yTop));
      ctx.strokeStyle = withAlpha(color, 0.55);
      ctx.lineWidth = 1;
      ctx.setLineDash(annotation.kind === 'structure' ? [4, 3] : []);
      ctx.strokeRect(left + 0.5, Math.min(yTop, yBottom) + 0.5, right - left, Math.abs(yBottom - yTop));
      ctx.setLineDash([]);
      labels.push({
        x: Math.max(left, 4) + 3,
        y: Math.min(yTop, yBottom) - 3,
        text: annotation.labels.short,
        color,
        align: 'left',
        alpha,
        // A point of interest or a decoy (Inducement Library), or the overlap an entry model trades (a unicorn's
        // breaker ∩ gap), is what the chart is about: keep its label.
        priority: /(· (POI|decoy)| ∩ FVG)$/.test(annotation.labels.short) ? 2 : 0,
      });
      // A dealing range shows its equilibrium: premium above, discount below.
      if (
        annotation.kind === 'structure' &&
        annotation.structureType === 'dealing-range' &&
        annotation.geometry.midline !== null
      ) {
        const yMid = this.y(annotation.geometry.midline);
        if (yMid !== null) {
          ctx.strokeStyle = withAlpha(color, 0.7);
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.moveTo(left, yMid + 0.5);
          ctx.lineTo(right, yMid + 0.5);
          ctx.stroke();
          ctx.setLineDash([]);
          labels.push({ x: right - 4, y: yMid - 3, text: 'EQ', color, align: 'right', alpha, priority: 0 });
        }
      }
    }

    // Candle formations (a box around their candles) and chart patterns (a path through their turning points).
    for (const annotation of annotations) {
      if (annotation.kind !== 'pattern') continue;
      const alpha = this.emphasis(annotation);
      ctx.globalAlpha = alpha;
      const color = state.colors.hybrid;
      const bullish = annotation.direction === 'bullish';
      const geometry = annotation.geometry;
      if (geometry.type === 'zone') {
        const here = this.x(geometry.from);
        const next = this.x(geometry.from + state.barMs);
        const end = this.x(geometry.to ?? geometry.from + state.barMs);
        const yTop = this.y(geometry.top);
        const yBottom = this.y(geometry.bottom);
        if (here === null || end === null || yTop === null || yBottom === null) continue;
        const half = next !== null ? Math.max(1.5, (next - here) / 2) : 3;
        const left = here - half - 2;
        const right = end - half + 2;
        const top = Math.min(yTop, yBottom) - 3;
        const height = Math.abs(yBottom - yTop) + 6;
        ctx.fillStyle = withAlpha(color, 0.07);
        ctx.strokeStyle = withAlpha(color, 0.9);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(left, top, Math.max(6, right - left), height, 4);
        ctx.fill();
        ctx.stroke();
        // The name sits on the side away from the sweep marker (markers go under bullish wicks, over bearish ones).
        labels.push({
          x: (left + right) / 2,
          y: bullish ? top - 4 : top + height + 12,
          text: annotation.labels.short,
          color,
          align: 'center',
          alpha,
          priority: 3,
        });
        if (annotation.patternId === 'power-of-three' || annotation.patternId === 'inside-bar') {
          for (const point of annotation.points) {
            const py = this.y(point.price);
            if (py === null) continue;
            labels.push({ x: right + 4, y: py + 4, text: point.label, color, align: 'left', alpha, priority: 1 });
          }
        }
      } else if (geometry.type === 'path') {
        const path = geometry.points
          .map((point) => ({ time: point.time, x: this.x(point.time), y: this.y(point.price) }))
          .filter((point): point is { time: number; x: number; y: number } => point.x !== null && point.y !== null);
        if (path.length < 2) continue;
        ctx.strokeStyle = withAlpha(color, 0.85);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
        ctx.beginPath();
        path.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
        ctx.stroke();
        ctx.fillStyle = color;
        for (const point of path) {
          ctx.beginPath();
          ctx.arc(point.x, point.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Point labels go above highs and below lows (judged against the neighbouring turning points).
        for (const point of annotation.points) {
          const at = path.findIndex((candidate) => candidate.time === point.time);
          const here = path[at];
          if (!here) continue;
          const neighbours = [path[at - 1], path[at + 1]].filter((candidate) => candidate !== undefined);
          const high = neighbours.every((candidate) => here.y <= candidate.y);
          labels.push({
            x: here.x,
            y: high ? here.y - 7 : here.y + 15,
            text: point.label,
            color,
            align: 'center',
            alpha,
            priority: 2,
          });
        }
        const ys = path.map((point) => point.y);
        const first = path[0]!;
        labels.push({
          x: first.x,
          y: bullish ? Math.max(...ys) + 28 : Math.min(...ys) - 20,
          text: annotation.labels.short,
          color,
          align: 'left',
          alpha,
          priority: 2,
        });
      }
    }

    for (const annotation of annotations) {
      const geometry = annotation.geometry;
      if (geometry.type !== 'level') continue;
      const left = this.x(geometry.from);
      const y = this.y(geometry.price);
      if (left === null || y === null) continue;
      const alpha = this.emphasis(annotation);
      ctx.globalAlpha = alpha;
      if (annotation.kind === 'pool') {
        const taken =
          !state.masked &&
          annotation.lifecycle.invalidatedAt !== null &&
          (state.cursor === null || annotation.lifecycle.invalidatedAt <= state.cursor);
        const color = annotation.side === 'buy-side' ? state.colors.buySide : state.colors.sellSide;
        const right =
          taken && annotation.lifecycle.invalidatedAt !== null
            ? (this.x(annotation.lifecycle.invalidatedAt) ?? width)
            : this.endX(geometry.to, width);
        ctx.strokeStyle = color;
        ctx.lineWidth = annotation.engineered ? 1.75 : 1.25;
        ctx.setLineDash(taken ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(left, y + 0.5);
        ctx.lineTo(Math.max(left + 8, right), y + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        labels.push({
          x: Math.max(left, 4) + 2,
          y: annotation.side === 'buy-side' ? y - 4 : y + 12,
          text: `${annotation.labels.short}${stateSuffix(annotation, taken)}`,
          color,
          align: 'left',
          alpha,
          priority: 1,
        });
      } else if (annotation.kind === 'note') {
        const right = this.endX(geometry.to, width);
        const isStop = /stop/i.test(annotation.labels.short);
        const isTarget = /target/i.test(annotation.labels.short);
        const color = isStop ? state.colors.down : isTarget ? state.colors.up : state.colors.primary;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(left, y + 0.5);
        ctx.lineTo(Math.max(left + 8, right), y + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        labels.push({
          x: Math.max(left + 8, right) - 2,
          y: y - 4,
          text: annotation.labels.short,
          color,
          align: 'right',
          alpha,
          priority: 2,
        });
      }
    }

    // Sloped pools (trendlines, channel lines): from the first touch to the take; before the take,
    // only as far as the cursor, so the line never runs into bars the reader has not seen yet.
    for (const annotation of annotations) {
      if (annotation.kind !== 'pool' || annotation.geometry.type !== 'line') continue;
      const { a, b } = annotation.geometry;
      const xa = this.x(a.time);
      const xb = this.x(b.time);
      const ya = this.y(a.price);
      const yb = this.y(b.price);
      if (xa === null || xb === null || ya === null || yb === null || xb <= xa) continue;
      const alpha = this.emphasis(annotation);
      ctx.globalAlpha = alpha;
      const taken =
        !state.masked &&
        annotation.lifecycle.invalidatedAt !== null &&
        (state.cursor === null || annotation.lifecycle.invalidatedAt <= state.cursor);
      const right = Math.max(xa + 8, taken ? xb : Math.min(xb, this.endX(null, width)));
      const yRight = ya + ((yb - ya) * (right - xa)) / (xb - xa);
      const color = annotation.side === 'buy-side' ? state.colors.buySide : state.colors.sellSide;
      ctx.strokeStyle = color;
      ctx.lineWidth = annotation.engineered ? 1.75 : 1.25;
      ctx.setLineDash(taken ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(xa, ya + 0.5);
      ctx.lineTo(right, yRight + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      labels.push({
        x: Math.max(xa, 4) + 2,
        y: annotation.side === 'buy-side' ? ya - 6 : ya + 14,
        text: `${annotation.labels.short}${stateSuffix(annotation, taken)}`,
        color,
        align: 'left',
        alpha,
        priority: annotation.labels.short === 'IDM' ? 2 : 1,
      });
    }

    for (const annotation of annotations) {
      const alpha = this.emphasis(annotation);
      ctx.globalAlpha = alpha;
      if (
        annotation.kind === 'structure' &&
        annotation.structureType === 'swing' &&
        annotation.id.startsWith('swing-label') &&
        annotation.geometry.type === 'marker'
      ) {
        const { point, position } = annotation.geometry;
        const x = this.x(point.time);
        const y = this.y(point.price);
        if (x === null || y === null) continue;
        labels.push({
          x,
          y: position === 'above' ? y - 5 : y + 13,
          text: annotation.labels.short,
          color: state.colors.mutedText,
          align: 'center',
          alpha,
          priority: 1,
        });
      } else if (
        annotation.kind === 'structure' &&
        annotation.structureType === 'break' &&
        annotation.geometry.type === 'level'
      ) {
        const { price, from, to } = annotation.geometry;
        const left = this.x(from);
        const right = this.x(to ?? annotation.lifecycle.formedAt);
        const y = this.y(price);
        if (left === null || right === null || y === null) continue;
        const color = annotation.direction === 'up' ? state.colors.up : state.colors.down;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(left, y + 0.5);
        ctx.lineTo(Math.max(left + 6, right), y + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        const text = annotation.breakKind === 'choch' ? 'CHoCH' : annotation.breakKind.toUpperCase();
        labels.push({
          x: (left + right) / 2,
          y: annotation.direction === 'up' ? y - 4 : y + 12,
          text,
          color,
          align: 'center',
          alpha,
          priority: 2,
        });
      } else if (
        annotation.kind === 'event' &&
        annotation.eventType === 'liquidity-interaction' &&
        annotation.geometry.type === 'marker'
      ) {
        const { point, position } = annotation.geometry;
        const x = this.x(point.time);
        const y = this.y(point.price);
        if (x === null || y === null) continue;
        const cls = annotation.classification?.class ?? 'sweep';
        const color = state.masked ? state.colors.primary : state.colors[cls];
        const up = position === 'below';
        const tip = up ? y + 6 : y - 6;
        const base = up ? tip + 8 : tip - 8;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, tip);
        ctx.lineTo(x - 5, base);
        ctx.lineTo(x + 5, base);
        ctx.closePath();
        ctx.fill();
        labels.push({
          x,
          y: up ? base + 11 : base - 3,
          text: state.masked ? '?' : annotation.labels.short,
          color,
          align: 'center',
          alpha,
          priority: 3,
        });
      } else if (annotation.kind === 'event' && annotation.eventType === 'news') {
        const x = this.x(annotation.lifecycle.formedAt);
        if (x === null) continue;
        ctx.strokeStyle = state.colors.warning;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 16);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();
        ctx.setLineDash([]);
        labels.push({
          x: x + 3,
          y: 26,
          text: annotation.labels.long ?? 'News',
          color: state.colors.warning,
          align: 'left',
          alpha,
          priority: 2,
        });
      } else if (annotation.kind === 'path' && annotation.geometry.type === 'path') {
        const points = annotation.geometry.points
          .map((point) => ({ x: this.x(point.time), y: this.y(point.price) }))
          .filter((point): point is { x: number; y: number } => point.x !== null && point.y !== null);
        if (points.length < 2) continue;
        const color = annotation.labels.short === 'Stopped' ? state.colors.down : state.colors.primary;
        ctx.strokeStyle = withAlpha(color, 0.8);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        points.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        const end = points[points.length - 1] as { x: number; y: number };
        const prev = points[points.length - 2] as { x: number; y: number };
        const angle = Math.atan2(end.y - prev.y, end.x - prev.x);
        ctx.fillStyle = withAlpha(color, 0.9);
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - 9 * Math.cos(angle - 0.4), end.y - 9 * Math.sin(angle - 0.4));
        ctx.lineTo(end.x - 9 * Math.cos(angle + 0.4), end.y - 9 * Math.sin(angle + 0.4));
        ctx.closePath();
        ctx.fill();
      }
    }

    // Labels last, with a backing so they stay readable over candles. The most important go first
    // (highlighted ones ahead of the rest); a label that would overlap one already drawn is left out.
    ctx.textBaseline = 'alphabetic';
    const drawn: { left: number; right: number; top: number; bottom: number }[] = [];
    const ordered = labels
      .map((label, order) => ({ label, order, rank: label.priority + (label.alpha < 1 ? 0 : 10) }))
      .sort((x, y) => y.rank - x.rank || x.order - y.order);
    for (const { label } of ordered) {
      if (!label.text) continue;
      ctx.globalAlpha = label.alpha;
      const metrics = ctx.measureText(label.text);
      const w = metrics.width + 6;
      const left = label.align === 'left' ? label.x - 3 : label.align === 'right' ? label.x - w + 3 : label.x - w / 2;
      // A label cut by the pane edge reads as a different word ("SS" for "MSS"): skip it instead.
      if (left < 0 || left + w > width || label.y < 10 || label.y > height + 10) continue;
      const box = { left, right: left + w, top: label.y - 10, bottom: label.y + 3 };
      if (drawn.some((o) => box.left < o.right && o.left < box.right && box.top < o.bottom && o.top < box.bottom))
        continue;
      drawn.push(box);
      ctx.fillStyle = withAlpha(state.colors.background, 0.82);
      ctx.fillRect(left, label.y - 10, w, 13);
      ctx.fillStyle = label.color;
      ctx.textAlign = label.align;
      ctx.fillText(label.text, label.x, label.y);
    }
    ctx.restore();
  }
}
