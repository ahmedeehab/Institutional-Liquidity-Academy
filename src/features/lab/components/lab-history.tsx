'use client';

/** The active profile's lab runs: those left part-way, to continue, and the latest finished ones, to review. */

import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, History } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { LabRunRecord } from '@/db/records';
import type { LabId } from '@/engines/lab/types';
import { cn } from '@/lib/cn';
import { useProfileStore } from '@/stores/profile-store';
import { scoreTone } from './run-rounds';
import { LabIcon } from './lab-icon';

const DATE = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const RECENT = 6;

export function LabHistory({ labs, lab }: { labs: { id: LabId; title: string }[]; lab?: LabId }) {
  const profileId = useProfileStore((state) => state.profile?.id ?? null);
  const profileStatus = useProfileStore((state) => state.status);
  const data = useLiveQuery(
    async () => {
      if (!profileId) return null;
      const repos = getRepositories();
      const [unfinished, recent] = await Promise.all([
        repos.labRuns.unfinished(profileId),
        lab
          ? repos.labRuns.byLab(profileId, lab)
          : repos.labRuns.recent(profileId, { limit: RECENT, cursor: null }).then((page) => page.items),
      ]);
      return {
        unfinished: unfinished.filter((run) => !lab || run.lab === lab).slice(0, 3),
        recent: recent.slice(0, RECENT),
        best: lab ? Math.max(0, ...recent.map((run) => run.score ?? 0)) : null,
        played: lab ? recent.length : null,
      };
    },
    [profileId, lab],
    undefined,
  );
  const title = (id: LabId) => labs.find((item) => item.id === id)?.title ?? id;

  if (profileStatus === 'no-profile' || profileStatus === 'error') return null;
  if (data === undefined || profileStatus !== 'ready')
    return <Skeleton className="h-24 w-full rounded-xl" aria-label="Loading your runs" />;
  if (!data || (data.unfinished.length === 0 && data.recent.length === 0))
    return (
      <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <History className="size-4 shrink-0" aria-hidden />
        Your runs will appear here, with their scores, so you can review every round.
      </p>
    );

  return (
    <section aria-labelledby="lab-history" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="lab-history" className="text-lg font-semibold">
          Your runs
        </h2>
        {data.best !== null && data.played !== null && data.played > 0 && (
          <p className="text-sm text-muted-foreground">
            {data.played} finished · best <span className={cn('font-semibold', scoreTone(data.best))}>{data.best}</span>
          </p>
        )}
      </div>
      {data.unfinished.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Runs to continue">
          {data.unfinished.map((run) => (
            <li key={run.id}>
              <Link
                href={href('labPlay', undefined, { run: run.id })}
                className="flex items-center gap-3 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm hover:border-primary"
              >
                <LabIcon lab={run.lab} className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">Continue: {title(run.lab)}</span>
                  <span className="block text-xs text-muted-foreground">
                    Round {run.rounds.length + 1} of {run.settings.rounds} · {DATE.format(run.updatedAt)}
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.recent.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Finished runs">
          {data.recent.map((run) => (
            <li key={run.id}>
              <RunLink run={run} title={title(run.lab)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RunLink({ run, title }: { run: LabRunRecord; title: string }) {
  return (
    <Link
      href={href('labRun', undefined, { id: run.id })}
      className="flex items-center gap-3 rounded-lg border bg-card p-3 text-sm hover:border-primary/50"
    >
      <LabIcon lab={run.lab} className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">
          {DATE.format(run.finishedAt ?? run.updatedAt)} · {run.settings.rounds} rounds
        </span>
      </span>
      <Badge variant="outline" className="capitalize">
        {run.settings.level}
      </Badge>
      <span className={cn('w-10 text-right text-lg font-semibold tabular-nums', scoreTone(run.score ?? 0))}>
        {run.score ?? '–'}
      </span>
    </Link>
  );
}
