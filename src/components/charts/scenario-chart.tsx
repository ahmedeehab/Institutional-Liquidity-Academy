'use client';

/**
 * One Lightweight Charts 5 pane showing a scenario timeframe with its annotations (Blueprint §12–13).
 * Times are shown in New York time; colours follow the theme; with a cursor only the bars and
 * annotations knowable at that moment are drawn. For the Learning Lab it can report the price under a
 * click or tap (`onPick`) and draw the learner's levels as labelled price lines (`marks`). For the simulator
 * it follows a live view (`viewKey`: bars are appended and the forming bar updated in place), and marks fills on
 * their bars (`markers`).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type AutoscaleInfo,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Annotation, BarColumns, OverlayLayerId, TimeframeId } from '@/engines/core';
import { TIMEFRAMES } from '@/engines/core';
import { readChartColors, type ChartColors } from '@/chart-engine/core/colors';
import { AnnotationLayer } from '@/chart-engine/primitives/annotation-layer';
import { cn } from '@/lib/cn';

/** Scenarios run in January and February 2026, when New York is UTC−5 (see engines/scenario). */
export const NY_STANDARD_OFFSET_MS = -5 * 60 * 60 * 1000;

/** A level the learner placed, or an answer level revealed beside it. */
export interface ChartMark {
  id: string;
  price: number;
  /** Shown on the price scale. */
  label: string;
  /** `ask`: the ask price above the chart's bid prices, dashed. */
  tone: 'mark' | 'entry' | 'stop' | 'target' | 'right' | 'wrong' | 'answer' | 'ask';
}

/** A fill drawn on its bar: a buy below it, a sell above it. */
export interface ChartMarker {
  id: string;
  /** UTC ms; the marker goes on the bar holding it. */
  time: number;
  side: 'buy' | 'sell';
  text: string;
}

/** A click or tap on the chart: the price under it (rounded to the instrument) and the bar's time (UTC ms). */
export interface ChartPick {
  price: number;
  time: number | null;
}

export interface ScenarioChartProps {
  bars: BarColumns;
  timeframe: TimeframeId;
  annotations: Annotation[];
  /** Reveal limit (UTC ms); null shows the whole scenario. */
  cursor: number | null;
  layers: readonly OverlayLayerId[];
  highlight?: readonly string[];
  precision: number;
  /** Time (UTC ms) to keep in view when the data or timeframe changes. */
  focusTime?: number | null;
  /** Bars to show around the focus time. */
  span?: number;
  className?: string;
  label: string;
  /** Quiz mode: mark events without naming them and hide how pools were taken. */
  masked?: boolean;
  /** Called with the price under a click or tap; the chart then shows a crosshair cursor. */
  onPick?: (pick: ChartPick) => void;
  /** Learner levels drawn as labelled horizontal lines. */
  marks?: readonly ChartMark[];
  /** Prices the price scale must include (levels formed off to the left that the exercise is about). */
  includePrices?: readonly number[];
  /**
   * A live view: while the key stays the same the view is fitted once, new bars are appended and the last bar is
   * updated in place, and the chart scrolls to keep the newest bar in sight.
   */
  viewKey?: string;
  markers?: readonly ChartMarker[];
  /** The time axis's offset from UTC (ms); New York standard time by default. */
  timeOffsetMs?: number;
  /** Show the last price on the price scale. */
  showLastValue?: boolean;
}

function markColor(colors: ChartColors, tone: ChartMark['tone']): string {
  switch (tone) {
    case 'entry':
      return colors.equilibrium;
    case 'stop':
    case 'wrong':
      return colors.down;
    case 'target':
    case 'right':
      return colors.up;
    case 'answer':
    case 'ask':
      return colors.mutedText;
    case 'mark':
      return colors.hybrid;
  }
}

function barDuration(timeframe: TimeframeId): number {
  return TIMEFRAMES[timeframe].durationMs ?? 30 * 24 * 60 * 60 * 1000;
}

