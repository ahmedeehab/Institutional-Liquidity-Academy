'use client';

/**
 * Journal analytics (Blueprint §15.3–15.4; §5 JournalAnalytics → StatTiles · EquityCurve · RDistribution ·
 * BreakdownCharts · InsightList): computed in the page from the filtered entries (5,000 take a few milliseconds).
 * Every rate shows its sample; a cell with fewer than ten trades shows its count and no rates. Each insight shows its
 * figures and opens the journal on the trades behind it.
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, ListFilter } from 'lucide-react';
import { EquityChart } from '@/components/charts/equity-chart';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { StatTile } from '@/components/common/stat-tile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ARCHETYPE_LABELS, CLASS_LABELS, CONDITION_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { ExampleArchetype, LiquidityClass, MarketCondition } from '@/engines/core';
import {
  activeFilterCount,
  EMPTY_JOURNAL_FILTER,
  journalFilterOf,
  matchesJournalFilter,
} from '@/engines/journal/filter';
import { samplesOf } from '@/engines/journal/samples';
import { tagLabel } from '@/engines/journal/taxonomy';
import {
  MIN_SAMPLE,
  R_HISTOGRAM_MAX,
  R_HISTOGRAM_MIN,
  tradeAnalytics,
  WEEKDAY_LABELS,
  dateInZone,
} from '@/engines/statistics/analytics';
import {
  BREAKDOWN_DIMENSIONS,
  type Breakdown,
  type BreakdownDimension,
  type CalendarDay,
  type HistogramBin,
  type Insight,
  type InsightFigure,
} from '@/engines/statistics/types';
import { cn } from '@/lib/cn';
import { formatCurrency, formatPercent, formatR } from '@/lib/format';
import { useNow } from '@/lib/hooks/use-now';
import { useQuerySync } from '@/lib/hooks/use-query-sync';
import { formatInZone } from '@/lib/time';
import { useJournalEntries, useJournalProfile, usePlaybookVersions, useTaxonomy } from '../hooks/use-journal';
import { formatHolding } from '@/engines/journal/derive';
import { compactQuery, journalQuery, readJournalQuery, type JournalQueryState } from '../lib/url';
import type { JournalPageData } from '../types';

// The filter sheet loads when it is first opened.
const JournalFilters = dynamic(() => import('./journal-filters').then((module) => module.JournalFilters), {
  ssr: false,
});

const DIMENSION_LABELS: Record<BreakdownDimension, string> = {
  session: 'Session',
  'playbook-version': 'Playbook version',
  classification: 'Classification',
  condition: 'Market condition',
  instrument: 'Instrument',
  weekday: 'Weekday',
  hour: 'Hour of the day',
  direction: 'Direction',
  archetype: 'Scenario archetype',
};

export function JournalAnalytics({ data }: { data: JournalPageData }) {
  const profile = useJournalProfile();
  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="analytics"
        title="Create a profile to keep a journal"
        description="Analytics come from the entries in your journal."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (profile.status !== 'ready' || !profile.profileId) return <Skeleton className="h-96 w-full rounded-xl" />;
  return (
    <AnalyticsContent
      key={profile.profileId}
      data={data}
      profileId={profile.profileId}
      timeZone={profile.timeZone}
      currency={profile.currency}
    />
  );
}

function AnalyticsContent({
  data,
  profileId,
  timeZone,
  currency,
}: {
  data: JournalPageData;
  profileId: string;
  timeZone: string;
  currency: string;
}) {
  const entries = useJournalEntries(profileId);
  const taxonomy = useTaxonomy(data, profileId);
  const versions = usePlaybookVersions(profileId);
  const [query, setQuery] = useState<JournalQueryState>({ filter: EMPTY_JOURNAL_FILTER, sort: 'newest' });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersMounted, setFiltersMounted] = useState(false);
  const [dimension, setDimension] = useState<BreakdownDimension>('session');
  const now = useNow();
  useQuerySync(journalQuery(query, timeZone), (params) => setQuery(readJournalQuery(params, timeZone)));
  const deferred = useDeferredValue(query.filter);

  const filtered = useMemo(
    () => (entries ?? []).filter((entry) => matchesJournalFilter(entry, deferred, (id) => tagLabel(taxonomy, id))),
    [entries, deferred, taxonomy],
  );
  const analytics = useMemo(() => {
    const versionLabel = (id: string) => versions.find((version) => version.id === id)?.label ?? 'Unnamed version';
    const samples = samplesOf(filtered, timeZone);
    return {
      samples,
      result: tradeAnalytics(samples, {
        timeZone,
        labels: {
          'playbook-version': versionLabel,
          classification: (key) => CLASS_LABELS[key as LiquidityClass] ?? key,
          condition: (key) => CONDITION_LABELS[key as MarketCondition] ?? key,
          archetype: (key) => ARCHETYPE_LABELS[key as ExampleArchetype] ?? key,
        },
        playbookVersions: versions.map((version) => ({ id: version.id, label: version.label })),
      }),
    };
  }, [filtered, timeZone, versions]);
  const { summary } = analytics.result;
  const money = analytics.samples.some((sample) => sample.netPnl !== 0);
  const netPnl = analytics.samples.reduce((sum, sample) => sum + sample.netPnl, 0);
  const active = activeFilterCount(query.filter);
  const linkQuery = compactQuery(journalQuery(query, timeZone));
  const instruments = useMemo(() => [...new Set((entries ?? []).map((entry) => entry.instrument))].sort(), [entries]);
  const enough = summary.n >= MIN_SAMPLE;

  const header = (
    <PageHeader
      icon="analytics"
      title="Journal analytics"
      description="What your closed trades add up to, where the result comes from and where it leaks. Rates need ten trades; below that you see counts."
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFiltersMounted(true);
              setFiltersOpen(true);
            }}
          >
            <ListFilter aria-hidden />
            Filters
            {active > 0 && <Badge className="ml-1 h-5 px-1.5">{active}</Badge>}
          </Button>
          <Button asChild variant="outline">
            <Link href={href('journal', undefined, linkQuery)}>See the entries</Link>
          </Button>
        </>
      }
    />
  );

  if (entries === undefined)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {header}
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );

  return (
    <div className="flex flex-col gap-8">
      {header}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {summary.n} closed {summary.n === 1 ? 'trade' : 'trades'} with a result
        {filtered.length !== entries.length ? `, from ${filtered.length} of ${entries.length} entries` : ''}.
        {active > 0 && (
          <>
            {' '}
            <button
              type="button"
              className="text-primary underline-offset-2 hover:underline"
              onClick={() => setQuery((current) => ({ ...current, filter: EMPTY_JOURNAL_FILTER }))}
            >
              Clear filters
            </button>
          </>
        )}
      </p>

      {summary.n === 0 ? (
        <EmptyState
          icon="analytics"
          title="No closed trades to count yet"
          description="Analytics count closed entries with a result in R (a stop, or the risk amount). Log or import trades, or journal your simulator trades from their debrief."
          action={{ label: 'Open the journal', href: href('journal') }}
        />
      ) : (
        <>
          <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              label="Trades"
              value={String(summary.n)}
              caption={`${summary.wins} won · ${summary.losses} lost · ${summary.breakeven} scratch`}
              tone="neutral"
            />
            <StatTile
              label="Win rate"
              value={enough ? formatPercent(summary.winRate.rate * 100, 0) : '—'}
              caption={
                enough
                  ? `n = ${summary.n} · 95% range ${Math.round(summary.winRate.interval.lower * 100)}–${Math.round(summary.winRate.interval.upper * 100)}%`
                  : `${summary.n} of ${MIN_SAMPLE} trades needed`
              }
              tone="neutral"
            />
            <StatTile
              label="Expectancy"
              value={formatR(summary.expectancyR)}
              caption={`average R a trade · n = ${summary.n}`}
              tone={summary.expectancyR > 0 ? 'positive' : summary.expectancyR < 0 ? 'negative' : 'neutral'}
            />
            <StatTile
              label="Profit factor"
              value={enough && summary.profitFactor !== null ? summary.profitFactor.toFixed(2) : '—'}
              caption={
                summary.profitFactor === null
                  ? 'no losing trades'
                  : enough
                    ? 'won ÷ lost'
                    : `${MIN_SAMPLE} trades needed`
              }
              tone="neutral"
            />
            <StatTile
              label="Net result"
              value={formatR(analytics.samples.reduce((sum, sample) => sum + sample.rMultiple, 0))}
              caption={money ? formatCurrency(netPnl, currency, { showSign: true }) : null}
              tone={netPnl > 0 ? 'positive' : netPnl < 0 ? 'negative' : 'neutral'}
            />
            <StatTile
              label="Deepest drawdown"
              value={`${summary.maxDrawdownR.toFixed(2)} R`}
              caption="from the running peak"
              tone="neutral"
            />
            <StatTile
              label="Average holding"
              value={formatHolding(summary.averageHoldingMs)}
              caption={`n = ${summary.n}`}
              tone="neutral"
            />
            <StatTile
              label="Average R"
              value={formatR(summary.averageR)}
              caption={`wins ${formatR(average(analytics.samples, (r) => r > 0))} · losses ${formatR(average(analytics.samples, (r) => r < 0))}`}
              tone="neutral"
            />
          </section>

          <section aria-labelledby="analytics-insights" className="flex flex-col gap-3">
            <h2 id="analytics-insights" className="text-lg font-semibold">
              Insights
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {analytics.result.insights.map((insight) => (
                <InsightCard key={insight.id} insight={insight} filterQuery={query} timeZone={timeZone} />
              ))}
            </ul>
          </section>

          <section aria-labelledby="analytics-equity" className="flex flex-col gap-2">
            <h2 id="analytics-equity" className="text-lg font-semibold">
              Equity
            </h2>
            <EquityChart points={analytics.result.equity} currency={money ? currency : undefined} height={200} />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="analytics-distribution" className="flex flex-col gap-2">
              <h2 id="analytics-distribution" className="text-lg font-semibold">
                R distribution
              </h2>
              <RDistribution bins={analytics.result.rHistogram} />
            </section>
            <section aria-labelledby="analytics-mistakes" className="flex flex-col gap-2">
              <h2 id="analytics-mistakes" className="text-lg font-semibold">
                Mistakes
              </h2>
              {analytics.result.mistakes.length === 0 ? (
                <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  No mistakes tagged on these trades.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <caption className="sr-only">Mistakes by the total R of the trades they were tagged on</caption>
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1 text-left font-medium">
                        Mistake
                      </th>
                      <th scope="col" className="py-1 text-right font-medium">
                        Trades
                      </th>
                      <th scope="col" className="py-1 text-right font-medium">
                        Cost
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.result.mistakes.slice(0, 10).map((item) => (
                      <tr key={item.tag} className="border-t">
                        <td className="py-1.5">
                          <Link
                            href={href('journal', undefined, { ...linkQuery, mistake: item.tag })}
                            className="underline-offset-2 hover:underline"
                          >
                            {tagLabel(taxonomy, item.tag)}
                          </Link>
                        </td>
                        <td className="numeric py-1.5 text-right">{item.count}</td>
                        <td className={cn('numeric py-1.5 text-right', item.costR < 0 ? 'text-bear' : 'text-bull')}>
                          {formatR(item.costR)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section aria-labelledby="analytics-breakdowns" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="analytics-breakdowns" className="text-lg font-semibold">
                Breakdowns
              </h2>
              <Select value={dimension} onValueChange={(value) => setDimension(value as BreakdownDimension)}>
                <SelectTrigger className="w-52" aria-label="Break the results down by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BREAKDOWN_DIMENSIONS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {DIMENSION_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <BreakdownTable
              breakdown={analytics.result.breakdowns.find((item) => item.dimension === dimension)!}
              title={DIMENSION_LABELS[dimension]}
            />
          </section>

          <section aria-labelledby="analytics-calendar" className="flex flex-col gap-2">
            <h2 id="analytics-calendar" className="text-lg font-semibold">
              Calendar
            </h2>
            <CalendarHeatmap days={analytics.result.calendar} today={dateInZone(now, timeZone)} />
          </section>
        </>
      )}

      {filtersMounted && (
        <JournalFilters
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          filter={query.filter}
          onChange={(filter) => setQuery((current) => ({ ...current, filter }))}
          matching={filtered.length}
          instruments={instruments}
          taxonomy={taxonomy}
          versions={versions}
          timeZone={timeZone}
        />
      )}
    </div>
  );
}

function average(samples: readonly { rMultiple: number }[], keep: (r: number) => boolean): number {
  const values = samples.map((sample) => sample.rMultiple).filter(keep);
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function figureText(figure: InsightFigure): string {
  if (figure.value === null) return '—';
  if (figure.kind === 'percent') return formatPercent(figure.value * 100, 0);
  if (figure.kind === 'r') return formatR(figure.value);
  return String(figure.value);
}

const VERDICT_STYLE = {
  problem: { icon: AlertTriangle, className: 'border-bear/40 bg-bear/5', label: 'Leak found' },
  ok: { icon: CheckCircle2, className: 'border-bull/40 bg-bull/5', label: 'No leak' },
  insufficient: { icon: CircleDashed, className: 'border-dashed', label: 'Not enough trades' },
} as const;

function InsightCard({
  insight,
  filterQuery,
  timeZone,
}: {
  insight: Insight;
  filterQuery: JournalQueryState;
  timeZone: string;
}) {
  const style = VERDICT_STYLE[insight.verdict];
  const Icon = style.icon;
  // The insight's trades within the filter already chosen.
  const filter = journalFilterOf({ ...filterQuery.filter, ...dropEmpty(insight.filter) });
  const linkQuery = compactQuery(journalQuery({ filter, sort: filterQuery.sort }, timeZone));
  return (
    <li className={cn('flex flex-col gap-2 rounded-lg border p-4', style.className)}>
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="font-medium">{insight.title}</p>
          <p className="text-sm text-muted-foreground">{insight.detail}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-sm">
        {insight.figures.map((figure) => (
          <div key={figure.label} className="contents">
            <dt className="text-muted-foreground">{figure.label}</dt>
            <dd className="numeric text-right">
              {figureText(figure)}
              {figure.n !== undefined && figure.kind !== 'count' && (
                <span className="text-xs text-muted-foreground"> (n = {figure.n})</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <span className="sr-only">{style.label}</span>
      {insight.sampleSize > 0 && (
        <Link
          href={href('journal', undefined, linkQuery)}
          className="self-start text-sm text-primary underline-offset-4 hover:underline"
        >
          See the trades behind it
        </Link>
      )}
    </li>
  );
}

/** The set fields of an insight's filter (its empty lists would clear the page's own). */
function dropEmpty(filter: Insight['filter']): Partial<Insight['filter']> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, value]) =>
      Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined,
    ),
  );
}

