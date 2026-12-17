'use client';

/**
 * One trade in review: its market with everything the scenario engineered now shown (the ground truth), the trade's
 * own levels and fills beside the model's plan, the process checks with their reasons, and the key moments in order.
 */

import { useMemo, useState } from 'react';
import { CircleCheck, CircleHelp, CircleMinus, CircleX } from 'lucide-react';
import { ScenarioChart, type ChartMark, type ChartMarker } from '@/components/charts/lazy-scenario-chart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { OverlayLayerId, TimeframeId } from '@/engines/core';
import { COMPONENT_LABELS, QUADRANT_INFO, MISTAKE_LABELS } from '@/engines/evaluation/debrief';
import type { ProcessCheck, SetupOpportunity, TradeEvaluation } from '@/engines/evaluation/types';
import { closeTime, type Market } from '@/engines/execution/market';
import type { ClosedTrade } from '@/engines/execution/types';
import { cn } from '@/lib/cn';
import { clockTime, formatMoney, formatQuantity, formatR } from '../lib/format';

const TRUTH_LAYERS: OverlayLayerId[] = [
  'liquidity',
  'pd-arrays',
  'structure',
  'patterns',
  'sessions',
  'events',
  'notes',
  'delivery-path',
];

const RESULT_ICONS: Record<ProcessCheck['result'], typeof CircleCheck> = {
  pass: CircleCheck,
  partial: CircleMinus,
  fail: CircleX,
  unknown: CircleHelp,
};

const RESULT_LABELS: Record<ProcessCheck['result'], string> = {
  pass: 'Pass',
  partial: 'Partly',
  fail: 'Miss',
  unknown: 'Not judged',
};

