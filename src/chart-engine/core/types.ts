/**
 * Chart engine core: the controller wrapping one Lightweight Charts 5 instance, theming,
 * time-zone shifting and the ChartContext deep-link contract (Blueprint §12).
 */

import type { IChartApi, ISeriesApi, MouseEventParams, Time } from 'lightweight-charts';
import type {
  Bar,
  DataSourceRef,
  IanaTimeZone,
  InstrumentSpec,
  OverlayLayerId,
  Price,
  TimeframeId,
  UtcMs,
  UtcSeconds,
} from '@/engines/core';

// ---- Deep links ---------------------------------------------------------------------------------

export const WORKSPACE_MODES = ['view', 'replay', 'sim'] as const;
export type WorkspaceMode = (typeof WORKSPACE_MODES)[number];

/** Everything needed to restore a chart from its URL (Blueprint §4, deep-link contract). */
export interface ChartContext {
  source: DataSourceRef;
  /** One timeframe per pane, in layout order. */
  timeframes: TimeframeId[];
  overlays: OverlayLayerId[];
  /** Replay cursor, or the bar to centre on. */
  cursor: UtcMs | null;
  mode: WorkspaceMode;
}

// ---- Theme and formatting -----------------------------------------------------------------------

/** Colours read from the same CSS variables as the UI. */
export interface ChartTheme {
  background: string;
  text: string;
  grid: string;
  crosshair: string;
  upColor: string;
  downColor: string;
  wickUpColor: string;
  wickDownColor: string;
  volumeUp: string;
  volumeDown: string;
  fontFamily: string;
  fontSize: number;
  /** Colours per overlay layer and state, e.g. "liquidity.swept". */
  overlays: Record<string, string>;
}

export interface PriceFormatSpec {
  precision: number;
  minMove: Price;
}

/** Shifts UTC into the display time zone, because Lightweight Charts treats all times as UTC. */
export interface TimeAdapter {
  readonly timeZone: IanaTimeZone;
  toChartTime(utc: UtcMs): UtcSeconds;
  fromChartTime(chartTime: UtcSeconds): UtcMs;
  format(utc: UtcMs, pattern: string): string;
}

// ---- Controller -----------------------------------------------------------------------------------

export type PaneRole = 'price' | 'volume' | 'indicator';

export interface PaneConfig {
  index: number;
  role: PaneRole;
  /** Relative height, e.g. 3 for price and 1 for volume. */
  stretch: number;
}

export interface ChartControllerOptions {
  container: HTMLElement;
  instrument: InstrumentSpec;
  timeframe: TimeframeId;
  theme: ChartTheme;
  timeAdapter: TimeAdapter;
  panes: PaneConfig[];
  /** Keep the TradingView attribution logo on (licence requirement, Blueprint §12.5). */
  attributionLogo: true;
  interaction: { pointer: 'fine' | 'coarse'; kineticScroll: boolean };
}

export interface ChartClickEvent {
  time: UtcMs | null;
  price: Price | null;
  point: { x: number; y: number } | null;
  hitObjectId: string | null;
  raw: MouseEventParams<Time>;
}

export interface ChartCrosshairEvent {
  time: UtcMs | null;
  price: Price | null;
  bar: Bar | null;
}

export interface ChartEventMap {
  click: ChartClickEvent;
  crosshair: ChartCrosshairEvent;
  visibleRange: { from: UtcMs; to: UtcMs } | null;
  selection: { objectId: string | null };
}

export type Unsubscribe = () => void;

/** Imperative wrapper; React mounts it, then talks to it through methods and subscriptions. */
export interface ChartController {
  readonly chart: IChartApi;
  readonly candles: ISeriesApi<'Candlestick'>;
  setBars(bars: Bar[]): void;
  appendBar(bar: Bar): void;
  updateLastBar(bar: Bar): void;
  setTheme(theme: ChartTheme): void;
  setTimeframe(timeframe: TimeframeId): void;
  scrollToTime(time: UtcMs): void;
  fitContent(): void;
  setCrosshair(time: UtcMs | null, price: Price | null): void;
  takeSnapshot(): Promise<Blob>;
  on<K extends keyof ChartEventMap>(event: K, handler: (payload: ChartEventMap[K]) => void): Unsubscribe;
  dispose(): void;
}