function lastIndexAtOrBefore(times: Float64Array, length: number, time: number): number {
  let lo = 0;
  let hi = length - 1;
  if (length === 0 || times[0]! > time) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid]! <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function ScenarioChart({
  bars,
  timeframe,
  annotations,
  cursor,
  layers,
  highlight,
  precision,
  focusTime = null,
  span = 140,
  className,
  label,
  masked = false,
  onPick,
  marks,
  includePrices,
  viewKey,
  markers,
  timeOffsetMs = NY_STANDARD_OFFSET_MS,
  showLastValue = false,
}: ScenarioChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onPickRef = useRef(onPick);
  const offsetRef = useRef(timeOffsetMs);
  const markersApiRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  /** The markers last set, so a live view that only moves its forming bar does not reset them every tick. */
  const markersKeyRef = useRef('');
  const renderedRef = useRef<{ key: string; length: number; first: number } | null>(null);
  const linesRef = useRef(new Map<string, IPriceLine>());
  // Bumped when the theme changes, so the marks redraw in the new colours.
  const [themeTick, setThemeTick] = useState(0);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const layerRef = useRef<AnnotationLayer | null>(null);
  const colorsRef = useRef<ChartColors | null>(null);
  const fittedForRef = useRef<string>('');

  // Bars up to the cursor; recomputed only when the inputs change.
  const visibleCount = useMemo(() => {
    if (cursor === null) return bars.length;
    return lastIndexAtOrBefore(bars.t, bars.length, cursor) + 1;
  }, [bars, cursor]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const colors = readChartColors();
    colorsRef.current = colors;
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: colors.background },
        textColor: colors.text,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: colors.crosshair },
        horzLine: { color: colors.crosshair },
      },
      rightPriceScale: { borderColor: colors.grid, scaleMargins: { top: 0.14, bottom: 0.14 } },
      timeScale: { borderColor: colors.grid, timeVisible: true, secondsVisible: false, rightOffset: 6 },
      handleScale: { axisPressedMouseMove: { time: true, price: true } },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: colors.up,
      downColor: colors.down,
      borderVisible: false,
      wickUpColor: colors.up,
      wickDownColor: colors.down,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const layer = new AnnotationLayer();
    series.attachPrimitive(layer);
    markersApiRef.current = createSeriesMarkers(series, []);
    markersKeyRef.current = '';
    chartRef.current = chart;
    seriesRef.current = series;
    layerRef.current = layer;

    // Follow theme changes (the html element's class or style changes).
    const observer = new MutationObserver(() => {
      const next = readChartColors();
      colorsRef.current = next;
      chart.applyOptions({
        layout: { background: { type: ColorType.Solid, color: next.background }, textColor: next.text },
        grid: { vertLines: { color: next.grid }, horzLines: { color: next.grid } },
        rightPriceScale: { borderColor: next.grid },
        timeScale: { borderColor: next.grid },
      });
      series.applyOptions({ upColor: next.up, downColor: next.down, wickUpColor: next.up, wickDownColor: next.down });
      layer.setColors(next);
      setThemeTick((tick) => tick + 1);
    });
    // Picking: the price under the click, rounded to the instrument's precision by the caller.
    const handleClick = (param: MouseEventParams) => {
      const pick = onPickRef.current;
      if (!pick || !param.point) return;
      const price = series.coordinateToPrice(param.point.y);
      if (price === null) return;
      pick({
        price: Number(price),
        time: typeof param.time === 'number' ? param.time * 1000 - offsetRef.current : null,
      });
    };
    chart.subscribeClick(handleClick);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    return () => {
      observer.disconnect();
      chart.unsubscribeClick(handleClick);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      layerRef.current = null;
      markersApiRef.current = null;
      linesRef.current = new Map();
      renderedRef.current = null;
    };
  }, []);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    offsetRef.current = timeOffsetMs;
    renderedRef.current = null;
  }, [timeOffsetMs]);

  useEffect(() => {
    seriesRef.current?.applyOptions({ lastValueVisible: showLastValue });
  }, [showLastValue]);

  // The price scale fits the visible bars, widened to any prices the caller needs in view.
  const extentKey = includePrices && includePrices.length > 0 ? includePrices.join(',') : '';
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const prices = extentKey ? extentKey.split(',').map(Number) : [];
    series.applyOptions({
      autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
        const info = original();
        if (!info?.priceRange || prices.length === 0) return info;
        return {
          ...info,
          priceRange: {
            minValue: Math.min(info.priceRange.minValue, ...prices),
            maxValue: Math.max(info.priceRange.maxValue, ...prices),
          },
        };
      },
    });
  }, [extentKey]);

  // Marks: one price line each, kept by id and moved in place (a live view moves its lines every bar).
  useEffect(() => {
    const series = seriesRef.current;
    const colors = colorsRef.current;
    if (!series || !colors) return;
    const lines = linesRef.current;
    const wanted = new Set((marks ?? []).map((mark) => mark.id));
    for (const [id, line] of lines)
      if (!wanted.has(id)) {
        series.removePriceLine(line);
        lines.delete(id);
      }
    for (const mark of marks ?? []) {
      const options = {
        price: mark.price,
        color: markColor(colors, mark.tone),
        lineWidth: mark.tone === 'ask' ? (1 as const) : (2 as const),
        lineStyle: mark.tone === 'answer' || mark.tone === 'ask' ? LineStyle.Dashed : LineStyle.Solid,
        axisLabelVisible: true,
        title: mark.label,
      };
      const line = lines.get(mark.id);
      if (line) line.applyOptions(options);
      else lines.set(mark.id, series.createPriceLine(options));
    }
  }, [marks, themeTick]);

  useEffect(() => {
    seriesRef.current?.applyOptions({ priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision } });
  }, [precision]);

  // Data: a full rebuild when the bars or timeframe change (cheap for a few thousand bars); in a live view new bars
  // are appended and the forming bar updated in place.
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;
    const offset = timeOffsetMs;
    const point = (index: number): CandlestickData => ({
      time: Math.round((bars.t[index]! + offset) / 1000) as UTCTimestamp,
      open: bars.o[index]!,
      high: bars.h[index]!,
      low: bars.l[index]!,
      close: bars.c[index]!,
    });
    const previous = renderedRef.current;
    const live = viewKey !== undefined;
    if (
      live &&
      previous?.key === viewKey &&
      previous.first === (bars.t[0] ?? 0) &&
      previous.length > 0 &&
      visibleCount >= previous.length &&
      visibleCount - previous.length <= 50
    ) {
      for (let index = previous.length - 1; index < visibleCount; index++) series.update(point(index));
    } else series.setData(Array.from({ length: visibleCount }, (_, index) => point(index)));
    renderedRef.current = live ? { key: viewKey, length: visibleCount, first: bars.t[0] ?? 0 } : null;

    // Fit once per scenario and timeframe (or live view), around the focus time; later steps keep the zoom and only
    // scroll when the newest bar leaves the view.
    const fitKey = live ? `live|${viewKey}` : `${bars.t[0] ?? 0}|${bars.length}|${timeframe}|${focusTime ?? ''}`;
    const timeScale = chart.timeScale();
    if (fittedForRef.current !== fitKey) {
      fittedForRef.current = fitKey;
      const anchor =
        focusTime === null ? visibleCount - 1 : Math.max(0, lastIndexAtOrBefore(bars.t, visibleCount, focusTime));
      const right = Math.min(visibleCount - 1 + 6, anchor + Math.round(span * 0.45));
      timeScale.setVisibleLogicalRange({ from: Math.max(-3, right - span), to: right });
    } else if (cursor !== null || live) {
      const range = timeScale.getVisibleLogicalRange();
      if (range && visibleCount - 1 > range.to - 2) {
        const width = range.to - range.from;
        timeScale.setVisibleLogicalRange({ from: visibleCount + 4 - width, to: visibleCount + 4 });
      }
    }
  }, [bars, visibleCount, timeframe, focusTime, span, cursor, viewKey, timeOffsetMs]);

  // Fill markers, each on the bar that holds its time.
  useEffect(() => {
    const api = markersApiRef.current;
    const colors = colorsRef.current;
    if (!api || !colors) return;
    const items: SeriesMarker<Time>[] = [];
    for (const marker of markers ?? []) {
      const index = lastIndexAtOrBefore(bars.t, visibleCount, marker.time);
      if (index < 0) continue;
      items.push({
        id: marker.id,
        time: Math.round((bars.t[index]! + timeOffsetMs) / 1000) as UTCTimestamp,
        position: marker.side === 'buy' ? 'belowBar' : 'aboveBar',
        shape: marker.side === 'buy' ? 'arrowUp' : 'arrowDown',
        color: marker.side === 'buy' ? colors.up : colors.down,
        text: marker.text,
      });
    }
    items.sort((a, b) => (a.time as number) - (b.time as number));
    // Setting markers makes the plugin read the series' whole data, so skip it when nothing changed.
    const key = `${themeTick}|${items.map((item) => `${item.id ?? ''}@${item.time as number}`).join(',')}`;
    if (key === markersKeyRef.current) return;
    markersKeyRef.current = key;
    api.setMarkers(items);
  }, [markers, bars, visibleCount, timeOffsetMs, themeTick]);

  // Annotations.
  useEffect(() => {
    const layer = layerRef.current;
    const colors = colorsRef.current;
    if (!layer || !colors) return;
    const times = Array.from(
      { length: visibleCount },
      (_, index) => Math.round((bars.t[index]! + timeOffsetMs) / 1000) * 1000,
    );
    const shift = (time: number) => time + timeOffsetMs;
    // The layer maps times against the shifted bar times, so annotations are shifted the same way.
    layer.setState({
      annotations: annotations.map((annotation) => shiftAnnotation(annotation, shift)),
      times,
      barMs: barDuration(timeframe),
      timeframe,
      cursor: cursor === null ? null : shift(cursor),
      layers: new Set(layers),
      highlight: new Set(highlight ?? []),
      colors,
      masked,
    });
  }, [annotations, bars, visibleCount, timeframe, cursor, layers, highlight, masked, timeOffsetMs]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={label}
      className={cn(
        'relative h-80 w-full overflow-hidden rounded-lg border bg-[var(--chart-background)] md:h-[26rem]',
        onPick && 'cursor-crosshair',
        className,
      )}
    />
  );
}

