'use client';

/** Read the take: replay the move into a pool, then classify it and name the pool it ran. */

import { useState, type FormEvent } from 'react';
import { CLASS_LABELS } from '@/config/labels';
import { RadioGroup, RadioGroupItem } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import { TIMEFRAMES, type LiquidityClass, type Rulebook } from '@/engines/core';
import type { ClassifyTask } from '@/engines/lab/types';
import { useReplay } from '../hooks/use-replay';
import { CLASS_OPTIONS, chartLabel, classDefinitions, poolText } from '../lib/format';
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

export function ClassifyRound({
  prepared,
  mode,
  response,
  result,
  onSubmit,
  focusResult,
  rulebook,
}: RoundProps & { rulebook: Rulebook }) {
  const task = prepared.task as ClassifyTask;
  const barMs = TIMEFRAMES[task.timeframe].durationMs ?? 60_000;
  const replay = useReplay(mode === 'review' ? task.replayTo : task.cursor, task.replayTo, barMs, 260);
  const [cls, setCls] = useState<LiquidityClass | null>(() => (response?.lab === 'classify' ? response.cls : null));
  const [poolId, setPoolId] = useState<string | null>(() => (response?.lab === 'classify' ? response.poolId : null));
  const review = mode === 'review' && result !== undefined;
  const definitions = classDefinitions(rulebook);
  const needsPool = task.options.length > 0;
  const ready = replay.done && cls !== null && (!needsPool || poolId !== null);
  const symbol = prepared.bundle.instrument.symbol;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) onSubmit?.({ lab: 'classify', cls, poolId: needsPool ? poolId : null });
  };

  const chosenPool = task.options.find((pool) => pool.id === poolId);

  return (
    <RoundLayout
      chart={
        <RoundChart
          prepared={prepared}
          cursor={review ? task.replayTo : replay.at}
          layers={review ? REVEAL_LAYERS.classify : WORK_LAYERS.classify}
          masked={!review}
          highlight={review ? result.highlight : poolId ? [poolId] : undefined}
          includePrices={task.options.map((pool) => pool.price)}
          label={chartLabel(
            symbol,
            task,
            review ? task.replayTo : replay.at,
            review ? 'The take is labelled on the chart.' : 'Play the replay to watch price take a pool.',
          )}
        />
      }
      below={mode === 'answer' ? <ReplayControls replay={replay} label="Replay the take" /> : undefined}
      panel={
        review ? (
          <RoundResult result={result} takeFocus={focusResult}>
            {response?.lab === 'classify' && (
              <p className="text-sm text-muted-foreground">
                You said: {response.cls ? CLASS_LABELS[response.cls].toLowerCase() : 'nothing'}
                {chosenPool ? `, of the ${chosenPool.name}` : ''}.
              </p>
            )}
          </RoundResult>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Your reading">
            <p className="text-sm text-pretty">
              Play the replay: price runs a pool. Then say what kind of take it was
              {needsPool ? ' and which pool it ran' : ''}.
            </p>
            <fieldset disabled={!replay.done} className="flex min-w-0 flex-col gap-4 disabled:opacity-60">
              <div className="flex flex-col gap-2">
                <span id="lab-classify-class" className="text-sm font-semibold">
                  What was the take?
                </span>
                <RadioGroup
                  value={cls ?? ''}
                  onValueChange={(value) => setCls(value as LiquidityClass)}
                  aria-labelledby="lab-classify-class"
                  className="gap-2"
                >
                  {CLASS_OPTIONS.map((option) => (
                    <div key={option.id} className="flex items-start gap-2">
                      <RadioGroupItem id={`lab-class-${option.id}`} value={option.id} className="mt-0.5" />
                      <Label
                        htmlFor={`lab-class-${option.id}`}
                        className="flex flex-col items-start gap-0.5 font-normal"
                      >
                        <span className="font-medium">{option.label}</span>
                        <span className="text-xs text-muted-foreground">{definitions[option.id]}</span>
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
              {needsPool && (
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold" id="lab-classify-pool">
                    Which pool did it take?
                  </span>
                  <RadioGroup
                    value={poolId ?? ''}
                    onValueChange={setPoolId}
                    aria-labelledby="lab-classify-pool"
                    className="gap-2"
                  >
                    {task.options.map((pool) => (
                      <div key={pool.id} className="flex items-center gap-2">
                        <RadioGroupItem id={`lab-pool-${pool.id}`} value={pool.id} />
                        <Label htmlFor={`lab-pool-${pool.id}`} className="font-normal">
                          {poolText(pool, task.precision)}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
              )}
            </fieldset>
            <SubmitButton
              disabled={!ready}
              hint={
                replay.done ? (needsPool ? 'Choose a class and a pool.' : 'Choose a class.') : 'Play the take first.'
              }
            >
              Check my reading
            </SubmitButton>
          </form>
        )
      }
    />
  );
}
