'use client';

/**
 * The debrief (/simulator/debrief/?id=): the session's result in R and money, the equity curve, every trade on the
 * process-and-outcome grid, the costliest habits, each trade in review against its market's ground truth, the setups
 * each market offered (taken or not), and a journal draft to copy.
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { BookPlus, Check, ClipboardCopy, RotateCcw } from 'lucide-react';
import { EquityChart } from '@/components/charts/equity-chart';
import { ErrorPanel } from '@/components/common/error-panel';
import { StatTile } from '@/components/common/stat-tile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/feedback';
import { Skeleton } from '@/components/ui/misc';
import { Textarea } from '@/components/ui/textarea';
import { href } from '@/config/route-utils';
import { MISTAKE_LABELS, QUADRANT_INFO } from '@/engines/evaluation/debrief';
import { GOOD_PROCESS } from '@/engines/evaluation/process';
import { OUTCOME_QUADRANTS, type SetupOpportunity } from '@/engines/evaluation/types';
import type { Market } from '@/engines/execution/market';
import { SIMULATOR_MODE_INFO } from '@/engines/execution/presets';
import { cn } from '@/lib/cn';
import { useDebrief } from '../hooks/use-debrief';
import { useDebriefJournal } from '../hooks/use-debrief-journal';
import { useSessions } from '../hooks/use-sessions';
import type { LoadedDebrief } from '../lib/debrief';
import { checkOfTrade, followedPlan } from '../lib/gate';
import { formatMoney, formatPercent, formatR } from '../lib/format';
import { againConfig, newSeed } from '../lib/setup';
import type { SimulatorPageData } from '../types';
import { ChallengeBadge } from './challenge-badge';
import { MissingSession } from './missing-session';
import { SetupChart, TradeReview } from './trade-review';

/** The setup's chart, drawn only once opened (a challenge has up to 20 of them). */
function SetupDetails({ market, opportunity }: { market: Market; opportunity: SetupOpportunity }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-medium underline-offset-2 hover:underline">
        See it on the chart
      </summary>
      {open && (
        <div className="mt-2">
          <SetupChart market={market} opportunity={opportunity} />
        </div>
      )}
    </details>
  );
}

export function DebriefRoute({ data }: { data: SimulatorPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  if (!id) return <MissingSession action="Back to the simulator" />;
  return <DebriefLoader key={id} sessionId={id} data={data} />;
}

function DebriefLoader({ sessionId, data }: { sessionId: string; data: SimulatorPageData }) {
  const state = useDebrief(sessionId, data);
  if (state.status === 'loading')
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 p-4" aria-busy="true">
        <p className="text-sm text-muted-foreground">{state.message}</p>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  if (state.status === 'error')
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-4 p-6">
        <ErrorPanel title="The debrief could not be built" message={state.message} onRetry={state.retry} />
        <Button asChild variant="outline" className="self-start">
          <Link href={href('simulator')}>Back to the simulator</Link>
        </Button>
      </div>
    );
  return <Debrief loaded={state.loaded} sessionId={sessionId} data={data} />;
}

