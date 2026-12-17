/**
 * Instruments and price bars.
 */

import type { InstrumentProfileId, InstrumentSymbol, SessionProfileId } from './ids';
import type { UtcMs } from './time';
import type { TimeframeId } from './timeframes';
import type { CurrencyCode, Price } from './units';

export const ASSET_CLASSES = ['fx', 'index-future', 'metal', 'energy', 'crypto', 'equity'] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

/** Trade direction. */
export type Direction = 'long' | 'short';
/** Order side. */
export type Side = 'buy' | 'sell';
/** Directional bias of structure or a timeframe. */
export type Bias = 'bullish' | 'bearish' | 'neutral';
/** Direction of a price move. */
export type VerticalDirection = 'up' | 'down';

export const NEWS_IMPACTS = ['low', 'medium', 'high'] as const;
export type NewsImpact = (typeof NEWS_IMPACTS)[number];

export interface InstrumentSpec {
  symbol: InstrumentSymbol;
  name: string;
  assetClass: AssetClass;
  /** Profile used to scale generated scenarios (typical ATR, session activity, gaps). */
  profileId: InstrumentProfileId;
  quoteCurrency: CurrencyCode;
  tickSize: Price;
  /** Value of one tick for one lot or contract, in the quote currency. */
  tickValue: number;
  /** Units per lot (FX) or contract multiplier (futures). */
  contractSize: number;
  /** Decimal places shown for prices. */
  pricePrecision: number;
  minQuantity: number;
  quantityStep: number;
  sessionProfileId: SessionProfileId;
  /** Typical ATR(14) per timeframe, used to scale generated scenarios. */
  typicalAtr: Partial<Record<TimeframeId, Price>>;
  /** Normally correlated instrument, used for SMT divergence lessons. */
  correlatedWith: InstrumentSymbol | null;
}

/** One OHLCV bar; `t` is the bar's open time. */
export interface Bar {
  t: UtcMs;
  o: Price;
  h: Price;
  l: Price;
  c: Price;
  v: number;
}

/**
 * Columnar bar storage: equal-length typed arrays.
 * This is the form bars take inside engines and when crossing thread boundaries (transferable).
 */
export interface BarColumns {
  t: Float64Array;
  o: Float64Array;
  h: Float64Array;
  l: Float64Array;
  c: Float64Array;
  v: Float64Array;
  length: number;
}

export interface BarSeries {
  instrument: InstrumentSymbol;
  timeframe: TimeframeId;
  bars: BarColumns;
}
