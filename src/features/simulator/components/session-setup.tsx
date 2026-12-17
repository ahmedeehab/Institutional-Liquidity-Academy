'use client';

/**
 * Starts a session of one mode: where its markets come from (or which imported data), how hard they are, the
 * account, the risk per trade, the fills, the rules and the clock. The markets are drawn from a fresh seed; the
 * session is saved before the workspace opens, so the workspace's link resumes it.
 */

import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem, ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MarketConditionSelect } from '@/components/domain/market-condition-select';
import { LIBRARY_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { DatasetRecord } from '@/db/records';
import { LIBRARY_IDS, type LibraryId, type MarketCondition, type TimeframeId } from '@/engines/core';
import type { FillPresetId, SimPlaybookRef } from '@/engines/execution/events';
import {
  CHALLENGE_DAYS,
  FILL_PRESETS,
  GAUNTLET_MARKETS,
  PLAY_SPEEDS,
  RISK_PERCENTS,
  RULE_PRESET_IDS,
  RULE_PRESETS,
  STARTING_BALANCES,
  type RulePresetId,
} from '@/engines/execution/presets';
import { hasSetup } from '@/engines/execution/select';
import type { LabLevel, LabScope } from '@/engines/lab/types';
import { buildConfig, newSeed, tradingDayOf, type SetupMode } from '../lib/setup';
import type { SessionStorage } from '../lib/storage';
import type { SimulatorPageData } from '../types';

const DAY_COUNTS = [1, 2, 3, 5] as const;
const TIMEFRAMES: TimeframeId[] = ['M1', 'M5', 'M15', 'H1'];
const TIMEFRAME_LABELS: Record<string, string> = { M1: '1 minute', M5: '5 minutes', M15: '15 minutes', H1: '1 hour' };

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

export function SessionSetup({
  mode,
  data,
  storage,
  datasets,
  playbooks = null,
  submitLabel = 'Start',
}: {
  mode: SetupMode;
  data: SimulatorPageData;
  /** Null until the profile has loaded. */
  storage: SessionStorage | null;
  datasets: DatasetRecord[] | null;
  /** The playbook versions the session can trade by (null while loading). */
  playbooks?: SimPlaybookRef[] | null;
  submitLabel?: string;
}) {
  const id = useId();
  const router = useRouter();
  const setupsOnly = mode === 'challenge' || mode === 'gauntlet';
  const concepts = setupsOnly ? data.concepts.filter(hasSetup) : data.concepts;
  const libraries = LIBRARY_IDS.filter((library) => concepts.some((concept) => concept.library === library));

  const [kind, setKind] = useState<LabScope['kind']>('all');
  const [library, setLibrary] = useState<LibraryId>(libraries[0] ?? 'liquidity');
  const [concept, setConcept] = useState(concepts[0]?.id ?? '');
  const [level, setLevel] = useState<LabLevel>('standard');
  const [condition, setCondition] = useState<MarketCondition | 'any'>('any');
  const [count, setCount] = useState<number>(mode === 'challenge' ? CHALLENGE_DAYS[0] : GAUNTLET_MARKETS[1]);
  const [balance, setBalance] = useState<number>(100_000);
  const [risk, setRisk] = useState<number>(1);
  const [fills, setFills] = useState<FillPresetId>('realistic');
  const [rules, setRules] = useState<RulePresetId>(mode === 'challenge' ? 'one-step' : 'none');
  const [timeframe, setTimeframe] = useState<TimeframeId>('M5');
  const [speed, setSpeed] = useState<number>(mode === 'gauntlet' ? 4 : 2);
  const [datasetId, setDatasetId] = useState<string>('');
  const dataset = datasets?.find((item) => item.id === datasetId) ?? datasets?.[0] ?? null;
  const [startDate, setStartDate] = useState('');
  const [days, setDays] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [playbookId, setPlaybookId] = useState<string>('none');
  const playbook = playbooks?.find((item) => item.playbookId === playbookId) ?? null;

  const firstDay = dataset ? tradingDayOf(dataset.range.from) : '';
  const lastDay = dataset ? tradingDayOf(dataset.range.to) : '';
  const chosenStart = startDate && startDate >= firstDay && startDate <= lastDay ? startDate : firstDay;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!storage) return;
    const scope: LabScope = kind === 'all' ? { kind } : kind === 'library' ? { kind, library } : { kind, concept };
    const built = buildConfig(
      {
        mode,
        scope,
        level,
        condition: condition === 'any' ? null : condition,
        count,
        balance,
        riskPercent: risk,
        fillPreset: fills,
        rules,
        timeframe: mode === 'backtest' && dataset?.baseTimeframe === 'H1' ? 'H1' : timeframe,
        speed,
        dataset,
        startDate: chosenStart,
        days,
        playbook,
      },
      data,
      newSeed(),
    );
    if ('problem' in built) {
      setError(built.problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const sessionId = await storage.create(built.config);
      router.push(href('simulatorSession', undefined, { id: sessionId }));
    } catch {
      setBusy(false);
      setError('The session could not be saved on this device.');
    }
  };

  const ruleChoices = RULE_PRESET_IDS.filter((preset) => mode !== 'challenge' || preset !== 'none');

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5" aria-label="Session settings">
      {mode === 'backtest' ? (
        datasets && datasets.length > 0 && dataset ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={`${id}-data`} label="Data">
              <Select value={dataset.id} onValueChange={setDatasetId}>
                <SelectTrigger id={`${id}-data`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {datasets.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} ({item.instrument} {item.baseTimeframe})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id={`${id}-start`} label="First trading day">
              <Input
                id={`${id}-start`}
                type="date"
                min={firstDay}
                max={lastDay}
                value={chosenStart}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </Field>
            <Field id={`${id}-days`} label="Trading days">
              <Select value={String(days)} onValueChange={(value) => setDays(Number(value))}>
                <SelectTrigger id={`${id}-days`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAY_COUNTS.map((value) => (
                    <SelectItem key={value} value={String(value)}>
                      {value} {value === 1 ? 'day' : 'days'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Import a CSV of bars first (under Your data): a backtest trades your own data bar by bar.
          </p>
        )
      ) : (
        <>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium">Markets from</legend>
            <RadioGroup value={kind} onValueChange={(value) => setKind(value as LabScope['kind'])} className="gap-3">
              <div className="flex items-center gap-2">
                <RadioGroupItem id={`${id}-all`} value="all" />
                <Label htmlFor={`${id}-all`} className="font-normal">
                  Every library <span className="text-muted-foreground">({concepts.length} concepts)</span>
                </Label>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2">
                  <RadioGroupItem id={`${id}-library`} value="library" />
                  <Label htmlFor={`${id}-library`} className="font-normal">
                    One library
                  </Label>
                </div>
                <Select
                  value={library}
                  onValueChange={(value) => {
                    setLibrary(value as LibraryId);
                    setKind('library');
                  }}
                >
                  <SelectTrigger className="sm:w-60" aria-label="Library">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {libraries.map((item) => (
                      <SelectItem key={item} value={item}>
                        {LIBRARY_LABELS[item]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!setupsOnly && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem id={`${id}-concept`} value="concept" />
                    <Label htmlFor={`${id}-concept`} className="font-normal">
                      One concept
                    </Label>
                  </div>
                  <Select
                    value={concept}
                    onValueChange={(value) => {
                      setConcept(value);
                      setKind('concept');
                    }}
                  >
                    <SelectTrigger className="sm:w-60" aria-label="Concept">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-80">
                      {libraries.map((item) => (
                        <SelectGroup key={item}>
                          <SelectLabel>{LIBRARY_LABELS[item]}</SelectLabel>
                          {concepts
                            .filter((option) => option.library === item)
                            .map((option) => (
                              <SelectItem key={option.id} value={option.id}>
                                {option.title}
                              </SelectItem>
                            ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </RadioGroup>
            {setupsOnly && (
              <p className="text-xs text-muted-foreground">
                Only concepts with an entry to trade (a retrace after the take) are drawn.
              </p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={`${id}-level`} label="Level">
              <Select value={level} onValueChange={(value) => setLevel(value as LabLevel)}>
                <SelectTrigger id={`${id}-level`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.levels.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id={`${id}-condition`} label="Market condition">
              <MarketConditionSelect id={`${id}-condition`} value={condition} onValueChange={setCondition} />
            </Field>
          </div>

          {(mode === 'challenge' || mode === 'gauntlet') && (
            <div className="flex flex-col gap-1.5">
              <span id={`${id}-count`} className="text-sm font-medium">
                {mode === 'challenge' ? 'Trading days' : 'Markets'}
              </span>
              <ToggleGroup
                type="single"
                variant="outline"
                value={String(count)}
                onValueChange={(value) => value && setCount(Number(value))}
                aria-labelledby={`${id}-count`}
                className="w-full sm:w-72"
              >
                {(mode === 'challenge' ? CHALLENGE_DAYS : GAUNTLET_MARKETS).map((value) => (
                  <ToggleGroupItem key={value} value={String(value)} variant="outline" className="flex-1">
                    {value}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          )}
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-balance`} label="Account size">
          <Select value={String(balance)} onValueChange={(value) => setBalance(Number(value))}>
            <SelectTrigger id={`${id}-balance`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STARTING_BALANCES.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  ${value.toLocaleString('en-US')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="flex flex-col gap-1.5">
          <span id={`${id}-risk`} className="text-sm font-medium">
            Risk per trade
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            value={String(risk)}
            onValueChange={(value) => value && setRisk(Number(value))}
            aria-labelledby={`${id}-risk`}
            className="w-full"
          >
            {RISK_PERCENTS.map((value) => (
              <ToggleGroupItem key={value} value={String(value)} variant="outline" className="flex-1">
                {value}%
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <Field id={`${id}-rules`} label={mode === 'challenge' ? 'Challenge rules' : 'Account rules'}>
          <Select value={rules} onValueChange={(value) => setRules(value as RulePresetId)}>
            <SelectTrigger id={`${id}-rules`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ruleChoices.map((preset) => (
                <SelectItem key={preset} value={preset}>
                  {preset === 'none' ? 'No rules' : RULE_PRESETS[preset].name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id={`${id}-fills`} label="Fills and costs">
          <Select value={fills} onValueChange={(value) => setFills(value as FillPresetId)}>
            <SelectTrigger id={`${id}-fills`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(FILL_PRESETS) as FillPresetId[]).map((preset) => (
                <SelectItem key={preset} value={preset}>
                  {FILL_PRESETS[preset].title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id={`${id}-timeframe`} label="Chart">
          <Select value={timeframe} onValueChange={(value) => setTimeframe(value as TimeframeId)}>
            <SelectTrigger id={`${id}-timeframe`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMEFRAMES.map((value) => (
                <SelectItem key={value} value={value}>
                  {TIMEFRAME_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id={`${id}-speed`} label="Speed">
          <Select value={String(speed)} onValueChange={(value) => setSpeed(Number(value))}>
            <SelectTrigger id={`${id}-speed`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PLAY_SPEEDS.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value} chart {value === 1 ? 'bar' : 'bars'} a second
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        {FILL_PRESETS[fills].summary}
        {rules !== 'none' && ` ${rulesSummary(rules)}`}
      </p>

      {playbooks && playbooks.length > 0 && (
        <Field id={`${id}-playbook`} label="Trade by a playbook">
          <Select value={playbook ? playbookId : 'none'} onValueChange={setPlaybookId}>
            <SelectTrigger id={`${id}-playbook`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No playbook</SelectItem>
              {playbooks.map((item) => (
                <SelectItem key={item.playbookId} value={item.playbookId}>
                  {item.name} v{item.version}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            The ticket asks for its checklist before each entry; the debrief shows which trades followed it.
          </span>
        </Field>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={!storage || busy || (mode === 'backtest' && !dataset)} className="self-start">
        <Play aria-hidden />
        {busy ? 'Starting…' : submitLabel}
      </Button>
    </form>
  );
}

function rulesSummary(preset: Exclude<RulePresetId, 'none'>): string {
  const rules = RULE_PRESETS[preset];
  const parts: string[] = [];
  if (rules.profitTarget) parts.push(`target ${rules.profitTarget.value}%`);
  if (rules.dailyLoss) parts.push(`daily loss ${rules.dailyLoss.limit.value}%`);
  if (rules.maxDrawdown)
    parts.push(
      `${rules.maxDrawdown.type === 'trailing' ? 'trailing' : 'maximum'} drawdown ${rules.maxDrawdown.limit.value}%`,
    );
  if (rules.minTradingDays) parts.push(`at least ${rules.minTradingDays} trading days`);
  if (rules.maxRiskPerTrade !== null) parts.push(`at most ${rules.maxRiskPerTrade}% risk a trade`);
  return `${rules.name}: ${parts.join(', ')}.`;
}
