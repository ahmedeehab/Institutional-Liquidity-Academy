'use client';

/**
 * The example viewer (Blueprint §5, examples tab): any archetype × market condition cell of a concept,
 * generated on demand from the concept's recipe. The nine curated slots open on their authored
 * condition and seed; every other cell gets a deterministic seed, so a link always shows the same chart.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Dices, Eye, Layers, Pause, Play, RotateCcw } from 'lucide-react';
import { ScenarioChart } from '@/components/charts/lazy-scenario-chart';
import { AddToPlaybook } from '@/components/domain/add-to-playbook';
import { TimeframeChip } from '@/components/domain/chips';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { Switch } from '@/components/ui/controls';
import { ARCHETYPE_LABELS, CONDITION_LABELS } from '@/config/labels';
import {
  EXAMPLE_ARCHETYPES,
  MARKET_CONDITIONS,
  TIMEFRAMES,
  type ExampleArchetype,
  type MarketCondition,
  type OverlayLayerId,
  type TimeframeId,
} from '@/engines/core';
import type { ExampleSlot } from '@/engines/content';
import type { GradingRubric, ModelGrading } from '@/engines/grading';
import type { ScenarioRecipe } from '@/engines/scenario';
import type { ScenarioInputs } from '@/engines/scenario/examples';
import { hashString } from '@/engines/scenario/prng';
import { GENERATOR_VERSION } from '@/engines/scenario/version';
import { mirrorLabel } from '@/engines/scenario/transform';
import { cn } from '@/lib/cn';
import { useScenario } from '@/components/charts/use-scenario';
import { JournalIdeaButton } from './journal-idea-button';

const LAYER_LABELS: Partial<Record<OverlayLayerId, string>> = {
  liquidity: 'Liquidity pools',
  'pd-arrays': 'PD arrays',
  structure: 'Structure',
  patterns: 'Patterns',
  sessions: 'Sessions',
  events: 'Events',
  notes: 'Trade plan',
  'delivery-path': 'Delivery path',
};
const DEFAULT_LAYERS: OverlayLayerId[] = [
  'liquidity',
  'pd-arrays',
  'structure',
  'patterns',
  'sessions',
  'events',
  'notes',
  'delivery-path',
];
// The grader loads with the scorecard, only on pages that grade their examples (A+ models).
const SetupScorecard = dynamic(() => import('./setup-scorecard').then((module) => module.SetupScorecard), {
  ssr: false,
  loading: () => <Skeleton className="h-12 w-full rounded-lg" />,
});

const NY_DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/New_York',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export interface ExampleViewerProps {
  conceptId: string;
  conceptTitle: string;
  recipe: ScenarioRecipe;
  mainTakeId: string | null;
  slots: ExampleSlot[];
  inputs: ScenarioInputs;
  /** Overview mode: one archetype, no cell controls. */
  compact?: boolean;
  initialArchetype?: ExampleArchetype;
  /** A+ models: grade every example with the house rubric and the model's own requirements. */
  grading?: { rubric: GradingRubric; model: ModelGrading } | null;
}

/** A seed from the URL: a whole number from 0 to 999,999,999, or null. */
function parseSeed(value: string | null): number | null {
  return value !== null && /^\d{1,9}$/.test(value) ? Number(value) : null;
}

/** Seed for a cell: the curated one when the condition matches the slot, else derived from the cell. */
function seedFor(
  conceptId: string,
  slot: ExampleSlot | undefined,
  archetype: ExampleArchetype,
  condition: MarketCondition,
): number {
  const curated = slot?.condition === condition ? slot.seeds[0] : undefined;
  return curated ?? hashString(`${conceptId}|${archetype}|${condition}`) % 100_000;
}

