/**
 * A session's market: the finest bars the clock plays (1-minute bars for generated markets, the base timeframe of an
 * imported dataset), the chart timeframes built from them, a New York clock for sessions and trading days, the news
 * calendar and, for generated markets, the ground truth. Chart views show completed bars plus the bar still forming,
 * built from the finest bars revealed, so no view ever shows a price from after the clock.
 */

import {
  TIMEFRAMES,
  type BarColumns,
  type Direction,
  type InstrumentSpec,
  type NewsImpact,
  type TimeframeId,
  type UtcMs,
} from '../core';
import { zoneOffsetAt } from '../core/zones';
import { aggregate, atr, bucketStart, emptyColumns, indexAtTime } from '../scenario/bars';
import type { GroundTruth, ScenarioBundle, TimeframeBars } from '../scenario/bundle';
import { nyMinuteOfDay, nyWeekday, tradingDayOf, tradingDayStart } from '../scenario/session-clock';
import type { ScenarioWindow, SimMarketRef } from './events';
import type { FillModelConfig } from './types';

/** New York wall-clock readings the simulator needs: trading days roll at 17:00 New York. */
export interface MarketClock {
  kind: 'scenario' | 'exchange';
  /** Trading day (YYYY-MM-DD of the 17:00 close that ends it). */
  dayOf: (time: UtcMs) => string;
  /** Minutes after midnight New York. */
  minuteOfDay: (time: UtcMs) => number;
  /** 0 = Sunday. */
  weekday: (time: UtcMs) => number;
  /** New York's offset from UTC at the time, in ms. */
  offsetMs: (time: UtcMs) => number;
}

const HOUR_MS = 3_600_000;

/** Generated markets run in January and February with New York on standard time, like the generator. */
export const scenarioClock: MarketClock = {
  kind: 'scenario',
  dayOf: tradingDayOf,
  minuteOfDay: nyMinuteOfDay,
  weekday: nyWeekday,
  offsetMs: () => -5 * HOUR_MS,
};

/** New York's offset from UTC in ms at the time (daylight saving included). */
const newYorkOffset = (time: UtcMs): number => zoneOffsetAt(time, 'America/New_York');

/** Real data: New York with daylight saving time. */
export const exchangeClock: MarketClock = {
  kind: 'exchange',
  dayOf: (time) => new Date(time + newYorkOffset(time) + 7 * HOUR_MS).toISOString().slice(0, 10),
  minuteOfDay: (time) => {
    const local = time + newYorkOffset(time);
    return Math.floor((((local % 86_400_000) + 86_400_000) % 86_400_000) / 60_000);
  },
  weekday: (time) => new Date(time + newYorkOffset(time)).getUTCDay(),
  offsetMs: newYorkOffset,
};

export interface MarketNews {
  time: UtcMs;
  impact: NewsImpact;
  title: string;
}

export interface Market {
  /** Index of the market in its session. */
  index: number;
  ref: SimMarketRef;
  instrument: InstrumentSpec;
  /** The finest bars: what the clock plays and the fills walk. */
  base: BarColumns;
  baseTimeframe: TimeframeId;
  baseMs: number;
  /** Every chart timeframe, aggregated so they nest exactly. */
  bars: TimeframeBars;
  /** Wilder ATR(14) of the base bars. */
  atr: Float64Array;
  news: MarketNews[];
  /** First base bar the clock reveals; the bars before it are history. */
  startIndex: number;
  /** Last base bar of the market. */
  endIndex: number;
  clock: MarketClock;
  /** Generated markets only: what really happened, for the debrief. */
  groundTruth: GroundTruth | null;
  /** Generated markets only: the spec id of the take the concept's setup is built on (null: the first take). */
  mainTakeId: string | null;
  fillModel: FillModelConfig;
}

const CHART_TIMEFRAMES: TimeframeId[] = ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'];

/** The chart timeframes a market offers: its base timeframe and the higher ones up to daily. */
export function chartTimeframes(market: Pick<Market, 'baseTimeframe'>): TimeframeId[] {
  const rank = TIMEFRAMES[market.baseTimeframe].rank;
  return CHART_TIMEFRAMES.filter((id) => TIMEFRAMES[id].rank <= rank);
}

/** At least this much history before a generated market's clock starts, and this much market after it. */
const MIN_HISTORY_MS = 120 * 60_000;

/**
 * The part of a generated market a window plays, as base-bar indexes: the clock starts at `startIndex` (the bars
 * before it are history) and the market ends after `endIndex`. Anchored on the main take (else the focus range);
 * the setup ends when its delivery, the model's trade or the take itself has finished, whichever is last.
 */
