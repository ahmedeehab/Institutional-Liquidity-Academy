'use client';

/**
 * Multi-timeframe stack: the concept's multi-timeframe example shown on three timeframes at once, from
 * context down to trigger, with one shared cursor so a step reveals the same moment on every chart.
 */

import { useMemo, useState } from 'react';
import { ScenarioChart } from '@/components/charts/lazy-scenario-chart';
import { TimeframeChip } from '@/components/domain/chips';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { MTF_ROLE_LABELS } from '@/config/labels';
import { TIMEFRAMES, TIMEFRAME_IDS, type TimeframeId } from '@/engines/core';
import type { ExampleSlot, MtfRole } from '@/engines/content';
import type { ScenarioRecipe } from '@/engines/scenario';
import type { ScenarioInputs } from '@/engines/scenario/examples';
import { useScenario } from '@/components/charts/use-scenario';

export interface MtfStackProps {
  conceptTitle: string;
  recipe: ScenarioRecipe;
  slot: ExampleSlot;
  roles: Partial<Record<TimeframeId, MtfRole>>;
  mainTakeId: string | null;
  inputs: ScenarioInputs;
}

const SPANS: Partial<Record<TimeframeId, number>> = { D1: 60, H4: 90, H1: 120, M15: 140, M5: 160, M1: 180 };

export function MtfStack({ conceptTitle, recipe, slot, roles, mainTakeId, inputs }: MtfStackProps) {
  const ordered = useMemo(
    () => [...new Set(slot.timeframes)].sort((a, b) => TIMEFRAME_IDS.indexOf(a) - TIMEFRAME_IDS.indexOf(b)),
    [slot.timeframes],
  );
  const [hidden, setHidden] = useState<TimeframeId[]>([]);
  const [atTake, setAtTake] = useState(false);
  const cell = useMemo(
    () => ({ recipe, condition: slot.condition, archetype: slot.archetype, seed: slot.seeds[0] ?? 1 }),
    [recipe, slot],
  );
  const state = useScenario(cell, inputs);
  const bundle = state.bundle;
  const take =
    bundle?.groundTruth.events.find((event) => event.specId === mainTakeId) ??
    bundle?.groundTruth.events.find((event) => event.type === 'take-liquidity');
  const cursor = atTake && take ? take.completedAt : null;

  return (
    <section aria-labelledby="mtf-stack" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="mtf-stack" className="mr-auto text-base font-semibold">
          One setup, three timeframes
        </h2>
        <div className="flex gap-1" role="group" aria-label="Timeframes shown">
          {ordered.map((tf) => (
            <TimeframeChip
              key={tf}
              timeframe={tf}
              active={!hidden.includes(tf)}
              onSelect={(value) =>
                setHidden((list) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]))
              }
            />
          ))}
        </div>
        <Button
          size="sm"
          variant={atTake ? 'default' : 'outline'}
          onClick={() => setAtTake((value) => !value)}
          aria-pressed={atTake}
        >
          {atTake ? 'Show the outcome' : 'Stop at the take'}
        </Button>
      </div>
      <div className="flex flex-col gap-3">
        {ordered
          .filter((tf) => !hidden.includes(tf))
          .map((tf) => {
            const bars = bundle?.bars[tf];
            return (
              <figure key={tf} className="flex flex-col gap-1">
                <figcaption className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="numeric font-semibold text-foreground">{TIMEFRAMES[tf].label}</span>
                  {roles[tf] && <span>{MTF_ROLE_LABELS[roles[tf]]}</span>}
                </figcaption>
                {bars ? (
                  <ScenarioChart
                    bars={bars}
                    timeframe={tf}
                    annotations={bundle?.groundTruth.annotations ?? []}
                    cursor={cursor}
                    layers={['liquidity', 'pd-arrays', 'structure', 'patterns', 'sessions', 'events']}
                    precision={bundle?.instrument.pricePrecision ?? 5}
                    focusTime={take?.completedAt ?? null}
                    span={SPANS[tf] ?? 120}
                    className="h-56 md:h-64"
                    label={`${conceptTitle} on the ${TIMEFRAMES[tf].label} chart`}
                  />
                ) : (
                  <Skeleton className="h-56 w-full rounded-lg md:h-64" />
                )}
              </figure>
            );
          })}
      </div>
    </section>
  );
}