/** Returns a copy with every time shifted, so annotation times match the chart's shifted axis. */
function shiftAnnotation(annotation: Annotation, shift: (time: number) => number): Annotation {
  const g = annotation.geometry;
  const geometry =
    g.type === 'level'
      ? { ...g, from: shift(g.from), to: g.to === null ? null : shift(g.to) }
      : g.type === 'zone'
        ? { ...g, from: shift(g.from), to: g.to === null ? null : shift(g.to) }
        : g.type === 'band'
          ? { ...g, from: shift(g.from), to: shift(g.to) }
          : g.type === 'marker'
            ? { ...g, point: { ...g.point, time: shift(g.point.time) } }
            : g.type === 'line'
              ? { ...g, a: { ...g.a, time: shift(g.a.time) }, b: { ...g.b, time: shift(g.b.time) } }
              : { ...g, points: g.points.map((point) => ({ ...point, time: shift(point.time) })) };
  const l = annotation.lifecycle;
  return {
    ...annotation,
    geometry,
    lifecycle: {
      formedAt: shift(l.formedAt),
      confirmedAt: l.confirmedAt === null ? null : shift(l.confirmedAt),
      mitigatedAt: l.mitigatedAt === null ? null : shift(l.mitigatedAt),
      invalidatedAt: l.invalidatedAt === null ? null : shift(l.invalidatedAt),
    },
  };
}
