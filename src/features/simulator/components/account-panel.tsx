'use client';

/**
 * The account: balance and equity, the day's result, costs and drawdown, and under prop rules a gauge per rule (how
 * much of each limit is used, how far the target is), the challenge's status and every breach so far.
 */

import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/controls';
import type { SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { ruleGauges } from '@/engines/execution/rules';
import { currentQuote } from '@/engines/execution/session';
import { equityAt } from '@/engines/execution/state';
import { cn } from '@/lib/cn';
import { formatBalance, formatMoney } from '../lib/format';

const CHALLENGE_LABELS = {
  active: 'In progress',
  passed: 'Passed',
  failed: 'Failed',
  abandoned: 'Ended early',
} as const;

function Row({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('tabular-nums', tone === 'up' && 'text-bull', tone === 'down' && 'text-bear')}>{value}</dd>
    </div>
  );
}

export function AccountPanel({ state, market }: { state: SimState; market: Market | null }) {
  const { account, config } = state;
  const currency = config.account.currency;
  const quote = market && state.revealed > 0 && state.marketOpen ? currentQuote(state, market) : null;
  const equity = quote ? equityAt(state, quote.bid, quote.costs.spread) : account.balance;
  const day = equity - account.dayStartBalance;
  const total = account.balance - config.account.startingBalance;
  const gauges = config.rules ? ruleGauges(state, config.rules, equity, currency) : [];

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="sim-account" className="flex flex-col gap-2">
        <h3 id="sim-account" className="text-sm font-semibold">
          Account
        </h3>
        <dl className="flex flex-col gap-1.5">
          <Row label="Balance" value={formatMoney(account.balance, currency)} />
          <Row label="Equity" value={formatMoney(equity, currency)} />
          <Row
            label={config.mode === 'challenge' ? 'Today' : 'Day'}
            value={formatMoney(day, currency, true)}
            tone={day > 0 ? 'up' : day < 0 ? 'down' : undefined}
          />
          <Row
            label="Since the start"
            value={formatMoney(total, currency, true)}
            tone={total > 0 ? 'up' : total < 0 ? 'down' : undefined}
          />
          <Row label="Commission paid" value={formatMoney(account.fees, currency)} />
          <Row label="Largest drawdown" value={formatMoney(account.maxDrawdown, currency)} />
          <Row label="High-water mark" value={formatBalance(account.highWaterMark, currency)} />
        </dl>
      </section>

      {config.rules && (
        <section aria-labelledby="sim-rules" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 id="sim-rules" className="text-sm font-semibold">
              {config.rules.name}
            </h3>
            {state.challenge && (
              <Badge
                variant={
                  state.challenge === 'passed' ? 'default' : state.challenge === 'failed' ? 'destructive' : 'outline'
                }
              >
                {CHALLENGE_LABELS[state.challenge]}
              </Badge>
            )}
          </div>
          {state.challengeReason && <p className="text-sm text-muted-foreground">{state.challengeReason}</p>}
          <ul className="flex flex-col gap-3">
            {gauges.map((gauge) => (
              <li key={gauge.id} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span>{gauge.label}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{gauge.detail}</span>
                </div>
                <Progress
                  value={Math.round(gauge.used * 100)}
                  aria-label={`${gauge.label}: ${gauge.detail}`}
                  className={cn(
                    gauge.tone === 'danger' && '[&>*]:bg-bear',
                    gauge.tone === 'warning' && '[&>*]:bg-amber-500',
                    gauge.tone === 'done' && '[&>*]:bg-bull',
                  )}
                />
              </li>
            ))}
          </ul>
          <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
            {config.rules.maxRiskPerTrade !== null && <li>At most {config.rules.maxRiskPerTrade}% risk a trade.</li>}
            {!config.rules.weekendHolding && <li>No positions over the weekend.</li>}
            {config.rules.newsRestriction && (
              <li>
                No new trades from {config.rules.newsRestriction.minutesBefore} minutes before to{' '}
                {config.rules.newsRestriction.minutesAfter} after high-impact news.
              </li>
            )}
            {config.rules.consistency && (
              <li>
                The best day may be at most {Math.round(config.rules.consistency.maxBestDayShare * 100)}% of the profit.
              </li>
            )}
          </ul>
        </section>
      )}

      {state.breaches.length > 0 && (
        <section aria-labelledby="sim-breaches" className="flex flex-col gap-2">
          <h3 id="sim-breaches" className="text-sm font-semibold">
            Rule events
          </h3>
          <ul className="flex flex-col gap-1.5">
            {state.breaches.map((breach) => (
              <li
                key={`${breach.ruleId}-${breach.at}`}
                className={cn(
                  'rounded-md border px-2.5 py-1.5 text-sm',
                  breach.severity === 'violation' && 'border-destructive/50 text-destructive',
                )}
              >
                {breach.message}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