export function scenarioRange(
  bundle: ScenarioBundle,
  mainTakeId: string | null,
  window: ScenarioWindow,
): { startIndex: number; endIndex: number } {
  const base = bundle.bars.M1;
  if (!base || base.length < 3) return { startIndex: 1, endIndex: Math.max(1, (base?.length ?? 2) - 1) };
  const truth = bundle.groundTruth;
  const takes = truth.events.filter((event) => event.type === 'take-liquidity');
  const take = takes.find((event) => event.specId === mainTakeId) ?? takes[0];
  const anchor = take ? take.startedAt : bundle.meta.focusRange.from;
  const first = base.t[0]!;
  const last = base.t[base.length - 1]!;
  let start =
    window.start === 'day-open'
      ? tradingDayStart(tradingDayOf(anchor))
      : anchor - window.start.minutesBeforeTake * 60_000;
  start = Math.max(first + MIN_HISTORY_MS, Math.min(last - MIN_HISTORY_MS, start));
  let end = last;
  if (window.end === 'day-end') end = tradingDayStart(tradingDayOf(anchor)) + 86_400_000 - 1;
  else if (window.end !== 'data-end') {
    const deliver = truth.events.find((event) => event.type === 'deliver' && event.startedAt >= anchor);
    const planned = truth.annotations.find((annotation) => annotation.id === 'plan-target');
    const plannedEnd = planned?.geometry.type === 'level' ? planned.geometry.to : null;
    const settled = Math.max(take?.completedAt ?? anchor, deliver?.completedAt ?? 0, plannedEnd ?? 0);
    end = settled + window.end.minutesAfterSetup * 60_000;
  }
  end = Math.max(start + MIN_HISTORY_MS, Math.min(last, end));
  const startIndex = Math.max(1, Math.min(base.length - 2, indexAtTime(base, start - 1) + 1));
  const endIndex = Math.max(startIndex, Math.min(base.length - 1, indexAtTime(base, end)));
  return { startIndex, endIndex };
}

/** A generated market, ready to play its reference's window. */
export function marketFromScenario(
  index: number,
  ref: Extract<SimMarketRef, { type: 'scenario' }>,
  bundle: ScenarioBundle,
  fillModel: FillModelConfig,
  mainTakeId: string | null,
): Market {
  const base = bundle.bars.M1 ?? emptyColumns(0);
  const { startIndex, endIndex } = scenarioRange(bundle, mainTakeId, ref.window);
  return {
    index,
    ref,
    instrument: bundle.instrument,
    base,
    baseTimeframe: 'M1',
    baseMs: 60_000,
    bars: bundle.bars,
    atr: atr(base, 14),
    news: bundle.news.map(({ time, impact, title }) => ({ time, impact, title })),
    startIndex,
    endIndex,
    clock: scenarioClock,
    groundTruth: bundle.groundTruth,
    mainTakeId,
    fillModel,
  };
}

/** An imported dataset's range, ready to play: chart timeframes are aggregated from its base bars. */
export function marketFromBars(
  index: number,
  ref: Extract<SimMarketRef, { type: 'dataset' }>,
  instrument: InstrumentSpec,
  base: BarColumns,
  baseTimeframe: TimeframeId,
  fillModel: FillModelConfig,
): Market {
  const bars: TimeframeBars = { [baseTimeframe]: base };
  for (const timeframe of CHART_TIMEFRAMES)
    if (TIMEFRAMES[timeframe].rank < TIMEFRAMES[baseTimeframe].rank) bars[timeframe] = aggregate(base, timeframe);
  const first = indexAtTime(base, ref.start - 1) + 1;
  const last = indexAtTime(base, ref.end);
  return {
    index,
    ref,
    instrument,
    base,
    baseTimeframe,
    baseMs: TIMEFRAMES[baseTimeframe].durationMs ?? 60_000,
    bars,
    atr: atr(base, 14),
    news: [],
    startIndex: Math.max(1, Math.min(first, base.length - 1)),
    endIndex: Math.max(1, Math.min(last < 0 ? base.length - 1 : last, base.length - 1)),
    clock: exchangeClock,
    groundTruth: null,
    mainTakeId: null,
    fillModel,
  };
}

/** Close time of base bar `index`. */
export function closeTime(market: Market, index: number): UtcMs {
  return market.base.t[index]! + market.baseMs;
}

/** The last traded (bid) price once `revealed` base bars are out. */
export function priceAt(market: Market, revealed: number): number {
  return market.base.c[Math.max(0, revealed - 1)]!;
}

/**
 * The chart's bars once `revealed` base bars are out: completed bars of the timeframe, then the bar still forming,
 * aggregated from the revealed base bars inside it.
 */
/**
 * At most `max` bars of a live view, its first bar moving forward `step` bars at a time: a chart that appends bars
 * redraws in full only when the first bar moves, once every `step` bars.
 */
export interface ViewWindow {
  max: number;
  step: number;
}

/** First index of a window over `count` bars. */
export function windowStart(count: number, window: ViewWindow | undefined): number {
  if (!window || count <= window.max) return 0;
  return Math.ceil((count - window.max) / window.step) * window.step;
}

