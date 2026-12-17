'use client';

/** The drills page: focused pattern-recognition runs of the Learning Lab, each with the best score so far. */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CONDITION_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { LabRunRecord } from '@/db/records';
import { useProfileStore } from '@/stores/profile-store';
import { DRILLS, runMatchesDrill } from '../lib/drills';

const LEVEL_LABELS = { foundation: 'Foundation', standard: 'Standard', institutional: 'Institutional' } as const;

export function DrillList() {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const [runs, setRuns] = useState<LabRunRecord[]>([]);

  useEffect(() => {
    if (!profileId) return;
    let alive = true;
    void getRepositories()
      .labRuns.all(profileId)
      .then((all) => alive && setRuns(all.filter((run) => run.finishedAt !== null && run.score !== null)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [profileId]);

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {DRILLS.map((drill) => {
        const mine = runs.filter((run) => runMatchesDrill(run, drill));
        const best = mine.reduce<number | null>((top, run) => Math.max(top ?? 0, run.score ?? 0), null);
        return (
          <li key={drill.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-medium">{drill.title}</h2>
              {best !== null ? <Badge>Best {Math.round(best)}%</Badge> : <Badge variant="outline">Not played</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">{drill.summary}</p>
            <p className="text-xs text-muted-foreground">
              {drill.rounds} rounds · {LEVEL_LABELS[drill.level]}
              {drill.condition ? ` · ${CONDITION_LABELS[drill.condition]}` : ''}
              {mine.length > 0 ? ` · played ${mine.length}×` : ''}
            </p>
            <div>
              <Button asChild size="sm">
                <Link href={href('drillPlay', undefined, { id: drill.id })}>Start drill</Link>
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
