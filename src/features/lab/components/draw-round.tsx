'use client';

/** Call the draw: after the shift, choose the pool price is delivered to next; then watch it play out. */

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import { TIMEFRAMES } from '@/engines/core';
import type { DrawTask } from '@/engines/lab/types';
import { useReplay } from '../hooks/use-replay';
import { chartLabel, formatPrice } from '../lib/format';
import {
  REVEAL_LAYERS,
  ReplayControls,
  RoundChart,
  RoundLayout,
  RoundResult,
  SubmitButton,
  WORK_LAYERS,
  type RoundProps,
} from './round-parts';

export function DrawRound({ prepared, mode, response, result, onSubmit, focusResult }: RoundProps) {
  const task = prepared.task as DrawTask;
  const barMs = TIMEFRAMES[task.timeframe].durationMs ?? 60_000;
  const replay = useReplay(task.cursor, task.revealTo, barMs, 120);
  const [poolId, setPoolId] = useState<string | null>(() => (response?.lab === 'draw' ? response.poolId : null));
  const review = mode === 'review' && result !== undefined;
  const symbol = prepared.bundle.instrument.symbol;
  const cursor = review ? replay.at : task.cursor;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (poolId) onSubmit?.({ lab: 'draw', poolId });
  };

  const above = task.options.filter((pool) => pool.price > task.lastClose);
  const below = task.options.filter((pool) => pool.price <= task.lastClose);
  const option = (pool: DrawTask['options'][number]) => (
    <div key={pool.id} className="flex items-center gap-2">
      <RadioGroupItem id={`lab-draw-${pool.id}`} value={pool.id} disabled={review} />
      <Label htmlFor={`lab-draw-${pool.id}`} className="flex flex-col items-start gap-0.5 font-normal">
        <span>
          {pool.name.charAt(0).toUpperCase()}
          {pool.name.slice(1)}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatPrice(pool.price, task.precision)}
          {pool.taken ? ' · just taken' : ''}
          {review && pool.id === task.answer.poolId ? ' · the draw' : ''}
        </span>
      </Label>
    </div>
  );

  return (
    <RoundLayout
      chart={
        <RoundChart
          prepared={prepared}
          cursor={cursor}
          layers={review ? REVEAL_LAYERS.draw : WORK_LAYERS.draw}
          masked={!review}
          highlight={review ? result.highlight : poolId ? [poolId] : undefined}
          includePrices={task.options.map((pool) => pool.price)}
          label={chartLabel(
            symbol,
            task,
            cursor,
            review ? 'Play the replay to watch the delivery.' : 'The shift has just printed.',
          )}
        />
      }
      below={review ? <ReplayControls replay={replay} label="Replay the delivery" /> : undefined}
      panel={
        review ? (
          <RoundResult result={result} takeFocus={focusResult} />
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Your call">
            <p className="text-sm text-pretty">
              Price has taken liquidity and shifted. Where is it drawn next? Choose the pool it delivers to.
            </p>
            <RadioGroup
              value={poolId ?? ''}
              onValueChange={setPoolId}
              aria-label="Where is price drawn next?"
              className="gap-3"
            >
              {above.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <ArrowUp className="size-3.5" aria-hidden /> Above price
                  </span>
                  {above.map(option)}
                </div>
              )}
              {below.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <ArrowDown className="size-3.5" aria-hidden /> Below price
                  </span>
                  {below.map(option)}
                </div>
              )}
            </RadioGroup>
            <SubmitButton disabled={poolId === null} hint="Choose a pool.">
              Call the draw
            </SubmitButton>
          </form>
        )
      }
    />
  );
}
