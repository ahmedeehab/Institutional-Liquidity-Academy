'use client';

/**
 * The scanner (Blueprint §5 ScanPanel, §18.4): plays a playbook on generated markets of its library setups and shows
 * where it traded, how those trades went, what the rules turned away and what every setup would have given without
 * them (the baseline). Each market opens on its concept's Examples tab, the replay of that exact market.
 */

import Link from 'next/link';
import type { Route } from 'next';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink, Play, Plus, Shuffle, Square } from 'lucide-react';
import { StatTile } from '@/components/common/stat-tile';
import { MarketConditionSelect } from '@/components/domain/market-condition-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress, ToggleGroup, ToggleGroupItem } from '@/components/ui/controls';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ARCHETYPE_LABELS, CONDITION_LABELS } from '@/config/labels';
import type { MarketCondition } from '@/engines/core';
import { RULE_SECTION_LABELS } from '@/engines/playbook/describe';
import { SCAN_SIZES } from '@/engines/playbook/scan';
import type {
  EvaluatedSection,
  PlaybookDefinition,
  PlaybookExampleRef,
  ScanCell,
  ScanMissReason,
  ScanStats,
  ScanSummary,
} from '@/engines/playbook/types';
import { cn } from '@/lib/cn';
import { formatR } from '@/lib/format';
import { formatInZone } from '@/lib/time';
import { runScan, ScanStopped, type ScanProgress } from '../lib/scan';
import type { PlaybooksPageData } from '../types';
import { exampleHref } from './builder-panels';

const MISS_LABELS: Record<ScanMissReason, string> = {
  'no-setup': 'No setup formed',
  'no-entry': 'The entry never filled',
  rules: 'Turned away by a rule',
  invalidated: 'Cancelled by the invalidation',
  'no-target': 'No target beyond the entry',
};

/** How many markets each list shows before "Show all". */
const LIST_PREVIEW = 12;

export function scanExample(cell: ScanCell, caption: string): PlaybookExampleRef {
  return {
    type: 'scenario',
    scenario: {
      recipeId: cell.conceptId,
      seed: cell.seed,
      condition: cell.condition,
      archetype: cell.archetype,
      generatorVersion: cell.generatorVersion,
    },
    conceptId: cell.conceptId,
    entryId: null,
    caption,
    addedAt: Date.now(),
  };
}

const cellHref = (cell: ScanCell) =>
  exampleHref(cell.conceptId, {
    recipeId: cell.conceptId,
    seed: cell.seed,
    condition: cell.condition,
    archetype: cell.archetype,
    generatorVersion: cell.generatorVersion,
  }) as Route;

const rate = (stats: ScanStats) => (stats.winRate ? `${Math.round(stats.winRate.rate * 100)}%` : '—');

const rateCaption = (stats: ScanStats) =>
  stats.winRate
    ? `${stats.wins} of ${stats.n - stats.open} closed · 95% range ${Math.round(stats.winRate.interval.lower * 100)}–${Math.round(stats.winRate.interval.upper * 100)}%`
    : stats.n === 0
      ? 'No trade'
      : 'No closed trade';

