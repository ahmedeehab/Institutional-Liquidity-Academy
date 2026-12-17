'use client';

/**
 * The session's chart: the chosen timeframe's bars up to the clock (the last one still forming), the working order,
 * the position and its stop and targets as price lines, fills on their bars, and (on generated markets) the session
 * windows and, when asked, the liquidity resting at the time. Tapping the chart sets the price being picked.
 */

import { useMemo } from 'react';
import { ScenarioChart, type ChartPick } from '@/components/charts/lazy-scenario-chart';
import type { Annotation, OverlayLayerId, TimeframeId } from '@/engines/core';
import type { SimState } from '@/engines/execution/events';
import { closeTime, viewBars, type Market, type ViewWindow } from '@/engines/execution/market';
import { roundToTick } from '@/engines/execution/instrument';
import { fillMarkers, sessionMarks } from '../lib/chart';
import { clockLabel } from '../lib/format';

/**
 * The live chart keeps the newest 2,000 bars of its timeframe (33 hours of 1-minute bars), dropping the oldest 500 at
 * a time: every clock tick costs the chart work in proportion to the bars it holds, and the drop is the only full
 * redraw.
 */
const LIVE_WINDOW: ViewWindow = { max: 2_000, step: 500 };

export interface PickTarget {
  /** What the tap sets, e.g. "the stop". */
  label: string;
  apply: (price: number) => void;
}

const TIMEFRAME_NAMES: Record<TimeframeId, string> = {
  M1: '1-minute',
  M5: '5-minute',
  M15: '15-minute',
  H1: '1-hour',
  H4: '4-hour',
  D1: 'daily',
  W1: 'weekly',
  MN1: 'monthly',
};

export function SimChart({
  market,
  state,
  timeframe,
  pick,
  showLevels,
  className,
}: {
  market: Market;
  state: SimState;
  timeframe: TimeframeId;
  pick: PickTarget | null;
  showLevels: boolean;
  className?: string;
}) {
  const bars = useMemo(
    () => viewBars(market, timeframe, state.revealed, LIVE_WINDOW),
    [market, timeframe, state.revealed],
  );
  const now = closeTime(market, state.revealed - 1);
  const marks = useMemo(() => sessionMarks(state, market), [state, market]);
  const markers = useMemo(() => fillMarkers(state), [state]);
  const offset = useMemo(() => market.clock.offsetMs(closeTime(market, market.startIndex)), [market]);
  const annotations = useMemo<Annotation[]>(
    () =>
      market.groundTruth?.annotations.filter(
        (annotation) => annotation.kind === 'session' || (showLevels && annotation.kind === 'pool'),
      ) ?? [],
    [market, showLevels],
  );
  const layers = useMemo<OverlayLayerId[]>(() => (showLevels ? ['sessions', 'liquidity'] : ['sessions']), [showLevels]);
  const includePrices = useMemo(() => marks.filter((mark) => mark.tone !== 'ask').map((mark) => mark.price), [marks]);
  const onPick = useMemo(
    () => (pick ? (chartPick: ChartPick) => pick.apply(roundToTick(chartPick.price, market.instrument)) : undefined),
    [pick, market.instrument],
  );

  return (
    <ScenarioChart
      bars={bars}
      timeframe={timeframe}
      annotations={annotations}
      cursor={now}
      layers={layers}
      precision={market.instrument.pricePrecision}
      span={110}
      masked
      label={`${market.instrument.symbol} ${TIMEFRAME_NAMES[timeframe]} chart at ${clockLabel(market, now)}`}
      className={className}
      onPick={onPick}
      marks={marks}
      includePrices={includePrices}
      viewKey={`${market.index}|${timeframe}`}
      markers={markers}
      timeOffsetMs={offset}
      showLastValue
    />
  );
}
