'use client';

/** Map the liquidity: mark every resting pool before the take, by tapping the chart or typing prices. */

import { useState, type FormEvent } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import type { ChartMark } from '@/components/charts/lazy-scenario-chart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TIMEFRAMES } from '@/engines/core';
import type { MapTask } from '@/engines/lab/types';
import { chartLabel, formatPrice, parsePrice, poolText, roundPrice } from '../lib/format';
import {
  REVEAL_LAYERS,
  RoundChart,
  RoundLayout,
  RoundResult,
  SubmitButton,
  WORK_LAYERS,
  type RoundProps,
} from './round-parts';

const MAX_MARKS = 12;

export function MapRound({ prepared, mode, response, result, onSubmit, focusResult }: RoundProps) {
  const task = prepared.task as MapTask;
  const [levels, setLevels] = useState<number[]>(() => (response?.lab === 'map' ? response.levels : []));
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const review = mode === 'review' && result?.feedback.lab === 'map';
  const extra = new Set(result?.feedback.lab === 'map' ? result.feedback.extra : []);

  const add = (price: number) => {
    const rounded = roundPrice(price, task.precision);
    if (levels.length >= MAX_MARKS) {
      setError(`A map holds up to ${MAX_MARKS} marks: remove one first.`);
      return;
    }
    if (levels.includes(rounded)) return;
    setLevels((value) => [...value, rounded].sort((a, b) => b - a));
    setError(null);
  };

  const addTyped = () => {
    const price = parsePrice(text);
    if (price === null) {
      setError('Type a price, like 1.08520.');
      return;
    }
    add(price);
    setText('');
  };

  const marks: ChartMark[] = levels.map((price, index) => ({
    id: `mark-${index}`,
    price,
    label: review ? (extra.has(price) ? 'no pool' : 'found') : `mark ${index + 1}`,
    tone: review ? (extra.has(price) ? 'wrong' : 'right') : 'mark',
  }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (levels.length > 0) onSubmit?.({ lab: 'map', levels });
  };

  const byId = new Map(task.pools.map((pool) => [pool.id, pool]));
  const symbol = prepared.bundle.instrument.symbol;
  // Open on the map's whole window: every pool it asks for formed in view.
  const span = Math.ceil((task.cursor - task.viewFrom) / (TIMEFRAMES[task.timeframe].durationMs ?? 60_000)) + 8;

  return (
    <RoundLayout
      chart={
        <RoundChart
          prepared={prepared}
          cursor={task.cursor}
          layers={review ? REVEAL_LAYERS.map : WORK_LAYERS.map}
          highlight={review ? task.pools.map((pool) => pool.id) : undefined}
          marks={marks}
          span={span}
          includePrices={review ? task.pools.map((pool) => pool.price) : undefined}
          onPick={mode === 'answer' ? (pick) => add(pick.price) : undefined}
          label={chartLabel(
            symbol,
            task,
            task.cursor,
            review
              ? `The resting pools are drawn on the chart beside your ${levels.length} marks.`
              : `Tap the chart to mark a level. ${levels.length} marked.`,
          )}
        />
      }
      panel={
        review && result?.feedback.lab === 'map' ? (
          <RoundResult result={result} takeFocus={focusResult}>
            <PoolList
              title="On your map"
              icon="found"
              items={result.feedback.found.map((id) => byId.get(id)!)}
              keyIds={task.keyPoolIds}
              precision={task.precision}
            />
            <PoolList
              title="Missed"
              icon="missed"
              items={result.feedback.missed.map((id) => byId.get(id)!)}
              keyIds={task.keyPoolIds}
              precision={task.precision}
            />
            {result.feedback.extra.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Marks away from any pool:{' '}
                {result.feedback.extra.map((price) => formatPrice(price, task.precision)).join(', ')}.
              </p>
            )}
          </RoundResult>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Your map">
            <p className="text-sm text-pretty">
              Mark every level where stops rest before the next move: the highs and lows price has left behind, equal
              ones above all. Tap the chart, or type a price.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lab-map-price">Price</Label>
              <div className="flex gap-2">
                <Input
                  id="lab-map-price"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={formatPrice(task.lastClose, task.precision)}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addTyped();
                    }
                  }}
                  aria-invalid={error !== null}
                  aria-describedby={error ? 'lab-map-error' : undefined}
                />
                <Button type="button" variant="outline" onClick={addTyped}>
                  <Plus aria-hidden /> Mark
                </Button>
              </div>
              {error && (
                <p id="lab-map-error" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold">
                Your marks <span className="font-normal text-muted-foreground">({levels.length})</span>
              </h2>
              {levels.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No marks yet. Last price: {formatPrice(task.lastClose, task.precision)}.
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {levels.map((price, index) => (
                    <li key={price} className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5">
                      <span className="text-sm tabular-nums">
                        {formatPrice(price, task.precision)}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {price > task.lastClose ? 'above price' : 'below price'}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove mark ${index + 1} at ${formatPrice(price, task.precision)}`}
                        onClick={() => setLevels((value) => value.filter((item) => item !== price))}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <SubmitButton disabled={levels.length === 0} hint="Mark at least one level.">
              Check my map
            </SubmitButton>
          </form>
        )
      }
    />
  );
}

function PoolList({
  title,
  icon,
  items,
  keyIds,
  precision,
}: {
  title: string;
  icon: 'found' | 'missed';
  items: MapTask['pools'];
  keyIds: string[];
  precision: number;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="flex flex-col gap-1">
        {items.map((pool) => (
          <li key={pool.id} className="flex items-start gap-2 text-sm">
            {icon === 'found' ? (
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            ) : (
              <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            )}
            <span className="min-w-0 flex-1">{poolText(pool, precision)}</span>
            {keyIds.includes(pool.id) && <Badge variant="secondary">key</Badge>}
          </li>
        ))}
      </ul>
    </div>
  );
}
