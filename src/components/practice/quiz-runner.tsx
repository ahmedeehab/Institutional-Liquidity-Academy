'use client';

/**
 * Plays an assembled quiz one question at a time: check, feedback, next. Each checked answer is saved to the learning
 * record as part of one attempt (in order, one write at a time), so the result page, progress and mastery see it.
 * A timed quiz ends when its clock runs out; unanswered items then score nothing.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import type { ContentNode } from '@/engines/content';
import { scoreTextResponse } from '@/engines/quiz/score';
import type { AssembledQuiz, QuestionResponse } from '@/engines/quiz';
import { newId } from '@/lib/ids';
import { recordPracticeAnswer, recordQuizFinish } from '@/lib/progress-record';
import { QuestionCard, type QuestionOutcome } from './question-card';

export interface QuizRunnerProps {
  quiz: AssembledQuiz;
  md: Record<string, ContentNode[]>;
  conceptTitles: Record<string, string>;
  /** Called once every answer has been saved; the attempt id names the saved attempt. */
  onFinish: (attemptId: string, summary: { correct: number; answered: number; total: number }) => void;
}

const MAX_ANSWER_MS = 10 * 60_000;

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function QuizRunner({ quiz, md, conceptTitles, onFinish }: QuizRunnerProps) {
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, QuestionResponse>>({});
  const [outcomes, setOutcomes] = useState<Record<string, QuestionOutcome>>({});
  const [finishing, setFinishing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [attempt] = useState(() => ({ id: newId(), startedAt: Date.now() }));
  const shownAtRef = useRef(0);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const finishedRef = useRef(false);

  const deadline = quiz.timeLimitSec ? attempt.startedAt + quiz.timeLimitSec * 1000 : null;
  const item = quiz.items[index];
  const correct = useMemo(() => Object.values(outcomes).filter((outcome) => outcome.correct).length, [outcomes]);
  const answered = Object.keys(outcomes).length;

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFinishing(true);
    const total = quiz.items.length;
    const summary = { correct, answered, total };
    queueRef.current = queueRef.current.then(async () => {
      if (answered < total) await recordQuizFinish(attempt.id);
    });
    void queueRef.current.then(() => onFinish(attempt.id, summary));
  }, [answered, attempt.id, correct, onFinish, quiz.items.length]);

  useEffect(() => {
    if (deadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [deadline]);

  useEffect(() => {
    if (deadline !== null && now >= deadline) finish();
  }, [deadline, finish, now]);

  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [index]);

  if (!item) return null;
  const outcome = outcomes[item.instanceId] ?? null;
  const response = responses[item.instanceId] ?? null;

  const check = () => {
    if (!response || outcome) return;
    const scored = scoreTextResponse(item, response);
    setOutcomes((value) => ({ ...value, [item.instanceId]: { correct: scored.correct, feedback: scored.feedback } }));
    const conceptId = item.tags.conceptIds[0] ?? '';
    const timeMs = Math.min(MAX_ANSWER_MS, Date.now() - shownAtRef.current);
    queueRef.current = queueRef.current.then(() =>
      recordPracticeAnswer({
        conceptId,
        conceptTitle: conceptTitles[conceptId] ?? conceptId,
        attemptId: attempt.id,
        startedAt: attempt.startedAt,
        questions: [],
        questionId: item.instanceId,
        response,
        correct: scored.correct,
        timeMs,
        quiz: {
          quizId: quiz.quizId ?? 'custom',
          mode: quiz.mode,
          title: quiz.title,
          passScore: quiz.passScore,
          timeLimitSec: quiz.timeLimitSec,
          items: quiz.items,
        },
      }),
    );
  };

  const last = index === quiz.items.length - 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="numeric text-muted-foreground">
            {answered} answered · {correct} correct
          </span>
          {deadline !== null ? (
            <span className="numeric inline-flex items-center gap-1 font-medium" aria-live="off">
              <Timer className="size-4" aria-hidden />
              {formatClock(deadline - now)}
            </span>
          ) : null}
        </div>
        <Progress value={(answered / quiz.items.length) * 100} aria-label="Quiz progress" />
      </div>
      <QuestionCard
        key={item.instanceId}
        item={item}
        md={md}
        response={response}
        onRespond={(next) => setResponses((value) => ({ ...value, [item.instanceId]: next }))}
        outcome={outcome}
        onCheck={check}
        number={index + 1}
        total={quiz.items.length}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" onClick={finish} disabled={finishing}>
          End quiz
        </Button>
        {outcome ? (
          last ? (
            <Button type="button" onClick={finish} disabled={finishing}>
              {finishing ? 'Saving…' : 'See results'}
            </Button>
          ) : (
            <Button type="button" onClick={() => setIndex((value) => value + 1)}>
              Next question <ArrowRight aria-hidden />
            </Button>
          )
        ) : null}
      </div>
    </div>
  );
}