export function ExampleViewer({
  conceptId,
  conceptTitle,
  recipe,
  mainTakeId,
  slots,
  inputs,
  compact = false,
  initialArchetype = 'clean',
  grading = null,
}: ExampleViewerProps) {
  const search = useSearchParams();
  const slotFor = useCallback(
    (archetype: ExampleArchetype) => slots.find((slot) => slot.archetype === archetype),
    [slots],
  );

  const [archetype, setArchetype] = useState<ExampleArchetype>(() => {
    const fromUrl = compact ? null : search.get('archetype');
    return (EXAMPLE_ARCHETYPES as readonly string[]).includes(fromUrl ?? '')
      ? (fromUrl as ExampleArchetype)
      : initialArchetype;
  });
  const [condition, setCondition] = useState<MarketCondition>(() => {
    const fromUrl = compact ? null : search.get('condition');
    if ((MARKET_CONDITIONS as readonly string[]).includes(fromUrl ?? '')) return fromUrl as MarketCondition;
    return slotFor(archetype)?.condition ?? 'sideways';
  });
  const [seed, setSeed] = useState<number>(() => {
    const fromUrl = compact ? null : parseSeed(search.get('seed'));
    return fromUrl ?? seedFor(conceptId, slotFor(archetype), archetype, condition);
  });
  // A shared link records the generator version; a seed only reproduces its chart on the same version.
  const [linkVersion] = useState(() => (compact ? null : search.get('gv')));
  const staleLink = linkVersion !== null && linkVersion !== GENERATOR_VERSION;
  const slot = slotFor(archetype);
  const [timeframe, setTimeframe] = useState<TimeframeId>(slot?.primaryTimeframe ?? 'M15');
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [layers, setLayers] = useState<OverlayLayerId[]>(DEFAULT_LAYERS);

  const cell = useMemo(() => ({ recipe, condition, archetype, seed }), [recipe, condition, archetype, seed]);
  const state = useScenario(cell, inputs);
  const bundle = state.bundle;

  // Keep the URL shareable without adding history entries.
  useEffect(() => {
    if (compact) return;
    const url = new URL(window.location.href);
    url.searchParams.set('archetype', archetype);
    url.searchParams.set('condition', condition);
    url.searchParams.set('seed', String(seed));
    url.searchParams.set('gv', GENERATOR_VERSION);
    window.history.replaceState(window.history.state, '', url);
  }, [compact, archetype, condition, seed]);

  const selectArchetype = (next: ExampleArchetype) => {
    const nextSlot = slotFor(next);
    const nextCondition = nextSlot?.condition ?? condition;
    setArchetype(next);
    setCondition(nextCondition);
    setSeed(seedFor(conceptId, nextSlot, next, nextCondition));
    setTimeframe(nextSlot?.primaryTimeframe ?? timeframe);
    setStep(null);
    setPlaying(false);
  };
  const selectCondition = (next: MarketCondition) => {
    setCondition(next);
    setSeed(seedFor(conceptId, slot, archetype, next));
    setStep(null);
    setPlaying(false);
  };
  const reroll = () => {
    setSeed(Math.floor(Math.random() * 100_000));
    setStep(null);
    setPlaying(false);
  };
  const reset = () => {
    const curated = slot?.condition ?? condition;
    setCondition(curated);
    setSeed(seedFor(conceptId, slot, archetype, curated));
    setStep(null);
    setPlaying(false);
  };

  const narrative = bundle?.groundTruth.narrative ?? [];
  const timeframes = slot?.timeframes ?? [timeframe];
  const bars = bundle?.bars[timeframe];
  const barMs = TIMEFRAMES[timeframe].durationMs ?? 60_000;
  const current = step === null ? null : (narrative[step] ?? null);
  const cursor = current ? current.at + barMs * 2 : null;
  const focusTime = useMemo(() => {
    if (!bundle) return null;
    const take =
      bundle.groundTruth.events.find((event) => event.specId === mainTakeId) ??
      bundle.groundTruth.events.find((event) => event.type === 'take-liquidity');
    return take ? take.completedAt : null;
  }, [bundle, mainTakeId]);

  // Autoplay through the narrative.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      setStep((value) => {
        const next = value === null ? 0 : value + 1;
        if (next >= narrative.length) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [playing, step, narrative.length]);

  const span = Math.round(
    Math.min(
      220,
      Math.max(90, (bundle ? (bundle.meta.focusRange.to - bundle.meta.focusRange.from) / barMs : 120) || 120),
    ),
  );

  return (
    <section aria-label={`${conceptTitle} examples`} className="flex flex-col gap-3">
      {!compact && (
        <div className="-mx-4 overflow-x-auto px-4 scrollbar-thin md:mx-0 md:px-0">
          <div role="tablist" aria-label="Example archetype" className="flex w-max gap-1 rounded-lg bg-muted p-1">
            {EXAMPLE_ARCHETYPES.map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={archetype === value}
                onClick={() => selectArchetype(value)}
                className={cn(
                  'h-8 rounded-md px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground',
                  archetype === value && 'bg-background font-medium text-foreground shadow-sm',
                )}
              >
                {ARCHETYPE_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {slot && (
          <p className="mr-auto text-sm text-muted-foreground">
            {(bundle?.meta.mirrored ? mirrorLabel(slot.objective) : slot.objective) ?? slot.objective}.
          </p>
        )}
        {!compact && (
          <>
            <Select value={condition} onValueChange={(value) => selectCondition(value as MarketCondition)}>
              <SelectTrigger className="h-8 w-[12.5rem]" aria-label="Market condition">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MARKET_CONDITIONS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {CONDITION_LABELS[value]}
                    {slot?.condition === value ? ' · curated' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={reroll} title="Generate another chart for this cell">
              <Dices className="size-4" aria-hidden /> New seed
            </Button>
            <Button variant="ghost" size="sm" onClick={reset} title="Back to the curated example">
              <RotateCcw className="size-4" aria-hidden />
              <span className="sr-only">Curated example</span>
            </Button>
            {bundle && (
              <AddToPlaybook
                example={() => ({
                  type: 'scenario',
                  scenario: { recipeId: conceptId, seed, condition, archetype, generatorVersion: GENERATOR_VERSION },
                  conceptId,
                  entryId: null,
                  caption: slot?.objective ?? '',
                  addedAt: Date.now(),
                })}
              />
            )}
            {bundle && (
              <JournalIdeaButton
                bundle={bundle}
                conceptId={conceptId}
                conceptTitle={conceptTitle}
                objective={
                  slot
                    ? ((bundle.meta.mirrored ? mirrorLabel(slot.objective) : slot.objective) ?? slot.objective)
                    : null
                }
                timeframe={timeframe}
                mainTakeId={mainTakeId}
              />
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="Timeframe">
          {timeframes.map((tf) => (
            <TimeframeChip key={tf} timeframe={tf} active={tf === timeframe} onSelect={setTimeframe} />
          ))}
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm">
              <Layers className="size-4" aria-hidden /> Layers
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56">
            <ul className="flex flex-col gap-2">
              {DEFAULT_LAYERS.map((layer) => (
                <li key={layer} className="flex items-center justify-between gap-3 text-sm">
                  <label htmlFor={`layer-${layer}`}>{LAYER_LABELS[layer]}</label>
                  <Switch
                    id={`layer-${layer}`}
                    checked={layers.includes(layer)}
                    onCheckedChange={(checked) =>
                      setLayers((value) => (checked ? [...value, layer] : value.filter((item) => item !== layer)))
                    }
                  />
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {bundle && (
            <>
              <Badge variant="outline" className="numeric">
                {bundle.instrument.symbol}
              </Badge>
              <span>{NY_DATE.format(bundle.meta.focusRange.to)}</span>
              <span aria-hidden>·</span>
              <span className="numeric">seed {seed}</span>
              {staleLink && (
                <>
                  <span aria-hidden>·</span>
                  <span className="text-warning" title={`This link was made with generator ${linkVersion}.`}>
                    Generator {GENERATOR_VERSION}: this link was made with {linkVersion}, so the chart may differ
                  </span>
                </>
              )}
              <span aria-hidden>·</span>
              <span title={`Detector agreement ${Math.round(bundle.qa.detectorAgreement * 100)}%`}>
                {bundle.qa.passed ? 'QA passed' : 'QA warning'}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="relative">
        {bars ? (
          <ScenarioChart
            bars={bars}
            timeframe={timeframe}
            annotations={bundle?.groundTruth.annotations ?? []}
            cursor={cursor}
            layers={layers}
            highlight={current?.annotationIds}
            precision={bundle?.instrument.pricePrecision ?? 5}
            focusTime={focusTime}
            span={span}
            label={`${conceptTitle}: ${ARCHETYPE_LABELS[archetype]} example in a ${CONDITION_LABELS[condition].toLowerCase()} market, ${TIMEFRAMES[timeframe].label} chart`}
            className={compact ? 'md:h-80' : undefined}
          />
        ) : (
          <Skeleton className="h-80 w-full rounded-lg md:h-[26rem]" />
        )}
        {state.status === 'loading' && bars && (
          <div
            className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary"
            role="status"
            aria-label="Generating example"
          />
        )}
        {state.status === 'error' && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            This example could not be generated ({state.message}). Try another seed.
          </p>
        )}
      </div>

      {bundle?.correlated && condition === 'correlation-divergence' && bundle.correlated.bars[timeframe] && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">
            Correlated market:{' '}
            <span className="font-medium text-foreground">{bundle.correlated.instrument.symbol}</span>. Compare the
            extremes: the market that fails to take its pool shows the divergence.
          </p>
          <ScenarioChart
            bars={bundle.correlated.bars[timeframe]}
            timeframe={timeframe}
            annotations={bundle.groundTruth.annotations.filter((annotation) => annotation.kind === 'session')}
            cursor={cursor}
            layers={['sessions']}
            precision={bundle.correlated.instrument.pricePrecision}
            focusTime={focusTime}
            span={span}
            className="h-56 md:h-64"
            label={`Correlated ${bundle.correlated.instrument.symbol} chart`}
          />
        </div>
      )}

      {grading && bundle && (
        <SetupScorecard bundle={bundle} rubric={grading.rubric} model={grading.model} compact={compact} />
      )}

      {narrative.length > 0 && (
        <div className="rounded-lg border bg-card">
          <div className="flex items-center gap-1 border-b px-2 py-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStep((value) => (value === null ? narrative.length - 1 : Math.max(0, value - 1)))}
              aria-label="Previous step"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? 'Pause' : 'Play the narrative'}
            >
              {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setStep((value) => (value === null ? 0 : value + 1 >= narrative.length ? null : value + 1))
              }
              aria-label="Next step"
            >
              <ChevronRight className="size-4" aria-hidden />
            </Button>
            <span className="numeric ml-1 text-xs text-muted-foreground">
              {step === null ? `All ${narrative.length} steps` : `Step ${step + 1} of ${narrative.length}`}
            </span>
            {step !== null && (
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setStep(null)}>
                <Eye className="size-4" aria-hidden /> Show all
              </Button>
            )}
          </div>
          <ol className="max-h-64 overflow-y-auto p-2 text-sm scrollbar-thin">
            {narrative.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStep(index);
                  }}
                  aria-current={step === index ? 'step' : undefined}
                  className={cn(
                    'flex w-full gap-2 rounded-md px-2 py-1.5 text-left leading-relaxed text-muted-foreground hover:bg-muted',
                    step === index && 'bg-muted text-foreground',
                    step !== null && index > step && 'opacity-50',
                  )}
                >
                  <span className="numeric w-5 shrink-0 text-xs leading-6 text-muted-foreground">{index + 1}</span>
                  <span>{item.text}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
