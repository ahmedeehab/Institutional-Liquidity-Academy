/**
 * Instrument catalogue for generated markets. Typical ATR values are rounded figures for liquid
 * hours in 2025–2026; the generator derives its per-minute volatility from the 1H value so every
 * timeframe scales consistently. Prices are synthetic and never presented as real quotes.
 */

import type { InstrumentProfileId, InstrumentSpec, InstrumentSymbol, NumericRange, TimeframeId } from '../core';

export const DEFAULT_SESSION_PROFILE_ID = 'ny-clock-default';

const atr = (
  m1: number,
  m5: number,
  m15: number,
  h1: number,
  h4: number,
  d1: number,
  w1: number,
  mn1: number,
): Record<TimeframeId, number> => ({ M1: m1, M5: m5, M15: m15, H1: h1, H4: h4, D1: d1, W1: w1, MN1: mn1 });

export const INSTRUMENTS: Record<InstrumentSymbol, InstrumentSpec> = {
  EURUSD: {
    symbol: 'EURUSD',
    name: 'Euro / US dollar',
    assetClass: 'fx',
    profileId: 'fx-major',
    quoteCurrency: 'USD',
    tickSize: 0.00001,
    tickValue: 1,
    contractSize: 100_000,
    pricePrecision: 5,
    minQuantity: 0.01,
    quantityStep: 0.01,
    sessionProfileId: DEFAULT_SESSION_PROFILE_ID,
    typicalAtr: atr(0.00012, 0.00028, 0.00048, 0.001, 0.0021, 0.0058, 0.013, 0.028),
    correlatedWith: 'GBPUSD',
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    name: 'British pound / US dollar',
    assetClass: 'fx',
    profileId: 'fx-major',
    quoteCurrency: 'USD',
    tickSize: 0.00001,
    tickValue: 1,
    contractSize: 100_000,
    pricePrecision: 5,
    minQuantity: 0.01,
    quantityStep: 0.01,
    sessionProfileId: DEFAULT_SESSION_PROFILE_ID,
    typicalAtr: atr(0.00016, 0.00036, 0.00062, 0.0013, 0.0027, 0.0078, 0.017, 0.035),
    correlatedWith: 'EURUSD',
  },
  NAS100: {
    symbol: 'NAS100',
    name: 'Nasdaq 100 index future',
    assetClass: 'index-future',
    profileId: 'index-future',
    quoteCurrency: 'USD',
    tickSize: 0.25,
    tickValue: 5,
    contractSize: 20,
    pricePrecision: 2,
    minQuantity: 1,
    quantityStep: 1,
    sessionProfileId: DEFAULT_SESSION_PROFILE_ID,
    typicalAtr: atr(9, 20, 35, 75, 160, 330, 720, 1500),
    correlatedWith: 'SPX500',
  },
  SPX500: {
    symbol: 'SPX500',
    name: 'S&P 500 index future',
    assetClass: 'index-future',
    profileId: 'index-future',
    quoteCurrency: 'USD',
    tickSize: 0.25,
    tickValue: 12.5,
    contractSize: 50,
    pricePrecision: 2,
    minQuantity: 1,
    quantityStep: 1,
    sessionProfileId: DEFAULT_SESSION_PROFILE_ID,
    typicalAtr: atr(2, 4.5, 8, 17, 36, 72, 155, 330),
    correlatedWith: 'NAS100',
  },
  XAUUSD: {
    symbol: 'XAUUSD',
    name: 'Gold / US dollar',
    assetClass: 'metal',
    profileId: 'metal',
    quoteCurrency: 'USD',
    tickSize: 0.01,
    tickValue: 1,
    contractSize: 100,
    pricePrecision: 2,
    minQuantity: 0.01,
    quantityStep: 0.01,
    sessionProfileId: DEFAULT_SESSION_PROFILE_ID,
    typicalAtr: atr(0.9, 2, 3.5, 7, 15, 33, 72, 150),
    correlatedWith: 'XAGUSD',
  },
  XAGUSD: {
    symbol: 'XAGUSD',
    name: 'Silver / US dollar',
    assetClass: 'metal',
    profileId: 'metal',
    quoteCurrency: 'USD',
    tickSize: 0.001,
    tickValue: 5,
    contractSize: 5000,
    pricePrecision: 3,
    minQuantity: 0.01,
    quantityStep: 0.01,
    sessionProfileId: DEFAULT_SESSION_PROFILE_ID,
    typicalAtr: atr(0.025, 0.055, 0.095, 0.19, 0.4, 0.85, 1.8, 3.8),
    correlatedWith: 'XAUUSD',
  },
};

/** Price neighbourhood a generated market starts from, per symbol. */
export const INSTRUMENT_PRICE_RANGE: Record<InstrumentSymbol, NumericRange> = {
  EURUSD: [1.05, 1.12],
  GBPUSD: [1.24, 1.31],
  NAS100: [19_500, 22_000],
  SPX500: [5_600, 6_200],
  XAUUSD: [2_500, 2_800],
  XAGUSD: [29, 33],
};

/** Instruments a recipe's profile can be shown on; the seed picks one. */
export const PROFILE_INSTRUMENTS: Record<InstrumentProfileId, InstrumentSymbol[]> = {
  'fx-major': ['EURUSD', 'GBPUSD'],
  'index-future': ['NAS100', 'SPX500'],
  metal: ['XAUUSD'],
  any: ['EURUSD', 'GBPUSD', 'NAS100', 'XAUUSD'],
};

export function getInstrument(symbol: InstrumentSymbol): InstrumentSpec {
  const spec = INSTRUMENTS[symbol];
  if (!spec) throw new Error(`Unknown instrument "${symbol}"`);
  return spec;
}

/** Rounds a price to the instrument's tick. */
export function roundToTick(price: number, tickSize: number): number {
  const ticks = Math.round(price / tickSize);
  const decimals = Math.max(0, Math.ceil(-Math.log10(tickSize)) + 1);
  return Number((ticks * tickSize).toFixed(decimals));
}
