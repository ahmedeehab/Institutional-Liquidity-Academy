'use client';

/**
 * A concept lesson's checkpoint: its text questions, answered one after another with immediate feedback. Answers are
 * saved as one attempt (and kept with the lesson's progress), so they count toward mastery like any quiz.
 */

import { useMemo, useRef, useState } from 'react';
import { QuestionCard, type QuestionOutcome } from '@/components/practice/question-card';
import type { ContentNode, QuestionItem } from '@/engines/content';
import { isTextQuestion, toInstance } from '@/engines/quiz/assemble';
import { scoreTextResponse } from '@/engines/quiz/score';
import type { QuestionInstance, QuestionResponse } from '@/engines/quiz';
import { newId } from '@/lib/ids';
import { recordLessonProgress, recordPracticeAnswer } from '@/lib/progress-record';

export interface LessonCheckpointProps {
  lessonId: string;
  moduleId: string;
  trackId: string;
  conceptId: string;
  conceptTitle: string;
  questions: QuestionItem[];
  md: Record<string, ContentNode[]>;
}

export function LessonCheckpoint(props: LessonCheckpointProps) {
  const { lessonId, moduleId, trackId, conceptId, conceptTitle, questions, md } = props;
  const items = useMemo(
    () =>
      questions
        .filter(isTextQuestion)
        .map((question, index) => toInstance(question, 1 + index, question.explanation))
        .filter((item): item is QuestionInstance => item !== null),
    [questions],
  );
  const [responses, setResponses] = useState<Record<string, QuestionResponse>>({});
  const [outcomes, setOutcomes] = useState<Record<string, QuestionOutcome>>({});
  const [attempt] = useState(() => ({ id: newId(), startedAt: Date.now() }));
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  if (items.length === 0) return null;
  const correct = Object.values(outcomes).filter((outcome) => outcome.correct).length;
  const answered = Object.keys(outcomes).length;

  const check = (item: QuestionInstance) => {
    const response = responses[item.instanceId];
    if (!response || outcomes[item.instanceId]) return;
    const scored = scoreTextResponse(item, response);
    setOutcomes((value) => ({ ...value, [item.instanceId]: { correct: scored.correct, feedback: scored.feedback } }));
    queueRef.current = queueRef.current
      .then(() =>
        recordPracticeAnswer({
          conceptId,
          conceptTitle,
          attemptId: attempt.id,
          startedAt: attempt.startedAt,
          questions: [],
          questionId: item.instanceId,
          response,
          correct: scored.correct,
          timeMs: 0,
          quiz: {
            quizId: `lesson:${lessonId}`,
            mode: 'practice',
            title: `${conceptTitle}: lesson checkpoint`,
            passScore: 70,
            timeLimitSec: null,
            items,
          },
        }),
      )
      .then(() =>
        recordLessonProgress({
          lessonId,
          moduleId,
          trackId,
          conceptIds: [conceptId],
          action: 'open',
          checkpoint: { [item.instanceId]: scored.correct },
        }),
      );
  };

  return (
    <section aria-labelledby="checkpoint" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="checkpoint" className="text-base font-semibold">
          Checkpoint
        </h2>
        <span className="numeric text-sm text-muted-foreground" aria-live="polite">
          {answered === 0 ? `${items.length} questions` : `${correct} of ${answered} correct`}
        </span>
      </div>
      {items.map((item, index) => (
        <QuestionCard
          key={item.instanceId}
          item={item}
          md={md}
          response={responses[item.instanceId] ?? null}
          onRespond={(response) => setResponses((value) => ({ ...value, [item.instanceId]: response }))}
          outcome={outcomes[item.instanceId] ?? null}
          onCheck={() => check(item)}
          number={index + 1}
          total={items.length}
        />
      ))}
    </section>
  );
}
