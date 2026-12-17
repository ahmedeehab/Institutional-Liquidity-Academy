'use client';

/** The end of a run: the score, what it means, and where to go next. */

import Link from 'next/link';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import type { LabRoundRecord } from '@/db/records';
import type { LabRunSettings } from '@/engines/lab/types';
import { cn } from '@/lib/cn';
import type { LabCatalog } from '../lib/rounds';
import { PASS_SCORE, runScore } from '../lib/storage';
import { RoundList, scoreTone } from './run-rounds';

export function verdict(score: number): string {
  if (score >= 85) return 'An institutional reading. Try the next level up.';
  if (score >= PASS_SCORE) return 'A solid run. Review the rounds that scored below 70.';
  if (score >= 40) return 'Getting there. Review the rounds you missed, then play again.';
  return 'Start at foundation level, and open the lab’s guide for what each part checks.';
}

export function RunSummary({
  settings,
  rounds,
  catalog,
  runId,
  onPlayAgain,
}: {
  settings: LabRunSettings;
  rounds: readonly LabRoundRecord[];
  catalog: LabCatalog | null;
  /** Set when the run is saved, for the review link. */
  runId: string | null;
  onPlayAgain: () => void;
}) {
  const score = runScore(rounds);
  return (
    <section aria-label="Run results" className="flex flex-col gap-4">
      <div className="flex flex-col justify-between gap-4 rounded-lg border bg-card p-5 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-medium text-muted-foreground">Your score</h2>
          <p className={cn('text-4xl font-semibold tabular-nums', scoreTone(score))}>
            {score}
            <span className="text-base font-normal text-muted-foreground"> / 100</span>
          </p>
          <p className="text-sm text-pretty text-muted-foreground">{verdict(score)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onPlayAgain}>
            <RotateCcw aria-hidden /> New run
          </Button>
          {runId && (
            <Button asChild variant="outline">
              <Link href={href('labRun', undefined, { id: runId })}>Review the rounds</Link>
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link href={href('labGuide', { lab: settings.lab })}>
              <SlidersHorizontal aria-hidden /> Change settings
            </Link>
          </Button>
        </div>
      </div>
      <RoundList rounds={rounds} catalog={catalog} />
    </section>
  );
}
