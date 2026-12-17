'use client';

/** A module's assessment: a quiz on its concepts (pass mark 70%), the same questions all day. */

import { useState } from 'react';
import { QuizSession } from '@/components/practice/quiz-session';
import type { PracticeChunkIndex } from '@/content-runtime/library-types';
import { seedFromText } from '@/lib/practice-content';

export function ModuleAssessment({
  chunks,
  trackId,
  moduleId,
  title,
  count,
  conceptIds,
}: {
  chunks: PracticeChunkIndex | null;
  trackId: string;
  moduleId: string;
  title: string;
  count: number;
  conceptIds: string[];
}) {
  const [day] = useState(() => new Date().toISOString().slice(0, 10));
  return (
    <QuizSession
      chunks={chunks}
      scope={{ kind: 'concepts', ids: conceptIds, title }}
      quizId={`assessment:${trackId}/${moduleId}`}
      title={`${title}: module assessment`}
      mode="assessment"
      count={count}
      seed={seedFromText(`assessment:${moduleId}:${day}`)}
      timeLimitSec={null}
      passScore={70}
    />
  );
}