function Debrief({ loaded, sessionId, data }: { loaded: LoadedDebrief; sessionId: string; data: SimulatorPageData }) {
  const router = useRouter();
  const sessions = useSessions(1);
  const { state, debrief, stats, equity, markets, missing, outdated } = loaded;
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);
  const [againError, setAgainError] = useState<string | null>(null);
  const journal = useDebriefJournal(loaded, sessionId);
  const notJournaled = state.trades.filter((item) => !journal.captured.has(item.id)).length;
  const currency = state.config.account.currency;
  const pnl = state.account.balance - state.config.account.startingBalance;
  const running = state.status !== 'ended';
  const trade = state.trades[selected];
  const evaluation = debrief.evaluations[selected];
  // Trading by a playbook (R66): each entry's check at the ticket, and how the trades that followed the plan did.
  const playbook = state.config.playbook ?? null;
  const checks = loaded.record.result?.playbookChecks;
  const planOf = (item: (typeof state.trades)[number]) => (playbook ? checkOfTrade(checks, item) : null);
  const planned = state.trades.map((item) => ({ trade: item, check: planOf(item) }));
  const followed = planned.filter((item) => item.check && followedPlan(item.check));
  const against = planned.filter((item) => item.check && !followedPlan(item.check));
  const sumR = (items: typeof planned) => items.reduce((sum, item) => sum + item.trade.rMultiple, 0);
  const shares = planned.flatMap((item) => {
    const share = item.check?.checklist;
    return share === null || share === undefined ? [] : [share];
  });
  const selectedCheck = trade ? planOf(trade) : null;
  const quadrantCounts = Object.fromEntries(
    OUTCOME_QUADRANTS.map((quadrant) => [
      quadrant,
      debrief.evaluations.filter((item) => item.quadrant === quadrant).length,
    ]),
  );

  const again = async () => {
    if (!sessions.storage) return;
    try {
      const id = await sessions.storage.create(againConfig(state.config, data, newSeed()));
      router.push(href('simulatorSession', undefined, { id }));
    } catch {
      setAgainError('A new session could not be saved on this device.');
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(debrief.journalDraft);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 p-4 sm:p-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {SIMULATOR_MODE_INFO[state.config.mode].title} · {state.config.markets.length}{' '}
          {state.config.markets.length === 1 ? 'market' : state.config.mode === 'challenge' ? 'days' : 'markets'}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight">{state.config.name}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <ChallengeBadge status={state.challenge} />
          {running && <Badge variant="outline">Still running</Badge>}
        </div>
        <p className="text-sm text-pretty">{debrief.summary}</p>
        {running && (
          <Alert>
            <AlertDescription className="text-sm">
              The session is still running: this is the debrief so far.{' '}
              <Link
                href={href('simulatorSession', undefined, { id: sessionId })}
                className="underline underline-offset-2"
              >
                Resume it
              </Link>
              .
            </AlertDescription>
          </Alert>
        )}
        {missing.length > 0 && (
          <Alert>
            <AlertDescription className="text-sm">
              {missing.length === 1 ? 'One market' : `${missing.length} markets`} could not be loaded again; their
              trades are counted but not reviewed.
            </AlertDescription>
          </Alert>
        )}
        {outdated && (
          <Alert>
            <AlertDescription className="text-sm">
              This session was played on an earlier version of the market generator, so a regenerated market can differ
              from the one you traded, and the review may not match your trades.
            </AlertDescription>
          </Alert>
        )}
      </header>

      <section aria-label="Results" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Net result"
          value={formatR(debrief.netR)}
          caption={formatMoney(pnl, currency, true)}
          tone={debrief.netR > 0 ? 'positive' : debrief.netR < 0 ? 'negative' : 'neutral'}
        />
        <StatTile
          label="Trades"
          value={String(stats.n)}
          caption={`${stats.wins} won · ${stats.losses} lost · ${stats.breakeven} scratch`}
          tone="neutral"
        />
        <StatTile
          label="Win rate"
          value={stats.n > 0 ? formatPercent(stats.winRate.rate * 100, 0) : '–'}
          caption={
            stats.n > 0
              ? `n = ${stats.n} · 95% range ${Math.round(stats.winRate.interval.lower * 100)}–${Math.round(stats.winRate.interval.upper * 100)}%`
              : null
          }
          tone="neutral"
        />
        <StatTile
          label="Process"
          value={debrief.averageProcess === null ? '–' : `${debrief.averageProcess}/100`}
          caption={`good at ${GOOD_PROCESS} or more`}
          tone={
            debrief.averageProcess === null
              ? 'neutral'
              : debrief.averageProcess >= GOOD_PROCESS
                ? 'positive'
                : 'negative'
          }
        />
        <StatTile
          label="Expectancy"
          value={stats.n > 0 ? formatR(stats.expectancyR) : '–'}
          caption="average R a trade"
          tone={stats.expectancyR > 0 ? 'positive' : stats.expectancyR < 0 ? 'negative' : 'neutral'}
        />
        <StatTile
          label="Profit factor"
          value={stats.profitFactor === null ? '–' : stats.profitFactor.toFixed(2)}
          caption={stats.n === 0 ? null : stats.profitFactor === null ? 'no losing trades' : 'won ÷ lost'}
          tone="neutral"
        />
        <StatTile
          label="Deepest drawdown"
          value={`${stats.maxDrawdownR.toFixed(2)} R`}
          caption={`${formatMoney(state.account.maxDrawdown, currency)} of equity`}
          tone="neutral"
        />
        <StatTile
          label="Balance"
          value={formatMoney(state.account.balance, currency)}
          caption={`fees ${formatMoney(state.account.fees, currency)}`}
          tone="neutral"
        />
      </section>

      {equity.length > 0 && (
        <section aria-labelledby="debrief-equity" className="flex flex-col gap-2">
          <h2 id="debrief-equity" className="text-lg font-semibold">
            Equity
          </h2>
          <EquityChart points={equity} currency={currency} />
        </section>
      )}

      {debrief.evaluations.length > 0 && (
        <section aria-labelledby="debrief-grid" className="flex flex-col gap-3">
          <h2 id="debrief-grid" className="text-lg font-semibold">
            Process and outcome
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {OUTCOME_QUADRANTS.map((quadrant) => (
              <div
                key={quadrant}
                className={cn(
                  'flex flex-col gap-1 rounded-lg border p-3',
                  quadrant.startsWith('good') ? 'bg-bull/5' : 'bg-bear/5',
                )}
              >
                <p className="text-sm font-medium">{QUADRANT_INFO[quadrant].title}</p>
                <p className="text-2xl font-semibold tabular-nums">{quadrantCounts[quadrant]}</p>
                <p className="text-xs text-muted-foreground">{QUADRANT_INFO[quadrant].note}</p>
              </div>
            ))}
          </div>
          {debrief.mistakes.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">Habits that cost</h3>
              <ul className="flex flex-col gap-1">
                {debrief.mistakes.slice(0, 5).map((mistake) => (
                  <li key={mistake.tag} className="flex justify-between gap-2 text-sm">
                    <span>{MISTAKE_LABELS[mistake.tag]}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {mistake.count} {mistake.count === 1 ? 'trade' : 'trades'} · {formatR(mistake.costR)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {playbook && (
        <section aria-labelledby="debrief-playbook" className="flex flex-col gap-3">
          <h2 id="debrief-playbook" className="text-lg font-semibold">
            Playbook: {playbook.name} v{playbook.version}
          </h2>
          {followed.length + against.length === 0 ? (
            <p className="text-sm text-muted-foreground">No entry was placed through the playbook’s checklist.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <StatTile
                label="Followed the plan"
                value={`${followed.length} of ${followed.length + against.length}`}
                caption={followed.length > 0 ? `${formatR(sumR(followed))} in all` : null}
                tone={followed.length > 0 && sumR(followed) >= 0 ? 'positive' : 'neutral'}
              />
              <StatTile
                label="Against the plan"
                value={String(against.length)}
                caption={against.length > 0 ? `${formatR(sumR(against))} in all` : null}
                tone={against.length > 0 && sumR(against) < 0 ? 'negative' : 'neutral'}
              />
              <StatTile
                label="Checklist ticked"
                value={
                  shares.length > 0
                    ? formatPercent(shares.reduce((sum, share) => sum + share, 0) / shares.length, 0)
                    : '–'
                }
                caption="on average at the ticket"
                tone="neutral"
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            A trade followed the plan when its checklist was complete and the market met the version’s rules at the
            ticket. Add the trades to the journal to count them in the playbook’s figures.
          </p>
        </section>
      )}

      {state.trades.length > 0 && (
        <section aria-labelledby="debrief-trades" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="debrief-trades" className="text-lg font-semibold">
              Trades
            </h2>
            {journal.available ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void journal.addAll()}
                disabled={notJournaled === 0 || journal.pending.size > 0}
              >
                <BookPlus aria-hidden />
                {notJournaled === 0
                  ? 'All in the journal'
                  : journal.pending.size > 0
                    ? 'Adding to the journal…'
                    : `Add ${notJournaled === state.trades.length ? 'all' : notJournaled} to the journal`}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Create a profile to journal these trades.</p>
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <caption className="sr-only">Every trade of the session; choose one to review it.</caption>
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    #
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Trade
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Result
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Process
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Exit
                  </th>
                  {playbook && (
                    <th scope="col" className="px-3 py-2 text-left font-medium">
                      Plan
                    </th>
                  )}
                  {journal.available && (
                    <th scope="col" className="px-3 py-2 text-left font-medium">
                      Journal
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {state.trades.map((item, index) => {
                  const score = debrief.evaluations[index];
                  return (
                    <tr key={item.id} className={cn('border-t', index === selected && 'bg-accent/60')}>
                      <td className="px-3 py-2 tabular-nums">{index + 1}</td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="text-left underline-offset-2 hover:underline"
                          aria-pressed={index === selected}
                          onClick={() => setSelected(index)}
                        >
                          {item.direction === 'long' ? 'Long' : 'Short'} {item.instrument}
                          {state.config.markets.length > 1 && ` · market ${item.market + 1}`}
                        </button>
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          item.rMultiple >= 0 ? 'text-bull' : 'text-bear',
                        )}
                      >
                        {formatR(item.rMultiple)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {score && score.process.checks.length > 0 ? score.process.total : '–'}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{item.exitReason.replace('-', ' ')}</td>
                      {playbook && <PlanCell check={planOf(item)} />}
                      {journal.available && (
                        <td className="px-3 py-2">
                          {journal.captured.has(item.id) ? (
                            <Link
                              href={href('journalEntry', undefined, { id: journal.captured.get(item.id)! })}
                              className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline"
                              aria-label={`Open trade ${index + 1} in the journal`}
                            >
                              <Check className="size-3.5" aria-hidden />
                              Open
                            </Link>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              disabled={journal.pending.has(item.id)}
                              aria-label={`Journal trade ${index + 1}`}
                              onClick={() => void journal.add(index)}
                            >
                              <BookPlus aria-hidden />
                              {journal.pending.has(item.id) ? 'Adding…' : 'Journal'}
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {selectedCheck && (selectedCheck.failed.length > 0 || selectedCheck.override) && (
            <Alert>
              <AlertDescription className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Trade {selected + 1} at the ticket</span>
                {selectedCheck.override && (
                  <span>Placed against the plan with {selectedCheck.checklist ?? 0}% of the checklist ticked.</span>
                )}
                {selectedCheck.failed.map((line) => (
                  <span key={line}>Rule not met: {line}</span>
                ))}
              </AlertDescription>
            </Alert>
          )}
          {trade && evaluation && (
            <TradeReview
              key={trade.id}
              trade={trade}
              evaluation={evaluation}
              market={markets[trade.market] ?? null}
              index={selected}
            />
          )}
        </section>
      )}

      {debrief.opportunities.length > 0 && (
        <section aria-labelledby="debrief-setups" className="flex flex-col gap-3">
          <h2 id="debrief-setups" className="text-lg font-semibold">
            The setups
          </h2>
          <ul className="flex flex-col gap-2">
            {debrief.opportunities.map((item) => {
              const market = markets[item.market];
              const precision = market?.instrument.pricePrecision ?? 5;
              return (
                <li key={item.market} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      Market {item.market + 1}: {item.conceptId ? loaded.conceptTitle(item.conceptId) : 'setup'}
                    </span>
                    <span className="flex gap-1">
                      <Badge variant={item.taken ? 'default' : 'outline'}>{item.taken ? 'Taken' : 'Not taken'}</Badge>
                      <Badge variant="secondary">{item.outcome === 'target' ? 'Reached its target' : 'Failed'}</Badge>
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    {item.direction === 'long' ? 'Long' : 'Short'} at{' '}
                    <span className="font-mono">{item.entry.toFixed(precision)}</span>, stop{' '}
                    <span className="font-mono">{item.stop.toFixed(precision)}</span>, target{' '}
                    <span className="font-mono">{item.target.toFixed(precision)}</span>: {item.rewardR.toFixed(1)} R.
                  </p>
                  {market && <SetupDetails market={market} opportunity={item} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="debrief-journal" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 id="debrief-journal" className="text-lg font-semibold">
            Journal draft
          </h2>
          <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>
            <ClipboardCopy aria-hidden />
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <Textarea
          readOnly
          value={debrief.journalDraft}
          rows={12}
          aria-label="Journal draft in Markdown"
          className="font-mono text-xs"
        />
        <p className="text-xs text-muted-foreground">
          The session as Markdown: the trades with what worked and what to work on, the setups not taken and the
          lessons. Paste it into a daily review, or add each trade to the journal with its context from the table above.
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void again()} disabled={!sessions.storage}>
          <RotateCcw aria-hidden />
          {state.config.mode === 'backtest' ? 'Trade the same bars again' : 'Again with new markets'}
        </Button>
        <Button asChild variant="outline">
          <Link href={href('simulator')}>Back to the simulator</Link>
        </Button>
      </div>
      {againError && (
        <p role="alert" className="text-sm text-destructive">
          {againError}
        </p>
      )}
    </div>
  );
}

function PlanCell({ check }: { check: ReturnType<typeof checkOfTrade> }) {
  if (!check) return <td className="px-3 py-2 text-xs text-muted-foreground">–</td>;
  const ok = followedPlan(check);
  return (
    <td className={cn('px-3 py-2 text-xs', ok ? 'text-bull' : 'text-bear')}>
      {ok ? 'Followed' : check.override ? 'Against plan' : 'Rule not met'}
      {check.verdict === 'unknown' && ok && <span className="text-muted-foreground"> (rules unclear)</span>}
    </td>
  );
}