function RDistribution({ bins }: { bins: readonly HistogramBin[] }) {
  const max = Math.max(1, ...bins.map((bin) => bin.count));
  const label = (bin: HistogramBin) =>
    bin.from <= R_HISTOGRAM_MIN
      ? `${formatR(R_HISTOGRAM_MIN, true, 1)} or less`
      : bin.to > R_HISTOGRAM_MAX
        ? `${formatR(R_HISTOGRAM_MAX, true, 1)} or more`
        : `${formatR(bin.from, true, 1)} to ${formatR(bin.to, true, 1)}`;
  return (
    <figure className="flex flex-col gap-1">
      <div
        className="flex h-40 items-end gap-0.5 rounded-lg border bg-card p-2"
        role="img"
        aria-label={`Results in R, in half-R bins: ${bins
          .filter((bin) => bin.count > 0)
          .map((bin) => `${label(bin)}: ${bin.count}`)
          .join('; ')}.`}
      >
        {bins.map((bin) => (
          <div
            key={bin.from}
            className={cn('min-w-1 flex-1 rounded-t-sm', bin.from >= 0 ? 'bg-bull/70' : 'bg-bear/70')}
            style={{ height: `${(bin.count / max) * 100}%` }}
            title={`${label(bin)}: ${bin.count}`}
          />
        ))}
      </div>
      <figcaption className="flex justify-between text-xs text-muted-foreground">
        <span>{bins[0] ? formatR(bins[0].from, true, 1) : ''}</span>
        <span>0 R</span>
        <span>{bins.length > 0 ? formatR(bins[bins.length - 1]!.to, true, 1) : ''}</span>
      </figcaption>
    </figure>
  );
}

