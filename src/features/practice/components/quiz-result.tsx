'use client';

/**
 * A finished attempt: the score, the pass mark, how each concept went, and every question again with the answer given,
 * the key and the explanation. Works for quizzes, assessments and concept self-checks alike.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { EmptyState } from '@/components/common/empty-state';
import { StatTile } from '@/components/common/stat-tile';
import { QuestionCard } from '@/components/practice/question-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { loadPracticeLibrary } from '@/content-runtime/chunks';
import { conceptLibrary, navConcept } from '@/content-runtime/nav-catalog';
import { getRepositories } from '@/db/client';
import type { QuizAttemptRecord } from '@/db/records';
import type { LibraryId } from '@/engines/core';
import type { ContentNode } from '@/engines/content';
import { useProfileStore } from '@/stores/profile-store';
import type { PracticePageData } from '../types';

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; attempt: QuizAttemptRecord; md: Record<string, ContentNode[]> };

export function QuizResult({ data }: { data: PracticePageData }) {
  const params = useSearchParams();
  const attemptId = params.get('attempt');
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const [loaded, setLoaded] = useState<{ key: string; state: State } | null>(null);
  const key = `${profileId ?? ''}:${attemptId ?? ''}`;

  useEffect(() => {
    if (!attemptId || !profileId) return;
    const setState = (state: State) => setLoaded({ key, state });
    let alive = true;
    void (async () => {
      const attempt = await getRepositories().quizzes.get(attemptId);
      if (!alive) return;
      if (attempt?.profileId !== profileId) {
        setState({ status: 'missing' });
        return;
      }
      let md: Record<string, ContentNode[]> = {};
      if (data.chunks) {
        const libraries = new Set(
          attempt.assembled.items
            .flatMap((item) => item.tags.conceptIds)
            .map(conceptLibrary)
            .filter((library): library is LibraryId => library !== null),
        );
        const chunks = await Promise.all(
          [...libraries].map((library) => loadPracticeLibrary(data.chunks!.libraries[library]).catch(() => null)),
        );
        md = Object.assign(
          {},
          ...chunks.flatMap((chunk) => chunk?.concepts.map((concept) => concept.md) ?? []),
        ) as Record<string, ContentNode[]>;
      }
      if (alive) setState({ status: 'ready', attempt, md });
    })().catch(() => alive && setState({ status: 'missing' }));
    return () => {
      alive = false;
    };
  }, [attemptId, data.chunks, key, profileId]);

  const state: State =
    !attemptId || status === 'no-profile' || status === 'error'
      ? { status: 'missing' }
      : loaded?.key === key
        ? loaded.state
        : { status: 'loading' };

  if (state.status === 'loading')
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  if (state.status === 'missing')
    return (
      <EmptyState
        icon="quiz"
        title="No attempt to show"
        description="This link names an attempt that is not saved on this device or in this profile."
        action={{ label: 'Back to quizzes', href: href('quizzes') }}
      />
    );

  const { attempt, md } = state;
  const result = attempt.result;
  const responses = new Map(attempt.responses.map((response) => [response.instanceId, response]));
  const breakdown = Object.entries(result?.conceptBreakdown ?? {}).sort(
    (a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total,
  );
  const answered = attempt.responses.length;
  const correct = attempt.responses.filter((response) => response.correct).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{attempt.assembled.title}</p>
        <h2 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          <span className="numeric">{result?.score ?? 0}%</span>
          {result?.passed === true ? <Badge>Passed</Badge> : null}
          {result?.passed === false ? <Badge variant="outline">Pass mark {attempt.assembled.passScore}%</Badge> : null}
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile
          label="Correct"
          value={`${correct} of ${attempt.assembled.items.length}`}
          caption={null}
          tone="neutral"
        />
        <StatTile
          label="Answered"
          value={`${answered} of ${attempt.assembled.items.length}`}
          caption={answered < attempt.assembled.items.length ? 'Unanswered items score nothing' : null}
          tone="neutral"
        />
        <StatTile
          label="Time"
          value={`${Math.max(1, Math.round(((attempt.finishedAt ?? attempt.updatedAt) - attempt.startedAt) / 60_000))} min`}
          caption={null}
          tone="neutral"
        />
      </div>

      {breakdown.length > 0 ? (
        <section aria-labelledby="by-concept" className="flex flex-col gap-2">
          <h3 id="by-concept" className="text-base font-semibold">
            By concept
          </h3>
          <ul className="flex flex-col divide-y rounded-lg border text-sm">
            {breakdown.map(([conceptId, cell]) => (
              <li key={conceptId} className="flex items-center justify-between gap-3 px-3 py-2">
                <Link href={href('concept', { concept: conceptId })} className="truncate font-medium hover:underline">
                  {navConcept(conceptId)?.title ?? conceptId}
                </Link>
                <span className="numeric text-muted-foreground">
                  {cell.correct} / {cell.total}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="review" className="flex flex-col gap-3">
        <h3 id="review" className="text-base font-semibold">
          Review every question
        </h3>
        {attempt.assembled.items.map((item, index) => {
          const response = responses.get(item.instanceId);
          return (
            <QuestionCard
              key={item.instanceId}
              item={item}
              md={md}
              response={response?.response ?? null}
              onRespond={() => undefined}
              outcome={{
                correct: response?.correct ?? false,
                feedback: response ? response.feedback : 'Not answered.',
              }}
              onCheck={() => undefined}
              number={index + 1}
              total={attempt.assembled.items.length}
            />
          );
        })}
      </section>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={href('quizzes')}>Another quiz</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={href('flashcards')}>Review flashcards</Link>
        </Button>
      </div>
    </div>
  );
}
