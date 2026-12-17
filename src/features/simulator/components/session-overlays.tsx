'use client';

/**
 * Cards over the chart: a guided session's turn of the story, the end of a market (a trading day in a challenge)
 * with its result and the next one, and the end of the session with the way to its debrief.
 */

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowRight, BookOpenCheck, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import type { SimState } from '@/engines/execution/events';
import type { GuidedStep, MarketBreak } from '../lib/controller';
import { formatBalance, formatMoney, formatR } from '../lib/format';
import { ChallengeBadge } from './challenge-badge';

function Card({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className="pointer-events-auto mx-auto flex w-full max-w-md flex-col gap-3 rounded-xl border bg-card/95 p-4 shadow-lg outline-none backdrop-blur"
    >
      {children}
    </section>
  );
}

export function GuidedCard({ step, onContinue }: { step: GuidedStep; onContinue: () => void }) {
  return (
    <Card label="What just happened">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">What just happened</p>
      <p className="text-sm">{step.text}</p>
      <Button type="button" onClick={onContinue} className="self-end">
        Continue
        <ArrowRight aria-hidden />
      </Button>
    </Card>
  );
}

export function BreakCard({
  state,
  summary,
  onNext,
  loading,
}: {
  state: SimState;
  summary: MarketBreak;
  onNext: () => void;
  loading: boolean;
}) {
  const challenge = state.config.mode === 'challenge';
  const noun = challenge ? 'Day' : 'Market';
  const net = summary.trades.reduce((sum, trade) => sum + trade.rMultiple, 0);
  return (
    <Card label={`${noun} ${summary.index + 1} complete`}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {noun} {summary.index + 1} of {state.config.markets.length} complete
      </p>
      <p className="text-lg font-semibold tabular-nums">
        {formatMoney(summary.pnl, state.config.account.currency, true)}
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          {summary.trades.length} {summary.trades.length === 1 ? 'trade' : 'trades'}
          {summary.trades.length > 0 && `, ${formatR(net)}`}
        </span>
      </p>
      <p className="text-sm text-muted-foreground">
        Balance {formatBalance(summary.balance, state.config.account.currency)}.
        {challenge && state.config.rules?.profitTarget && ' The target and the limits carry on into tomorrow.'}
      </p>
      {summary.next !== null && (
        <Button type="button" onClick={onNext} disabled={loading} className="self-end">
          {noun} {summary.next + 1}
          <ArrowRight aria-hidden />
        </Button>
      )}
    </Card>
  );
}

const END_REASONS = {
  user: 'You ended the session.',
  'data-end': 'The market data has run out.',
  'rule-failure': 'A rule was broken.',
  'target-reached': 'The profit target was reached.',
} as const;

export function EndedCard({ state, sessionId }: { state: SimState; sessionId: string }) {
  const net = state.trades.reduce((sum, trade) => sum + trade.rMultiple, 0);
  const pnl = state.account.balance - state.config.account.startingBalance;
  return (
    <Card label="Session over">
      <div className="flex items-center gap-2">
        <Flag aria-hidden className="size-4" />
        <p className="text-sm font-semibold">Session over</p>
        <ChallengeBadge status={state.challenge} />
      </div>
      <p className="text-sm text-muted-foreground">
        {state.challengeReason ?? (state.endReason ? END_REASONS[state.endReason] : '')}
      </p>
      <p className="text-sm tabular-nums">
        {state.trades.length} {state.trades.length === 1 ? 'trade' : 'trades'}, {formatR(net)},{' '}
        {formatMoney(pnl, state.config.account.currency, true)}
      </p>
      <Button asChild className="self-end">
        <Link href={href('simulatorDebrief', undefined, { id: sessionId })}>
          <BookOpenCheck aria-hidden />
          Open the debrief
        </Link>
      </Button>
    </Card>
  );
}
