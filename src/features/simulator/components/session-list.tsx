'use client';

/**
 * The profile's sessions, newest first: a running one resumes where it was left, a finished one opens its debrief.
 * Each shows its mode, how far it got and its result so far.
 */

import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import type { SimSessionRecord } from '@/db/records';
import { SIMULATOR_MODE_INFO } from '@/engines/execution/presets';
import { formatMoney, formatR } from '../lib/format';
import { ChallengeBadge } from './challenge-badge';
import type { SessionsState } from '../hooks/use-sessions';

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function SessionRow({ session, onRemove }: { session: SimSessionRecord; onRemove: () => Promise<void> }) {
  const ended = session.status === 'ended';
  const result = session.result;
  const markets = session.config.markets.length;
  const played = result?.marketsPlayed ?? (session.snapshot ? session.snapshot.state.marketIndex + 1 : 0);
  const challenge = result?.challengeStatus ?? null;
  return (
    <li className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-medium">{session.name}</p>
          <p className="text-xs text-muted-foreground">
            {SIMULATOR_MODE_INFO[session.mode].title} · {DATE.format(session.createdAt)}
            {markets > 1 &&
              ` · ${Math.max(0, played)} of ${markets} ${session.mode === 'challenge' ? 'days' : 'markets'}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ChallengeBadge status={challenge} short />
          {!ended && <Badge variant="outline">In progress</Badge>}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs tabular-nums text-muted-foreground">
          {result && result.trades > 0
            ? `${result.trades} ${result.trades === 1 ? 'trade' : 'trades'} · ${formatR(result.netR)} · ${formatMoney(result.netPnl, 'USD', true)}${result.averageProcess !== null ? ` · process ${result.averageProcess}` : ''}`
            : 'No trades yet'}
        </p>
        <div className="flex items-center gap-1">
          <Button asChild size="sm" variant={ended ? 'outline' : 'default'}>
            <Link
              href={
                ended
                  ? href('simulatorDebrief', undefined, { id: session.id })
                  : href('simulatorSession', undefined, { id: session.id })
              }
            >
              {ended ? 'Debrief' : 'Resume'}
            </Link>
          </Button>
          <ConfirmDialog
            title="Delete this session?"
            description="Its trades and debrief are deleted from this device."
            confirmLabel="Delete"
            destructive
            requireTyping={null}
            onConfirm={onRemove}
            trigger={
              <Button size="icon" variant="ghost" aria-label={`Delete ${session.name}`}>
                <Trash2 aria-hidden />
              </Button>
            }
          />
        </div>
      </div>
    </li>
  );
}

export function SessionList({ sessions, limit }: { sessions: SessionsState; limit?: number }) {
  const list = sessions.sessions;
  return (
    <section aria-labelledby="sim-sessions" className="flex flex-col gap-3">
      <h2 id="sim-sessions" className="text-lg font-semibold">
        Your sessions
      </h2>
      {sessions.error ? (
        <p className="text-sm text-destructive">{sessions.error}</p>
      ) : list === null ? (
        <Skeleton className="h-24 w-full rounded-lg" />
      ) : list.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No sessions yet. Each one is saved as you play, so you can leave and resume it.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, limit).map((session) => (
            <SessionRow key={session.id} session={session} onRemove={() => sessions.remove(session.id)} />
          ))}
        </ul>
      )}
      {sessions.storage && !sessions.storage.durable && (
        <p className="text-xs text-muted-foreground">
          No profile is active, so sessions last until this tab reloads.{' '}
          <Link href={href('onboarding')} className="underline underline-offset-2">
            Create a profile
          </Link>{' '}
          to keep them.
        </p>
      )}
    </section>
  );
}
