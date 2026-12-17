'use client';

/**
 * Loads the practice chunks a quiz needs, assembles it from the scope with a seed, and plays it. When it ends, the
 * learner goes to the result page of the saved attempt. Used by Practice (daily and custom quizzes) and by the
 * module assessments of the curriculum.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorPanel } from '@/components/common/error-panel';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import type { PracticeChunkIndex } from '@/content-runtime/library-types';
import type { ContentNode, QuizMode } from '@/engines/content';
import { assembleQuiz } from '@/engines/quiz/assemble';
import type { AssembledQuiz } from '@/engines/quiz';
import { loadScopeConcepts, mergedMarkdown, type PracticeScope } from '@/lib/practice-content';
import { QuizRunner } from './quiz-runner';

export interface QuizSessionProps {
  chunks: PracticeChunkIndex | null;
  scope: PracticeScope;
  quizId: string;
  title: string;
  mode: QuizMode;
  count: number;
  seed: number;
  timeLimitSec: number | null;
  passScore: number;
}

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty' }
  | { status: 'ready'; quiz: AssembledQuiz; md: Record<string, ContentNode[]>; titles: Record<string, string> };

export function QuizSession(props: QuizSessionProps) {
  const { chunks, scope, quizId, title, mode, count, seed, timeLimitSec, passScore } = props;
  const router = useRouter();
  const [retry, setRetry] = useState(0);
  const scopeKey = JSON.stringify(scope);
  const requestKey = JSON.stringify([scopeKey, quizId, title, mode, count, seed, timeLimitSec, passScore, retry]);
  const [loaded, setLoaded] = useState<{ key: string; state: State } | null>(null);

  useEffect(() => {
    if (!chunks) return;
    let alive = true;
    loadScopeConcepts(chunks, JSON.parse(scopeKey) as PracticeScope)
      .then((concepts) => {
        if (!alive) return;
        const quiz = assembleQuiz(
          concepts.flatMap((concept) => concept.questions),
          { quizId, title, mode, count, seed, now: Date.now(), timeLimitSec, passScore },
        );
        setLoaded({
          key: requestKey,
          state:
            quiz.items.length === 0
              ? { status: 'empty' }
              : {
                  status: 'ready',
                  quiz,
                  md: mergedMarkdown(concepts),
                  titles: Object.fromEntries(concepts.map((concept) => [concept.id, concept.title])),
                },
        });
      })
      .catch((error: unknown) => {
        if (alive)
          setLoaded({
            key: requestKey,
            state: { status: 'error', message: error instanceof Error ? error.message : String(error) },
          });
      });
    return () => {
      alive = false;
    };
  }, [chunks, scopeKey, quizId, title, mode, count, seed, timeLimitSec, passScore, requestKey]);

  const state: State = !chunks
    ? { status: 'error', message: 'The library was built without its practice content.' }
    : loaded?.key === requestKey
      ? loaded.state
      : { status: 'loading' };

  if (state.status === 'loading')
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  if (state.status === 'error')
    return (
      <ErrorPanel
        title="The quiz could not be prepared"
        message={state.message}
        onRetry={() => setRetry((value) => value + 1)}
      />
    );
  if (state.status === 'empty')
    return (
      <EmptyState
        icon="quiz"
        title="No questions here"
        description="This selection has no questions that can be answered in a quiz."
        action={{ label: 'Back to quizzes', href: href('quizzes') }}
      />
    );
  return (
    <QuizRunner
      quiz={state.quiz}
      md={state.md}
      conceptTitles={state.titles}
      onFinish={(attemptId) => router.push(href('quizResult', undefined, { attempt: attemptId }))}
    />
  );
}