function BreakdownTable({ breakdown, title }: { breakdown: Breakdown; title: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <caption className="sr-only">
          Results by {title.toLowerCase()}. Rows with fewer than {breakdown.minSample} trades show the count only.
        </caption>
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {title}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Trades
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Win rate
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Expectancy
            </th>
            <th scope="col" className="hidden px-3 py-2 text-right font-medium sm:table-cell">
              Profit factor
            </th>
            <th scope="col" className="hidden px-3 py-2 text-right font-medium md:table-cell">
              Drawdown
            </th>
          </tr>
        </thead>
        <tbody>
          {breakdown.rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-4 text-center text-muted-foreground">
                None of these trades record it.
              </td>
            </tr>
          )}
          {breakdown.rows.map((row) => (
            <tr key={row.key} className="border-t">
              <th scope="row" className="px-3 py-2 text-left font-normal">
                {row.label}
              </th>
              <td className="numeric px-3 py-2 text-right">{row.n}</td>
              {row.stats ? (
                <>
                  <td className="numeric px-3 py-2 text-right">{formatPercent(row.stats.winRate.rate * 100, 0)}</td>
                  <td
                    className={cn(
                      'numeric px-3 py-2 text-right',
                      row.stats.expectancyR >= 0 ? 'text-bull' : 'text-bear',
                    )}
                  >
                    {formatR(row.stats.expectancyR)}
                  </td>
                  <td className="numeric hidden px-3 py-2 text-right sm:table-cell">
                    {row.stats.profitFactor === null ? '—' : row.stats.profitFactor.toFixed(2)}
                  </td>
                  <td className="numeric hidden px-3 py-2 text-right md:table-cell">
                    {row.stats.maxDrawdownR.toFixed(2)} R
                  </td>
                </>
              ) : (
                <td colSpan={4} className="px-3 py-2 text-right text-xs text-muted-foreground">
                  {breakdown.minSample - row.n} more {breakdown.minSample - row.n === 1 ? 'trade' : 'trades'} for rates
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The last 53 weeks, a square per day shaded by its net R (Blueprint §15.3 calendar heatmap). */
function CalendarHeatmap({ days, today }: { days: readonly CalendarDay[]; today: string }) {
  const byDate = new Map(days.map((day) => [day.date, day] as const));
  const end = Date.parse(`${today}T00:00:00Z`);
  const weekday = (new Date(end).getUTCDay() + 6) % 7;
  const start = end - (weekday + 52 * 7) * 86_400_000;
  const columns: string[][] = [];
  for (let time = start; time <= end; time += 86_400_000) {
    const date = new Date(time).toISOString().slice(0, 10);
    if ((columns[columns.length - 1]?.length ?? 7) === 7) columns.push([]);
    columns[columns.length - 1]!.push(date);
  }
  const tone = (day: CalendarDay | undefined) => {
    if (!day) return 'bg-muted/60';
    if (Math.abs(day.netR) < 0.05) return 'bg-muted-foreground/30';
    const level = Math.min(3, Math.ceil(Math.abs(day.netR)));
    return day.netR > 0
      ? ['', 'bg-bull/30', 'bg-bull/55', 'bg-bull/85'][level]!
      : ['', 'bg-bear/30', 'bg-bear/55', 'bg-bear/85'][level]!;
  };
  const active = days.filter((day) => Date.parse(`${day.date}T00:00:00Z`) >= start);
  return (
    <figure className="flex flex-col gap-2">
      <div className="overflow-x-auto pb-1">
        <div
          className="flex gap-0.5"
          role="img"
          aria-label={`The last 12 months: ${active.length} trading days, ${active.filter((day) => day.netR >= 0.05).length} green and ${active.filter((day) => day.netR <= -0.05).length} red.`}
        >
          {columns.map((column) => (
            <div key={column[0]} className="flex flex-col gap-0.5">
              {column.map((date) => {
                const day = byDate.get(date);
                return (
                  <span
                    key={date}
                    className={cn('size-2.5 rounded-[2px] sm:size-3', tone(day))}
                    title={`${formatInZone(Date.parse(`${date}T12:00:00Z`), 'UTC', 'EEE d MMM yyyy')}: ${day ? `${day.trades} ${day.trades === 1 ? 'trade' : 'trades'}, ${formatR(day.netR)}` : 'no trades'}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>{WEEKDAY_LABELS['1']} at the top; each column is a week.</span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] bg-bear/85" /> losing
          <span className="ml-2 size-2.5 rounded-[2px] bg-muted-foreground/30" /> flat
          <span className="ml-2 size-2.5 rounded-[2px] bg-bull/85" /> winning day
        </span>
      </figcaption>
    </figure>
  );
}
