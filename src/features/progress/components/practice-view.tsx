'use client';

/**
 * Quiz history: every self-check and quiz attempt with how it went, accuracy by question type, and the questions most
 * often missed. The first answer to each question of an attempt is the one that counts.
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import { formatProbability } from '@/lib/format';
import { formatInZone } from '@/lib/time';
import { practiceStats } from '@/engines/progress/practice';
import type { ProgressModel } from '../types';
import { QUESTION_TYPE_LABELS } from '../labels';
import { BarList } from './charts';
import { EmptyNote, Figure, Section } from './parts';

const PAGE = 15;
const STATUS_TEXT = { 'in-progress': 'In progress', finished: 'Finished', abandoned: 'Left part-way' } as const;

export function PracticeView({ model }: { model: ProgressModel }) {
  const stats = useMemo(() => practiceStats(model.loaded.sources.attempts, model.now), [model]);
  const [shown, setShown] = useState(PAGE);
  const finished = stats.attempts.filter((attempt) => attempt.status === 'finished').length;
  const conceptOf = (ids: readonly string[]) => (ids.length === 1 ? ids[0]! : null);

  if (stats.attempts.length === 0)
    return (
      <EmptyNote>
        No quizzes yet. Every concept has a self-check on its{' '}
        <Link href={href('concepts')} className="text-primary underline-offset-2 hover:underline">
          Practice tab
        </Link>
        ; your answers and scores appear here.
      </EmptyNote>
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="Questions answered"
          value={String(stats.questions)}
          caption={`${stats.distinctQuestions} different`}
        />
        <Figure
          label="Accuracy"
          value={stats.accuracy ? formatProbability(stats.accuracy.rate) : '–'}
          caption={
            stats.accuracy
              ? `${formatProbability(stats.accuracy.interval.lower)}–${formatProbability(stats.accuracy.interval.upper)} · n = ${stats.accuracy.n}`
              : null
          }
        />
        <Figure label="Quizzes finished" value={String(finished)} caption={`${stats.attempts.length} started`} />
        <Figure label="Perfect scores" value={String(stats.perfectAttempts)} caption="Every question right" />
      </div>

      <Section id="types-heading" title="By question type">
        <BarList
          label="Accuracy by question type"
          rows={Object.entries(stats.byType)
            .sort(([, a], [, b]) => b.answered - a.answered)
            .map(([type, cell]) => ({
              key: type,
              label: QUESTION_TYPE_LABELS[type] ?? type,
              share: cell.answered > 0 ? cell.correct / cell.answered : 0,
              value: `${Math.round((cell.correct / Math.max(1, cell.answered)) * 100)}%`,
              caption: `${cell.correct} of ${cell.answered}`,
              tone: 'bg-chart-3',
            }))}
        />
      </Section>

      <Section id="attempts-heading" title="History" description="Newest first. Open one to see each answer.">
        <ul className="flex flex-col gap-2">
          {stats.attempts.slice(0, shown).map((attempt) => {
            const conceptId = conceptOf(attempt.conceptIds);
            return (
              <li key={attempt.id} className="rounded-lg border">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{attempt.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatInZone(attempt.startedAt, model.zone, 'EEE d MMM yyyy, HH:mm')} ·{' '}
                        {STATUS_TEXT[attempt.status]}
                      </span>
                    </span>
                    <span className="numeric text-sm">
                      {attempt.correct}/{attempt.status === 'finished' ? attempt.total : attempt.answered}
                      {attempt.score !== null && (
                        <span
                          className={
                            attempt.score >= 70 ? 'ml-2 font-semibold text-success' : 'ml-2 font-semibold text-bear'
                          }
                        >
                          {attempt.score}%
                        </span>
                      )}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-2 border-t px-3 py-2.5">
                    <ol className="flex flex-col gap-1.5">
                      {attempt.items.map((item) => (
                        <li key={item.instanceId} className="flex items-start gap-2 text-sm">
                          {item.correct ? (
                            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-label="Right" />
                          ) : (
                            <X className="mt-0.5 size-4 shrink-0 text-bear" aria-label="Wrong" />
                          )}
                          <span className="min-w-0 flex-1">{item.stem}</span>
                          <span className="numeric shrink-0 text-xs text-muted-foreground">
                            {Math.round(item.timeMs / 1000)} s
                          </span>
                        </li>
                      ))}
                    </ol>
                    {conceptId && (
                      <Link
                        href={href('conceptTab', { concept: conceptId, tab: 'practice' })}
                        className="self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
                      >
                        Practise again
                      </Link>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
        {stats.attempts.length > shown && (
          <Button variant="outline" size="sm" className="self-start" onClick={() => setShown((value) => value + PAGE)}>
            Show {Math.min(PAGE, stats.attempts.length - shown)} more
          </Button>
        )}
      </Section>

      <Section id="missed-heading" title="Most missed" description="Questions you got wrong most often.">
        {stats.missed.length === 0 ? (
          <EmptyNote>Nothing missed yet.</EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y">
            {stats.missed.map((question) => (
              <li key={question.questionId} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">{question.stem}</span>
                <span className="numeric shrink-0 text-xs text-muted-foreground">
                  {question.correct} of {question.attempts} right
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