export function TradeReview({
  trade,
  evaluation,
  market,
  index,
}: {
  trade: ClosedTrade;
  evaluation: TradeEvaluation;
  market: Market | null;
  index: number;
}) {
  const [truth, setTruth] = useState(true);
  const precision = market?.instrument.pricePrecision ?? 5;
  const price = (value: number) => value.toFixed(precision);
  const timeframe: TimeframeId = market && market.baseTimeframe !== 'M1' ? market.baseTimeframe : 'M5';
  const bars = market?.bars[timeframe] ?? null;

  const marks = useMemo<ChartMark[]>(() => {
    const items: ChartMark[] = [
      { id: 'entry', price: trade.averageEntry, label: 'Your entry', tone: 'entry' },
      { id: 'stop', price: trade.initialStop, label: 'Your stop', tone: 'stop' },
      ...trade.targets.map((target, number): ChartMark => ({
        id: `target-${number}`,
        price: target,
        label: `Your TP${number + 1}`,
        tone: 'target',
      })),
    ];
    if (trade.finalStop !== trade.initialStop)
      items.push({ id: 'final-stop', price: trade.finalStop, label: 'Stop moved to', tone: 'stop' });
    return items;
  }, [trade]);
  const markers = useMemo<ChartMarker[]>(
    () =>
      [...trade.entries, ...trade.exits].map((fill) => ({
        id: fill.id,
        time: fill.time,
        side: fill.side,
        text: fill.role === 'entry' ? 'In' : 'Out',
      })),
    [trade],
  );
  const annotations = useMemo(
    () =>
      truth
        ? (market?.groundTruth?.annotations ?? [])
        : (market?.groundTruth?.annotations.filter((annotation) => annotation.kind === 'session') ?? []),
    [market, truth],
  );
  const offset = market ? market.clock.offsetMs(closeTime(market, market.startIndex)) : undefined;

  return (
    <article aria-labelledby={`trade-${trade.id}`} className="flex flex-col gap-4 rounded-xl border p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`trade-${trade.id}`} className="font-semibold">
          Trade {index + 1}: {trade.direction === 'long' ? 'long' : 'short'} {trade.instrument}{' '}
          <span className={trade.rMultiple >= 0 ? 'text-bull' : 'text-bear'}>{formatR(trade.rMultiple)}</span>
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={evaluation.quadrant.startsWith('good') ? 'default' : 'outline'}>
            {QUADRANT_INFO[evaluation.quadrant].title}
          </Badge>
          {evaluation.process.checks.length > 0 && (
            <Badge variant="secondary">Process {evaluation.process.total}/100</Badge>
          )}
        </div>
      </header>
      <p className="text-sm text-muted-foreground">{QUADRANT_INFO[evaluation.quadrant].note}</p>

      {market && bars ? (
        <div className="flex flex-col gap-2">
          <ScenarioChart
            bars={bars}
            timeframe={timeframe}
            annotations={annotations}
            cursor={null}
            layers={truth ? TRUTH_LAYERS : ['sessions']}
            precision={precision}
            focusTime={trade.openedAt}
            span={150}
            label={`The trade on the ${timeframe} chart with ${truth ? 'the market’s ground truth' : 'its own levels'}`}
            marks={marks}
            includePrices={marks.map((mark) => mark.price)}
            markers={markers}
            timeOffsetMs={offset}
          />
          {market.groundTruth && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start"
              aria-pressed={truth}
              onClick={() => setTruth((value) => !value)}
            >
              {truth ? 'Hide the ground truth' : 'Show the ground truth'}
            </Button>
          )}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          This trade’s market could not be loaded again, so its chart and setup cannot be shown.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Entry</dt>
          <dd className="font-mono tabular-nums">
            {price(trade.averageEntry)}
            {market && (
              <span className="ml-1 font-sans text-xs text-muted-foreground">{clockTime(market, trade.openedAt)}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Exit</dt>
          <dd className="font-mono tabular-nums">
            {price(trade.averageExit)}
            {market && (
              <span className="ml-1 font-sans text-xs text-muted-foreground">{clockTime(market, trade.closedAt)}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Size and result</dt>
          <dd className="tabular-nums">
            {formatQuantity(trade.quantity)} · {formatMoney(trade.netPnl, 'USD', true)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Excursions</dt>
          <dd className="tabular-nums">
            worst −{trade.maeR.toFixed(2)} R · best +{trade.mfeR.toFixed(2)} R
          </dd>
        </div>
      </dl>
      {trade.note && <p className="text-sm">Plan: “{trade.note}”</p>}

      {evaluation.process.checks.length > 0 && (
        <section aria-label="Process checks" className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold">Process</h4>
          <ul className="flex flex-col gap-2">
            {evaluation.process.checks.map((check) => {
              const Icon = RESULT_ICONS[check.result];
              return (
                <li key={check.component} className="flex gap-2 text-sm">
                  <Icon
                    aria-hidden
                    className={cn(
                      'mt-0.5 size-4 shrink-0',
                      check.result === 'pass' && 'text-bull',
                      check.result === 'partial' && 'text-amber-600 dark:text-amber-400',
                      check.result === 'fail' && 'text-bear',
                      check.result === 'unknown' && 'text-muted-foreground',
                    )}
                  />
                  <span>
                    <span className="font-medium">
                      {COMPONENT_LABELS[check.component]}{' '}
                      <span className="sr-only">({RESULT_LABELS[check.result]})</span>
                    </span>
                    <span className="text-xs text-muted-foreground"> · weight {check.weight}</span>
                    <br />
                    {check.reason}
                  </span>
                </li>
              );
            })}
          </ul>
          {evaluation.mistakes.length > 0 && (
            <p className="text-sm text-muted-foreground">
              To work on: {evaluation.mistakes.map((tag) => MISTAKE_LABELS[tag]).join(', ')}.
            </p>
          )}
        </section>
      )}

      {evaluation.keyMoments.length > 0 && market && (
        <section aria-label="Key moments" className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold">Key moments</h4>
          <ol className="flex flex-col gap-1.5">
            {evaluation.keyMoments.map((moment) => (
              <li key={`${moment.kind}-${moment.time}-${moment.label}`} className="flex gap-2 text-sm">
                <span className="w-11 shrink-0 font-mono text-xs leading-5 text-muted-foreground tabular-nums">
                  {clockTime(market, moment.time)}
                </span>
                <span className={moment.kind === 'trade' ? 'font-medium' : undefined}>{moment.label}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}

/** A market's setup on its chart with the ground truth: the model's entry, stop and target, around its entry. */
export function SetupChart({ market, opportunity }: { market: Market; opportunity: SetupOpportunity }) {
  const timeframe: TimeframeId = market.baseTimeframe !== 'M1' ? market.baseTimeframe : 'M5';
  const bars = market.bars[timeframe];
  const marks = useMemo<ChartMark[]>(
    () => [
      { id: 'model-entry', price: opportunity.entry, label: 'Model entry', tone: 'answer' },
      { id: 'model-stop', price: opportunity.stop, label: 'Model stop', tone: 'stop' },
      { id: 'model-target', price: opportunity.target, label: 'Model target', tone: 'target' },
    ],
    [opportunity],
  );
  if (!bars) return null;
  return (
    <ScenarioChart
      bars={bars}
      timeframe={timeframe}
      annotations={market.groundTruth?.annotations ?? []}
      cursor={null}
      layers={TRUTH_LAYERS}
      precision={market.instrument.pricePrecision}
      focusTime={opportunity.at}
      span={150}
      label={`Market ${opportunity.market + 1}'s setup on the ${timeframe} chart with its ground truth`}
      marks={marks}
      includePrices={marks.map((mark) => mark.price)}
      timeOffsetMs={market.clock.offsetMs(closeTime(market, market.startIndex))}
    />
  );
}
