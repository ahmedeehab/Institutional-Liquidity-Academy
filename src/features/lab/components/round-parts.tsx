'use client';

/**
 * Pieces every lab round uses: the chart, the two-column layout, replay controls and the scored result.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { Check, FastForward, Minus, Pause, Play, StepForward } from 'lucide-react';
import { ScenarioChart, type ChartMark, type ChartPick } from '@/components/charts/lazy-scenario-chart';
import { Button } from '@/components/ui/button';
import type { OverlayLayerId } from '@/engines/core';
import type { LabResponse, LabResult } from '@/engines/lab/types';
import { cn } from '@/lib/cn';
import type { Replay } from '../hooks/use-replay';
import type { PreparedRound } from '../lib/rounds';

/** What each lab shows while the learner works: never the answer's own annotations. */
export const WORK_LAYERS = {
  map: ['sessions'],
  classify: ['liquidity', 'structure', 'sessions'],
  draw: ['liquidity', 'pd-arrays', 'structure', 'sessions', 'events'],
  plan: ['liquidity', 'pd-arrays', 'structure', 'sessions', 'events'],
  grade: ['liquidity', 'pd-arrays', 'structure', 'patterns', 'sessions', 'events', 'notes'],
} as const satisfies Record<string, readonly OverlayLayerId[]>;

/** And once the answer is revealed. */
export const REVEAL_LAYERS = {
  map: ['liquidity', 'sessions'],
  classify: ['liquidity', 'structure', 'sessions', 'events'],
  draw: ['liquidity', 'pd-arrays', 'structure', 'sessions', 'events', 'delivery-path'],
  plan: ['liquidity', 'pd-arrays', 'structure', 'sessions', 'events', 'notes'],
  grade: ['liquidity', 'pd-arrays', 'structure', 'patterns', 'sessions', 'events', 'notes'],
} as const satisfies Record<string, readonly OverlayLayerId[]>;

export interface RoundProps {
  prepared: PreparedRound;
  /** `answer` while the learner works; `review` shows their response beside the market's answer. */
  mode: 'answer' | 'review';
  response?: LabResponse;
  result?: LabResult;
  onSubmit?: (response: LabResponse) => void;
  /** Move focus to the score when it appears (just after an answer), so it is read out and scrolled to. */
  focusResult?: boolean;
}

export function RoundChart({
  prepared,
  cursor,
  layers,
  label,
  masked = false,
  highlight,
  marks,
  onPick,
  span = 110,
  includePrices,
}: {
  prepared: PreparedRound;
  cursor: number;
  layers: readonly OverlayLayerId[];
  label: string;
  masked?: boolean;
  highlight?: readonly string[];
  marks?: readonly ChartMark[];
  onPick?: (pick: ChartPick) => void;
  /** Bars in view when the chart opens. */
  span?: number;
  /** Levels the price scale must include. */
  includePrices?: readonly number[];
}) {
  const { bundle, task } = prepared;
  const bars = bundle.bars[task.timeframe];
  if (!bars) return null;
  return (
    <ScenarioChart
      bars={bars}
      timeframe={task.timeframe}
      annotations={bundle.groundTruth.annotations}
      cursor={cursor}
      layers={layers}
      highlight={highlight}
      precision={task.precision}
      focusTime={task.focusTime}
      span={span}
      label={label}
      masked={masked}
      marks={marks}
      onPick={onPick}
      includePrices={includePrices}
      className="h-[20rem] md:h-[28rem]"
    />
  );
}

/** The chart beside the round's panel (stacked on phones). */
export function RoundLayout({ chart, panel, below }: { chart: ReactNode; panel: ReactNode; below?: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-2">
        {chart}
        {below}
      </div>
      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4">{panel}</div>
    </div>
  );
}

export function ReplayControls({ replay, label }: { replay: Replay; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <Button
        type="button"
        size="sm"
        variant={replay.done ? 'outline' : 'default'}
        onClick={replay.playing ? replay.pause : replay.play}
      >
        {replay.playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        {replay.playing ? 'Pause' : replay.done ? 'Replay' : 'Play'}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={replay.step} disabled={replay.done}>
        <StepForward aria-hidden /> Next bar
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={replay.showAll} disabled={replay.done}>
        <FastForward aria-hidden /> Show all
      </Button>
    </div>
  );
}

function tone(points: number, max: number) {
  if (max <= 0) return points < 0 ? 'text-destructive' : 'text-muted-foreground';
  if (points >= max) return 'text-success';
  return points > 0 ? 'text-warning' : 'text-destructive';
}

/** A round's score: the total, the one-line summary and each part with why it earned what it did. */
export function RoundResult({
  result,
  children,
  takeFocus = false,
}: {
  result: LabResult;
  children?: ReactNode;
  /** Focus the score on mount. */
  takeFocus?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) headingRef.current?.focus();
  }, [takeFocus]);
  return (
    <section aria-label="Round score" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-20 text-sm font-semibold outline-none">
          Score
        </h2>
        <p className="text-2xl font-semibold tabular-nums">
          {result.score}
          <span className="text-sm font-normal text-muted-foreground"> / 100</span>
        </p>
      </div>
      <p className="text-sm text-pretty" role="status">
        {result.summary}
      </p>
      <ul className="flex flex-col gap-2">
        {result.parts.map((part) => (
          <li key={part.id} className="flex gap-2 text-sm">
            {part.max > 0 && part.points >= part.max ? (
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            ) : (
              <Minus className={cn('mt-0.5 size-4 shrink-0', tone(part.points, part.max))} aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{part.label}</span>
                <span className={cn('tabular-nums', tone(part.points, part.max))}>
                  {part.max > 0 ? `${part.points} / ${part.max}` : part.points}
                </span>
              </div>
              <p className="text-muted-foreground">{part.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}

/** The round's submit button, at the foot of the panel. */
export function SubmitButton({ disabled, children, hint }: { disabled: boolean; children: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Button type="submit" disabled={disabled} className="w-full">
        {children}
      </Button>
      {hint && disabled ? <p className="text-center text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