export function ScanPanel({
  definition,
  versionId,
  data,
  timeZone,
  stored,
  onFinished,
  onAddExample,
  existingExamples,
}: {
  definition: PlaybookDefinition;
  /** The version scanned; null scans the draft. */
  versionId: string | null;
  data: Pick<PlaybooksPageData, 'concepts' | 'labChunks' | 'gradingParams' | 'generatorVersion'>;
  timeZone: string;
  /** The version's last stored scan. */
  stored: ScanSummary | null;
  /** Called with a finished scan (the playbook page stores it). */
  onFinished?: (summary: ScanSummary) => Promise<void> | void;
  onAddExample?: (example: PlaybookExampleRef) => Promise<boolean> | boolean;
  existingExamples?: readonly PlaybookExampleRef[];
}) {
  const id = useId();
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);
  const tradable = useMemo(
    () => new Set(data.concepts.filter((concept) => concept.tradable).map((concept) => concept.id)),
    [data.concepts],
  );
  const setups = definition.meta.conceptIds.filter((conceptId) => tradable.has(conceptId));
  const [count, setCount] = useState<number>(48);
  const [condition, setCondition] = useState<MarketCondition | 'any'>('any');
  const [seed, setSeed] = useState<number>(() => stored?.seed ?? 1);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<ScanSummary | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const summary = fresh ?? stored;
  const running = progress !== null;
  const stale = summary !== null && summary.generatorVersion !== data.generatorVersion;

  const start = async () => {
    const abort = new AbortController();
    controllerRef.current = abort;
    setError(null);
    setProgress({ done: 0, total: count, occurrences: 0 });
    try {
      const result = await runScan(
        definition,
        versionId,
        { conceptIds: setups, count, seed, condition: condition === 'any' ? null : condition },
        data,
        setProgress,
        abort.signal,
      );
      setFresh(result);
      await onFinished?.(result);
    } catch (cause) {
      if (!(cause instanceof ScanStopped)) setError(cause instanceof Error ? cause.message : 'The scan failed.');
    } finally {
      if (controllerRef.current === abort) controllerRef.current = null;
      setProgress(null);
    }
  };

  if (setups.length === 0)
    return (
      <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
        Choose one or more library setups under About: a scan plays their generated markets.
        {definition.meta.conceptIds.length > 0 && ' The setups chosen have no retrace after their take to trade.'}
      </p>
    );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Plays {setups.map((conceptId) => titles.get(conceptId) ?? conceptId).join(', ')} on generated markets: each
        archetype, in random conditions unless you choose one. The playbook enters, stops, takes profit and manages the
        trade its own way, on one-minute bars, with the stop assumed hit first whenever a bar reaches both.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium" id={`${id}-count`}>
            Markets
          </span>
          <ToggleGroup
            type="single"
            value={String(count)}
            onValueChange={(value: string) => value && setCount(Number(value))}
            aria-labelledby={`${id}-count`}
          >
            {SCAN_SIZES.map((size) => (
              <ToggleGroupItem
                key={size}
                value={String(size)}
                variant="outline"
                size="sm"
                className="px-2.5"
                disabled={running}
              >
                {size}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex w-48 flex-col gap-1.5">
          <Label htmlFor={`${id}-condition`}>Condition</Label>
          <MarketConditionSelect
            id={`${id}-condition`}
            value={condition}
            onValueChange={setCondition}
            anyLabel="Random"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-seed`}>Seed</Label>
          <span className="flex items-center gap-1">
            <Input
              id={`${id}-seed`}
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={seed}
              disabled={running}
              onChange={(event) => setSeed(Math.max(1, Math.round(Number(event.target.value) || 1)))}
              className="w-28"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="A new seed"
              disabled={running}
              onClick={() => setSeed(1 + Math.floor(Math.random() * 999_999))}
            >
              <Shuffle aria-hidden />
            </Button>
          </span>
        </div>
        {running ? (
          <Button type="button" variant="outline" onClick={() => controllerRef.current?.abort()}>
            <Square aria-hidden />
            Stop
          </Button>
        ) : (
          <Button type="button" onClick={() => void start()}>
            <Play aria-hidden />
            {versionId ? 'Scan this version' : 'Scan the draft'}
          </Button>
        )}
      </div>
      {progress && (
        <div className="flex flex-col gap-1.5" aria-live="polite">
          <Progress value={(progress.done / Math.max(1, progress.total)) * 100} aria-label="Scan progress" />
          <span className="text-xs text-muted-foreground">
            {progress.done} of {progress.total} markets · {progress.occurrences} traded
          </span>
        </div>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>The scan stopped</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {summary && (
        <ScanResults
          summary={summary}
          titles={titles}
          timeZone={timeZone}
          stale={stale}
          own={fresh !== null}
          onAddExample={onAddExample}
          existingExamples={existingExamples}
        />
      )}
    </div>
  );
}

function ScanResults({
  summary,
  titles,
  timeZone,
  stale,
  own,
  onAddExample,
  existingExamples,
}: {
  summary: ScanSummary;
  titles: ReadonlyMap<string, string>;
  timeZone: string;
  stale: boolean;
  own: boolean;
  onAddExample?: (example: PlaybookExampleRef) => Promise<boolean> | boolean;
  existingExamples?: readonly PlaybookExampleRef[];
}) {
  const [allTrades, setAllTrades] = useState(false);
  const [allMisses, setAllMisses] = useState(false);
  const { stats, baseline } = summary;
  const added = new Set(
    (existingExamples ?? []).flatMap((example) =>
      example.scenario
        ? [
            `${example.scenario.recipeId}:${example.scenario.seed}:${example.scenario.archetype}:${example.scenario.condition}`,
          ]
        : [],
    ),
  );
  const keyOf = (cell: ScanCell) => `${cell.conceptId}:${cell.seed}:${cell.archetype}:${cell.condition}`;
  const misses = summary.misses.filter((miss) => miss.reason !== 'no-setup');
  const missCounts = summary.misses.reduce<Partial<Record<ScanMissReason, number>>>((counts, miss) => {
    counts[miss.reason] = (counts[miss.reason] ?? 0) + 1;
    return counts;
  }, {});
  const rejected = (Object.entries(summary.rejectedBy) as [EvaluatedSection, number][]).sort((a, b) => b[1] - a[1]);
  const conditions = Object.entries(summary.byCondition) as [MarketCondition, ScanStats][];
  const sessions = Object.entries(summary.bySession);

  return (
    <div className="flex flex-col gap-4" aria-live={own ? 'polite' : undefined}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="muted">Scan</Badge>
        <span>
          {own ? 'This scan' : 'Last scan'}: {summary.markets} generated markets, seed {summary.seed},{' '}
          {formatInZone(summary.scannedAt, timeZone, 'd MMM yyyy HH:mm')}
        </span>
      </div>
      {stale && (
        <Alert>
          <AlertTitle>Scanned with an older market generator</AlertTitle>
          <AlertDescription>
            The markets have changed since (generator {summary.generatorVersion}). Scan again to compare like with like.
          </AlertDescription>
        </Alert>
      )}
      <Alert>
        <AlertTitle>Generated markets, not the real market</AlertTitle>
        <AlertDescription>
          Each market is built around its setup, so most setups work out. Judge the rules by what they add over the
          baseline (every setup traded the same way without the rules), not by the win rate itself.
        </AlertDescription>
      </Alert>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Trades"
          value={String(stats.n)}
          caption={`${summary.setups} of ${summary.markets} markets had a setup`}
          tone="neutral"
        />
        <StatTile label="Win rate" value={rate(stats)} caption={rateCaption(stats)} tone="neutral" />
        <StatTile
          label="Expectancy"
          value={formatR(stats.expectancyR)}
          caption={`Total ${formatR(stats.totalR)}`}
          tone={stats.expectancyR === null ? 'neutral' : stats.expectancyR >= 0 ? 'positive' : 'negative'}
        />
        <StatTile
          label="Baseline expectancy"
          value={formatR(baseline.expectancyR)}
          caption={`${baseline.n} trades without the rules · win rate ${rate(baseline)}`}
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="What the scan turned away" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Markets without a trade</h3>
          {summary.misses.length === 0 ? (
            <p className="text-sm text-muted-foreground">Every market gave a trade.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {(Object.entries(missCounts) as [ScanMissReason, number][]).map(([reason, n]) => (
                <li key={reason} className="flex justify-between gap-2">
                  <span>{MISS_LABELS[reason]}</span>
                  <span className="numeric text-muted-foreground">{n}</span>
                </li>
              ))}
              {rejected.length > 0 && (
                <li className="mt-1 text-xs text-muted-foreground">
                  The first failing section:{' '}
                  {rejected.map(([section, n]) => `${RULE_SECTION_LABELS[section]} ${n}`).join(' · ')}
                </li>
              )}
            </ul>
          )}
        </section>
        <section aria-label="Trades by condition and session" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">By condition and session</h3>
          {stats.n === 0 ? (
            <p className="text-sm text-muted-foreground">No trade to split.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Group</TableHead>
                  <TableHead scope="col" className="text-right">
                    Trades
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Win rate
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Expectancy
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[
                  ...conditions.map(([key, row]) => [CONDITION_LABELS[key], row] as const),
                  ...sessions.map(([key, row]) => [`${key} session`, row] as const),
                ].map(([label, row]) => (
                  <TableRow key={label}>
                    <TableHead scope="row" className="font-normal">
                      {label}
                    </TableHead>
                    <TableCell className="numeric text-right">{row.n}</TableCell>
                    <TableCell className="numeric text-right">{rate(row)}</TableCell>
                    <TableCell className="numeric text-right">{formatR(row.expectancyR)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      </div>

      {summary.occurrences.length > 0 && (
        <section aria-label="Trades the playbook took" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Trades</h3>
          <ul className="flex flex-col gap-1.5">
            {(allTrades ? summary.occurrences : summary.occurrences.slice(0, LIST_PREVIEW)).map((item) => (
              <li
                key={keyOf(item.cell)}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm"
              >
                <span className="font-medium">{titles.get(item.cell.conceptId) ?? item.cell.conceptId}</span>
                <span className="text-muted-foreground">
                  {ARCHETYPE_LABELS[item.cell.archetype]} · {CONDITION_LABELS[item.cell.condition]} · {item.session} ·{' '}
                  {item.trade.direction === 'long' ? 'Long' : 'Short'}
                </span>
                <span
                  className={cn(
                    'numeric ml-auto font-medium',
                    item.trade.rMultiple > 0 ? 'text-bull' : item.trade.rMultiple < 0 ? 'text-bear' : '',
                  )}
                >
                  {item.trade.outcome === 'open' ? 'Still open' : formatR(item.trade.rMultiple)}
                </span>
                <CellActions
                  cell={item.cell}
                  caption={`${ARCHETYPE_LABELS[item.cell.archetype]} market, ${formatR(item.trade.rMultiple)} in the scan`}
                  added={added.has(keyOf(item.cell))}
                  onAddExample={onAddExample}
                />
              </li>
            ))}
          </ul>
          {summary.occurrences.length > LIST_PREVIEW && !allTrades && (
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setAllTrades(true)}>
              Show all {summary.occurrences.length} trades
            </Button>
          )}
        </section>
      )}

      {misses.length > 0 && (
        <section aria-label="Setups the playbook passed" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Setups passed</h3>
          <ul className="flex flex-col gap-1.5">
            {(allMisses ? misses : misses.slice(0, LIST_PREVIEW)).map((miss) => (
              <li
                key={keyOf(miss.cell)}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm"
              >
                <span className="font-medium">{titles.get(miss.cell.conceptId) ?? miss.cell.conceptId}</span>
                <span className="text-muted-foreground">
                  {ARCHETYPE_LABELS[miss.cell.archetype]} · {CONDITION_LABELS[miss.cell.condition]}
                </span>
                <span className="w-full text-xs text-muted-foreground">
                  {MISS_LABELS[miss.reason]}
                  {miss.section ? ` (${RULE_SECTION_LABELS[miss.section]})` : ''}
                  {miss.detail ? `: ${miss.detail}` : ''}
                  {miss.trade ? ` · without the rules: ${formatR(miss.trade.rMultiple)}` : ''}
                </span>
                <CellActions
                  cell={miss.cell}
                  caption={`${ARCHETYPE_LABELS[miss.cell.archetype]} market the playbook passed`}
                  added={added.has(keyOf(miss.cell))}
                  onAddExample={onAddExample}
                />
              </li>
            ))}
          </ul>
          {misses.length > LIST_PREVIEW && !allMisses && (
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setAllMisses(true)}>
              Show all {misses.length} setups passed
            </Button>
          )}
        </section>
      )}
    </div>
  );
}

function CellActions({
  cell,
  caption,
  added,
  onAddExample,
}: {
  cell: ScanCell;
  caption: string;
  added: boolean;
  onAddExample?: (example: PlaybookExampleRef) => Promise<boolean> | boolean;
}) {
  const [done, setDone] = useState(added);
  return (
    <span className="flex items-center gap-1">
      <Button asChild variant="ghost" size="sm">
        <Link href={cellHref(cell)}>
          <ExternalLink aria-hidden />
          Replay
        </Link>
      </Button>
      {onAddExample && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={done}
          onClick={async () => {
            const ok = await onAddExample(scanExample(cell, caption));
            setDone(true);
            toast.success(ok ? 'Added to the examples' : 'Already among the examples');
          }}
        >
          <Plus aria-hidden />
          {done ? 'In the examples' : 'Add as an example'}
        </Button>
      )}
    </span>
  );
}
