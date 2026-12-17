'use client';

/** The rounds of a run: what each market was and how it scored. */

import { ChevronRight } from 'lucide-react';
import { ARCHETYPE_LABELS, CONDITION_LABELS } from '@/config/labels';
import type { LabRoundRecord } from '@/db/records';
import { cn } from '@/lib/cn';
import type { LabCatalog } from '../lib/rounds';
import { PASS_SCORE } from '../lib/storage';

export function scoreTone(score: number): string {
  return score >= 85
    ? 'text-success'
    : score >= PASS_SCORE
      ? 'text-foreground'
      : score >= 40
        ? 'text-warning'
        : 'text-destructive';
}

export function RoundList({
  rounds,
  catalog,
  selected,
  onSelect,
}: {
  rounds: readonly LabRoundRecord[];
  catalog: LabCatalog | null;
  selected?: number | null;
  onSelect?: (index: number) => void;
}) {
  return (
    <ol className="flex flex-col gap-2" aria-label="Rounds">
      {rounds.map((round, index) => {
        const title = catalog?.concepts.get(round.cell.conceptId)?.title ?? round.cell.conceptId;
        const body = (
          <>
            <span className="w-6 shrink-0 text-sm text-muted-foreground tabular-nums">{index + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{title}</span>
              <span className="block text-xs text-muted-foreground">
                {ARCHETYPE_LABELS[round.cell.archetype]} · {CONDITION_LABELS[round.cell.condition]}
              </span>
              <span className="mt-0.5 block text-xs text-pretty text-muted-foreground">{round.summary}</span>
            </span>
            <span className={cn('shrink-0 text-lg font-semibold tabular-nums', scoreTone(round.score))}>
              {round.score}
            </span>
            {onSelect && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
          </>
        );
        return (
          <li key={`${round.answeredAt}-${round.cell.conceptId}-${round.cell.seed}`}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={selected === index ? 'true' : undefined}
                aria-label={`Round ${index + 1}: ${title}, score ${round.score}`}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/50',
                  selected === index && 'border-primary',
                )}
              >
                {body}
              </button>
            ) : (
              <div className="flex items-start gap-3 rounded-lg border bg-card p-3">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
