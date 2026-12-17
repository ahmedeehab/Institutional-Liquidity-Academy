'use client';

/** Plan the trade: after the shift, place the entry, the stop and the target; then see how the plan played. */

import { useState, type FormEvent } from 'react';
import type { ChartMark } from '@/components/charts/lazy-scenario-chart';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TIMEFRAMES } from '@/engines/core';
import type { PlanTask } from '@/engines/lab/types';
import { cn } from '@/lib/cn';
import { useReplay } from '../hooks/use-replay';
import { chartLabel, formatPrice, parsePrice, roundPrice } from '../lib/format';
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

const LEVELS = ['entry', 'stop', 'target'] as const;
type Level = (typeof LEVELS)[number];
const LEVEL_LABELS: Record<Level, string> = { entry: 'Entry', stop: 'Stop', target: 'Target' };

const OUTCOME_TEXT = {
  target: 'Your plan reached its target first.',
  stop: 'Your plan was stopped out first.',
  'not filled': 'Price never came back to your entry.',
  open: 'Your plan was filled and still open at the end of the chart.',
} as const;

export function PlanRound({ prepared, mode, response, result, onSubmit, focusResult }: RoundProps) {
  const task = prepared.task as PlanTask;
  const barMs = TIMEFRAMES[task.timeframe].durationMs ?? 60_000;
  const replay = useReplay(task.cursor, task.revealTo, barMs, 90);
  const [text, setText] = useState<Record<Level, string>>(() =>
    response?.lab === 'plan'
      ? {
          entry: response.entry === null ? '' : formatPrice(response.entry, task.precision),
          stop: response.stop === null ? '' : formatPrice(response.stop, task.precision),
          target: response.target === null ? '' : formatPrice(response.target, task.precision),
        }
      : { entry: '', stop: '', target: '' },
  );
  const [active, setActive] = useState<Level>('entry');
  const review = mode === 'review' && result !== undefined;
  const long = task.direction === 'long';
  const values = {
    entry: parsePrice(text.entry),
    stop: parsePrice(text.stop),
    target: parsePrice(text.target),
  };
  const complete = values.entry !== null && values.stop !== null && values.target !== null;
  const sign = long ? 1 : -1;
  const ordered = complete && (values.entry! - values.stop!) * sign > 0 && (values.target! - values.entry!) * sign > 0;
  const reward = ordered ? Math.abs(values.target! - values.entry!) / Math.abs(values.entry! - values.stop!) : null;
  const symbol = prepared.bundle.instrument.symbol;
  const cursor = review ? replay.at : task.cursor;

  const place = (price: number) => {
    setText((value) => ({ ...value, [active]: formatPrice(roundPrice(price, task.precision), task.precision) }));
    setActive((level) => LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]!);
  };

  const marks: ChartMark[] = LEVELS.flatMap((level) => {
    const price = values[level];
    return price === null ? [] : [{ id: `plan-${level}`, price, label: `Your ${level}`, tone: level }];
  });
  if (review)
    marks.push(
      { id: 'model-entry', price: task.answer.entry, label: 'Model entry', tone: 'answer' },
      { id: 'model-stop', price: task.answer.stop, label: 'Model stop', tone: 'answer' },
      { id: 'model-target', price: task.answer.target, label: 'Model target', tone: 'answer' },
    );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (complete) onSubmit?.({ lab: 'plan', entry: values.entry, stop: values.stop, target: values.target });
  };

  return (
    <RoundLayout
      chart={
        <RoundChart
          prepared={prepared}
          cursor={cursor}
          layers={review ? REVEAL_LAYERS.plan : WORK_LAYERS.plan}
          masked={!review}
          highlight={review ? result.highlight : undefined}
          marks={marks}
          onPick={mode === 'answer' ? (pick) => place(pick.price) : undefined}
          // Resting pools and the entry's array stay in view; the model's own levels only once revealed.
          includePrices={[
            ...task.targets.filter((pool) => review || pool.id !== 'plan-target').map((pool) => pool.price),
            ...(review || task.zone.id !== 'plan-entry' ? [task.zone.top, task.zone.bottom] : []),
            ...marks.map((mark) => mark.price),
          ]}
          label={chartLabel(
            symbol,
            task,
            cursor,
            review
              ? 'Your levels and the model’s are drawn on the chart. Play the replay to see how the trade went.'
              : `Tap the chart to place the ${active}.`,
          )}
        />
      }
      below={review ? <ReplayControls replay={replay} label="Replay the trade" /> : undefined}
      panel={
        review ? (
          <RoundResult result={result} takeFocus={focusResult}>
            {result.feedback.lab === 'plan' && (
              <div className="flex flex-col gap-1 text-sm">
                <p>
                  {OUTCOME_TEXT[result.feedback.outcome]}{' '}
                  <span className="text-muted-foreground">(How a plan plays out is not scored.)</span>
                </p>
                {result.score >= 85 && (
                  <p className="text-muted-foreground">
                    The model: entry {formatPrice(task.answer.entry, task.precision)}, stop{' '}
                    {formatPrice(task.answer.stop, task.precision)}, target{' '}
                    {formatPrice(task.answer.target, task.precision)} ({result.feedback.modelReward.toFixed(1)} R).
                  </p>
                )}
              </div>
            )}
          </RoundResult>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Your plan">
            <p className="text-sm text-pretty">
              The shift is {long ? 'up' : 'down'}: plan a <strong>{task.direction}</strong>. Place the entry where price
              should come back to, the stop where the setup is wrong, and the target at liquidity.
            </p>
            <div className="flex flex-col gap-1.5">
              <span id="lab-plan-tap" className="text-xs font-medium text-muted-foreground">
                A tap on the chart places the
              </span>
              <ToggleGroup
                type="single"
                variant="outline"
                value={active}
                onValueChange={(value) => {
                  if (value) setActive(value as Level);
                }}
                aria-labelledby="lab-plan-tap"
                className="w-full"
              >
                {LEVELS.map((level) => (
                  <ToggleGroupItem key={level} value={level} variant="outline" className="flex-1">
                    {LEVEL_LABELS[level]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {LEVELS.map((level) => (
              <div key={level} className="flex flex-col gap-1.5">
                <Label htmlFor={`lab-plan-${level}`}>{LEVEL_LABELS[level]}</Label>
                <Input
                  id={`lab-plan-${level}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={text[level]}
                  onFocus={() => setActive(level)}
                  onChange={(event) => setText((value) => ({ ...value, [level]: event.target.value }))}
                  aria-invalid={text[level] !== '' && values[level] === null}
                  className={cn(active === level && 'border-primary')}
                />
              </div>
            ))}
            <p className="text-sm tabular-nums" aria-live="polite">
              {!complete
                ? `Last price ${formatPrice(task.lastClose, task.precision)}.`
                : reward !== null
                  ? `Reward ${reward.toFixed(1)} R.`
                  : `For a ${task.direction}, the stop goes ${long ? 'below' : 'above'} the entry and the target ${long ? 'above' : 'below'} it.`}
            </p>
            <SubmitButton disabled={!complete} hint="Place all three levels.">
              Check my plan
            </SubmitButton>
          </form>
        )
      }
    />
  );
}