export function viewBars(market: Market, timeframe: TimeframeId, revealed: number, window?: ViewWindow): BarColumns {
  const source = market.bars[timeframe];
  if (!source || revealed <= 0) return emptyColumns(0);
  const lastBase = market.base.t[revealed - 1]!;
  const now = lastBase + market.baseMs;
  if (timeframe === market.baseTimeframe) return sliceColumns(source, windowStart(revealed, window), revealed);
  const duration = TIMEFRAMES[timeframe].durationMs ?? 86_400_000;
  const bucket = bucketStart(lastBase, timeframe);
  // Completed bars: every bar that opened before the forming bucket.
  const completed = indexAtTime(source, bucket - 1) + 1;
  const forming = bucket + duration > now || completed >= source.length || source.t[completed] !== bucket;
  const from = windowStart(completed + 1, window);
  if (!forming) return sliceColumns(source, from, completed + 1);
  const out = emptyColumns(completed + 1 - from);
  for (const key of ['t', 'o', 'h', 'l', 'c', 'v'] as const) out[key].set(source[key].subarray(from, completed), 0);
  let index = revealed - 1;
  while (index > 0 && market.base.t[index - 1]! >= bucket) index--;
  let high = -Infinity;
  let low = Infinity;
  let volume = 0;
  for (let i = index; i < revealed; i++) {
    high = Math.max(high, market.base.h[i]!);
    low = Math.min(low, market.base.l[i]!);
    volume += market.base.v[i]!;
  }
  const last = completed - from;
  out.t[last] = bucket;
  out.o[last] = market.base.o[index]!;
  out.h[last] = high;
  out.l[last] = low;
  out.c[last] = market.base.c[revealed - 1]!;
  out.v[last] = volume;
  return out;
}

function sliceColumns(columns: BarColumns, from: number, to: number): BarColumns {
  const length = Math.max(0, Math.min(to, columns.length) - from);
  const out = emptyColumns(length);
  for (const key of ['t', 'o', 'h', 'l', 'c', 'v'] as const)
    out[key].set(columns[key].subarray(from, from + length), 0);
  return out;
}

/**
 * Worst and best price for a position from its open to the end of base bar `lastIndex`: the bars that close after
 * `from` (a fill inside a bar is stamped with the bar's open, a market fill with the close of the bar before).
 */
export function excursion(
  market: Market,
  from: UtcMs,
  lastIndex: number,
  direction: Direction,
): { adverse: number; favourable: number } | null {
  let high = -Infinity;
  let low = Infinity;
  const last = Math.min(lastIndex, market.base.length - 1);
  for (let index = Math.max(0, indexAtTime(market.base, from)); index <= last; index++) {
    if (market.base.t[index]! + market.baseMs <= from) continue;
    high = Math.max(high, market.base.h[index]!);
    low = Math.min(low, market.base.l[index]!);
  }
  if (!Number.isFinite(high)) return null;
  return direction === 'long' ? { adverse: low, favourable: high } : { adverse: high, favourable: low };
}

export interface BarCosts {
  /** Ask minus bid, in price. */
  spread: number;
  /** Price a stop or market fill gives away. */
  slippage: number;
  spreadTicks: number;
  slippageTicks: number;
  inNews: boolean;
}

/** Spread and slippage at base bar `index`: wider in Asia, at the 17:00 rollover and around high-impact news. */
export function costsAt(market: Market, index: number): BarCosts {
  const model = market.fillModel;
  const time = market.base.t[Math.max(0, Math.min(index, market.base.length - 1))]!;
  const minute = market.clock.minuteOfDay(time);
  const window = model.newsWindowMinutes * 60_000;
  const inNews = market.news.some((item) => item.impact === 'high' && Math.abs(item.time - time) <= window);
  const rollover = minute >= 16 * 60 + 55 && minute < 17 * 60 + 10;
  const asia = minute >= 19 * 60 || minute < 2 * 60;
  const spreadTicks =
    (rollover ? model.spread.rolloverTicks : asia ? model.spread.asiaTicks : model.spread.baseTicks) *
    (inNews ? model.spread.newsMultiplier : 1);
  const atrTicks = market.atr[Math.max(0, Math.min(index, market.atr.length - 1))]! / market.instrument.tickSize;
  const slippageTicks = Math.round(
    (model.slippage.fixedTicks + model.slippage.atrFactor * atrTicks) * (inNews ? model.slippage.newsMultiplier : 1),
  );
  const tick = market.instrument.tickSize;
  return { spread: spreadTicks * tick, slippage: slippageTicks * tick, spreadTicks, slippageTicks, inNews };
}

/** High-impact releases within a window around a time. */
export function newsNear(market: Market, time: UtcMs, before: number, after: number, impacts: readonly NewsImpact[]) {
  return market.news.filter(
    (item) =>
      impacts.includes(item.impact) && item.time - before * 60_000 <= time && time <= item.time + after * 60_000,
  );
}
