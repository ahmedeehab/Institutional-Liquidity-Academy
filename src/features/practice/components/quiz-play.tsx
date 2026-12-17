'use client';

/** The quiz player page: reads the quiz from the link (daily, or custom with scope, count, timing and seed). */

import { useSearchParams } from 'next/navigation';
import { EmptyState } from '@/components/common/empty-state';
import { QuizSession } from '@/components/practice/quiz-session';
import { href } from '@/config/route-utils';
import { LIBRARY_LABELS } from '@/config/labels';
import { scopeFromParam, scopeTitle, seedFromText } from '@/lib/practice-content';
import { todayKey } from '../lib/dates';
import type { PracticePageData } from '../types';

const SECONDS_PER_QUESTION = 45;

export function QuizPlay({ data }: { data: PracticePageData }) {
  const params = useSearchParams();
  const id = params.get('id') ?? 'custom';

  if (id === 'daily') {
    const day = todayKey();
    return (
      <QuizSession
        chunks={data.chunks}
        scope={{ kind: 'all' }}
        quizId={`daily:${day}`}
        title={`Daily quiz, ${day}`}
        mode="daily"
        count={10}
        seed={seedFromText(`daily:${day}`)}
        timeLimitSec={null}
        passScore={70}
      />
    );
  }

  const scope = scopeFromParam(params.get('scope'));
  const count = Math.min(50, Math.max(5, Number(params.get('count')) || 10));
  const timed = params.get('timed') === '1';
  const seedParam = Number(params.get('seed'));
  const seed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : 1;
  if (!scope)
    return (
      <EmptyState
        icon="quiz"
        title="This quiz link is not valid"
        description="It names a library or concept the academy does not know."
        action={{ label: 'Back to quizzes', href: href('quizzes') }}
      />
    );
  return (
    <QuizSession
      chunks={data.chunks}
      scope={scope}
      quizId={`custom:${params.get('scope') ?? 'all'}:${seed}`}
      title={`${scopeTitle(scope, LIBRARY_LABELS)}: ${count} questions${timed ? ', timed' : ''}`}
      mode={timed ? 'timed-exam' : 'practice'}
      count={count}
      seed={seed}
      timeLimitSec={timed ? count * SECONDS_PER_QUESTION : null}
      passScore={70}
    />
  );
}
