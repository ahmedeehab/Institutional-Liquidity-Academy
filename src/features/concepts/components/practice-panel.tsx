'use client';

/**
 * Practice tab: a self-check on the concept's questions, one of them on a generated chart, and its
 * flashcards. Answers are checked here against the authored keys and the generator's ground truth, and saved to the
 * learning record as they are checked (the first answer to each question counts; a retry is practice).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { ScenarioChart } from '@/components/charts/lazy-scenario-chart';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { CLASS_LABELS } from '@/config/labels';
import {
  BASE_LIQUIDITY_CLASSES,
  LIQUIDITY_CLASSES,
  TIMEFRAMES,
  type BaseLiquidityClass,
  type LiquidityClass,
} from '@/engines/core';
import type { ContentNode, FlashcardItem, QuestionItem } from '@/engines/content';
import type { QuestionResponse } from '@/engines/quiz';
import { SETUP_GRADES, type SetupGrade } from '@/engines/grading/types';
import type { ScenarioRecipe } from '@/engines/scenario';
import type { ScenarioInputs } from '@/engines/scenario/examples';
import { cn } from '@/lib/cn';
import { newId } from '@/lib/ids';
import { recordCardReview, recordPracticeAnswer } from '@/lib/progress-record';
import { useScenario } from '@/components/charts/use-scenario';

type Answer =
  | { kind: 'options'; ids: string[] }
  | { kind: 'bool'; value: boolean }
  | { kind: 'class'; value: LiquidityClass; sequence: BaseLiquidityClass[] }
  | { kind: 'grade'; value: SetupGrade };

function isCorrect(question: QuestionItem, answer: Answer | undefined): boolean {
  if (!answer) return false;
  const key = question.answer;
  switch (key.type) {
    case 'single-choice':
      return answer.kind === 'options' && answer.ids[0] === key.optionId;
    case 'multi-select':
      return (
        answer.kind === 'options' &&
        answer.ids.length === key.optionIds.length &&
        key.optionIds.every((id) => answer.ids.includes(id))
      );
    case 'true-false':
      return answer.kind === 'bool' && answer.value === key.value;
    case 'classify-event':
      if (answer.kind !== 'class' || answer.value !== key.class) return false;
      return key.class !== 'hybrid' || (key.hybridSequence ?? []).join() === answer.sequence.join();
    case 'grade-setup':
      return answer.kind === 'grade' && answer.value === key.grade;
    default:
      return false;
  }
}

/** An answer as the learning record keeps it. */
function responseOf(question: QuestionItem, answer: Answer): QuestionResponse | null {
  switch (answer.kind) {
    case 'options':
      return question.type === 'multi-select'
        ? { type: 'multi-select', optionIds: answer.ids }
        : { type: 'single-choice', optionId: answer.ids[0] ?? '' };
    case 'bool':
      return { type: 'true-false', value: answer.value, justificationOptionId: null };
    case 'class':
      return {
        type: 'classify-event',
        class: answer.value,
        hybridSequence: answer.value === 'hybrid' ? answer.sequence : null,
      };
    case 'grade':
      return { type: 'grade-setup', grade: answer.value };
  }
}

/** An answer's time runs from the first choice made on the question; a long pause counts as this much at most. */
const MAX_ANSWER_MS = 10 * 60_000;

const GRADE_LABELS: Record<SetupGrade, string> = { 'A+': 'A+', A: 'A', B: 'B', C: 'C (no trade)' };

/**
 * A practice chart. Classify questions stop a few bars after the take and draw only the take; grading questions stop
 * just after the entry and draw everything knowable then, the trade plan included.
 */
function ChartQuestion({
  question,
  recipe,
  inputs,
}: {
  question: QuestionItem;
  recipe: ScenarioRecipe;
  inputs: ScenarioInputs;
}) {
  const grading = question.type === 'grade-setup';
  const media = question.media?.type === 'scenario' ? question.media : null;
  const cell = useMemo(
    () =>
      media
        ? {
            recipe,
            condition: media.scenario.condition ?? 'sideways',
            archetype: media.scenario.archetype ?? 'clean',
            seed: media.scenario.seed,
          }
        : null,
    [media, recipe],
  );
  const state = useScenario(cell, inputs);
  const bundle = state.bundle;
  const timeframe = media?.timeframes[0] ?? 'M15';
  const bars = bundle?.bars[timeframe];
  const take = bundle?.groundTruth.events.find(
    (event) => media?.cursor?.type === 'after-event' && event.specId === media.cursor.eventSpecId,
  );
  const afterBars = media?.cursor?.type === 'after-event' ? media.cursor.bars : 6;
  const barMs = TIMEFRAMES[timeframe].durationMs ?? 60_000;
  const entry = bundle?.groundTruth.annotations.find((annotation) => annotation.id === 'plan-entry');
  const entryTime = entry?.geometry.type === 'level' ? entry.geometry.from : null;
  const cursor = grading
    ? entryTime === null
      ? null
      : entryTime + barMs
    : take
      ? take.completedAt + afterBars * barMs
      : null;
  // Classifying: only the take itself is drawn, since other events (inducements, later takes) would give the answer
  // away. Grading: everything knowable at the entry is drawn; the chart hides what came later.
  const highlight = useMemo(() => (grading ? [] : (take?.annotationIds ?? [])), [grading, take]);
  const annotations = useMemo(
    () =>
      (bundle?.groundTruth.annotations ?? []).filter(
        (annotation) => grading || annotation.kind !== 'event' || highlight.includes(annotation.id),
      ),
    [bundle, grading, highlight],
  );
  if (!bars) return <Skeleton className="h-72 w-full rounded-lg" />;
  return (
    <ScenarioChart
      bars={bars}
      timeframe={timeframe}
      annotations={annotations}
      cursor={cursor}
      layers={grading ? (media?.overlays ?? ['liquidity', 'sessions', 'events']) : ['liquidity', 'sessions', 'events']}
      highlight={highlight}
      masked={!grading}
      precision={bundle?.instrument.pricePrecision ?? 5}
      focusTime={grading ? entryTime : (take?.completedAt ?? null)}
      span={grading ? 140 : 110}
      className="h-72 md:h-80"
      label={grading ? 'Practice chart: grade the setup at the entry' : 'Practice chart: classify the liquidity event'}
    />
  );
}

export interface PracticePanelProps {
  conceptId: string;
  conceptTitle: string;
  questions: QuestionItem[];
  cards: FlashcardItem[];
  md: Record<string, ContentNode[]>;
  recipe: ScenarioRecipe;
  inputs: ScenarioInputs;
}

export function PracticePanel({ conceptId, conceptTitle, questions, cards, md, recipe, inputs }: PracticePanelProps) {
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<string>>(() => new Set());
  // One attempt per visit: the self-check's answers are saved to the learning record as they are checked.
  const attemptRef = useRef<{ id: string; startedAt: number } | null>(null);
  const firstChoiceRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const now = Date.now();
    for (const id of Object.keys(answers)) firstChoiceRef.current[id] ??= now;
  }, [answers]);

  const check = (question: QuestionItem) => {
    const answer = answers[question.id];
    if (!answer) return;
    setChecked((value) => ({ ...value, [question.id]: true }));
    const response = responseOf(question, answer);
    if (!response) return;
    const now = Date.now();
    attemptRef.current ??= { id: newId(), startedAt: firstChoiceRef.current[question.id] ?? now };
    void recordPracticeAnswer({
      conceptId,
      conceptTitle,
      attemptId: attemptRef.current.id,
      startedAt: attemptRef.current.startedAt,
      questions,
      questionId: question.id,
      response,
      correct: isCorrect(question, answer),
      timeMs: Math.min(MAX_ANSWER_MS, now - (firstChoiceRef.current[question.id] ?? now)),
    });
  };

  const rate = (card: FlashcardItem, knownIt: boolean) =>
    void recordCardReview({
      cardId: card.id,
      conceptIds: card.conceptIds.length > 0 ? card.conceptIds : [conceptId],
      archetype: card.archetype,
      condition: card.condition,
      timeframe: card.timeframe,
      known: knownIt,
    });

  const answeredCount = Object.keys(checked).length;
  const correctCount = questions.filter(
    (question) => checked[question.id] && isCorrect(question, answers[question.id]),
  ).length;
  const card = cards[cardIndex];

  const choose = (question: QuestionItem, optionId: string) => {
    if (checked[question.id]) return;
    setAnswers((value) => {
      const previous = value[question.id];
      if (question.type === 'multi-select') {
        const ids = previous?.kind === 'options' ? previous.ids : [];
        return {
          ...value,
          [question.id]: {
            kind: 'options',
            ids: ids.includes(optionId) ? ids.filter((id) => id !== optionId) : [...ids, optionId],
          },
        };
      }
      return { ...value, [question.id]: { kind: 'options', ids: [optionId] } };
    });
  };

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-labelledby="self-check" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="self-check" className="text-base font-semibold">
            Self-check
          </h2>
          <p className="numeric text-sm text-muted-foreground" aria-live="polite">
            {answeredCount === 0 ? `${questions.length} questions` : `${correctCount} of ${answeredCount} correct`}
          </p>
        </div>
        <ol className="flex flex-col gap-4">
          {questions.map((question, index) => {
            const answer = answers[question.id];
            const done = checked[question.id] === true;
            const correct = done && isCorrect(question, answer);
            return (
              <li key={question.id} className="rounded-lg border bg-card p-4">
                <div className="flex gap-2">
                  <span className="numeric text-sm text-muted-foreground">{index + 1}.</span>
                  <ContentBlocks nodes={md[`question.${question.id}.stem`]} className="font-medium" />
                </div>
                {question.type === 'multi-select' && (
                  <p className="mt-1 pl-5 text-xs text-muted-foreground">Select all that apply.</p>
                )}

                {question.type === 'classify-event' && (
                  <div className="mt-3 flex flex-col gap-3">
                    <ChartQuestion question={question} recipe={recipe} inputs={inputs} />
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Classification">
                      {LIQUIDITY_CLASSES.map((cls) => {
                        const selected = answer?.kind === 'class' && answer.value === cls;
                        return (
                          <Button
                            key={cls}
                            size="sm"
                            variant={selected ? 'default' : 'outline'}
                            disabled={done}
                            aria-pressed={selected}
                            onClick={() =>
                              setAnswers((value) => ({
                                ...value,
                                [question.id]: { kind: 'class', value: cls, sequence: [] },
                              }))
                            }
                          >
                            {CLASS_LABELS[cls]}
                          </Button>
                        );
                      })}
                    </div>
                    {answer?.kind === 'class' && answer.value === 'hybrid' && (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Sequence:</span>
                        {[0, 1].map((position) => (
                          <select
                            key={position}
                            disabled={done}
                            aria-label={`Hybrid step ${position + 1}`}
                            className="h-8 rounded-md border bg-background px-2 text-sm"
                            value={answer.sequence[position] ?? ''}
                            onChange={(event) =>
                              setAnswers((value) => {
                                const sequence = [...answer.sequence];
                                sequence[position] = event.target.value as BaseLiquidityClass;
                                return { ...value, [question.id]: { kind: 'class', value: 'hybrid', sequence } };
                              })
                            }
                          >
                            <option value="">Choose</option>
                            {BASE_LIQUIDITY_CLASSES.map((cls) => (
                              <option key={cls} value={cls}>
                                {CLASS_LABELS[cls]}
                              </option>
                            ))}
                          </select>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {question.type === 'grade-setup' && (
                  <div className="mt-3 flex flex-col gap-3">
                    <ChartQuestion question={question} recipe={recipe} inputs={inputs} />
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Grade">
                      {SETUP_GRADES.map((grade) => {
                        const selected = answer?.kind === 'grade' && answer.value === grade;
                        return (
                          <Button
                            key={grade}
                            size="sm"
                            variant={selected ? 'default' : 'outline'}
                            disabled={done}
                            aria-pressed={selected}
                            onClick={() =>
                              setAnswers((value) => ({ ...value, [question.id]: { kind: 'grade', value: grade } }))
                            }
                          >
                            {GRADE_LABELS[grade]}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {question.type === 'true-false' && (
                  <div className="mt-3 flex gap-2" role="group" aria-label="True or false">
                    {[true, false].map((value) => {
                      const selected = answer?.kind === 'bool' && answer.value === value;
                      return (
                        <Button
                          key={String(value)}
                          size="sm"
                          variant={selected ? 'default' : 'outline'}
                          disabled={done}
                          aria-pressed={selected}
                          onClick={() =>
                            setAnswers((current) => ({ ...current, [question.id]: { kind: 'bool', value } }))
                          }
                        >
                          {value ? 'True' : 'False'}
                        </Button>
                      );
                    })}
                  </div>
                )}

                {(question.type === 'single-choice' || question.type === 'multi-select') && (
                  <ul className="mt-3 flex flex-col gap-2">
                    {question.options.map((option) => {
                      const selected = answer?.kind === 'options' && answer.ids.includes(option.id);
                      const isKey =
                        question.answer.type === 'single-choice'
                          ? question.answer.optionId === option.id
                          : question.answer.type === 'multi-select' && question.answer.optionIds.includes(option.id);
                      return (
                        <li key={option.id}>
                          <button
                            type="button"
                            disabled={done}
                            aria-pressed={selected}
                            onClick={() => choose(question, option.id)}
                            className={cn(
                              'flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-muted disabled:cursor-default',
                              selected && 'border-primary bg-primary/8',
                              done && isKey && 'border-bull bg-bull/10',
                              done && selected && !isKey && 'border-bear bg-bear/10',
                            )}
                          >
                            <span
                              className={cn(
                                'mt-0.5 size-4 shrink-0 rounded border',
                                question.type === 'single-choice' && 'rounded-full',
                                selected && 'border-primary bg-primary',
                              )}
                              aria-hidden
                            />
                            <span className="flex-1">
                              {option.text}
                              {done && selected && option.feedback && (
                                <span className="mt-1 block text-xs text-muted-foreground">{option.feedback}</span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!done ? (
                    <>
                      <Button size="sm" disabled={!answer} onClick={() => check(question)}>
                        Check
                      </Button>
                      {question.hints[0] && (
                        <details className="text-sm text-muted-foreground">
                          <summary className="cursor-pointer select-none">Hint</summary>
                          <p className="mt-1">{question.hints[0].text.replaceAll('**', '')}</p>
                        </details>
                      )}
                    </>
                  ) : (
                    <div
                      className={cn(
                        'flex w-full flex-col gap-2 rounded-md p-3 text-sm',
                        correct ? 'bg-bull/10' : 'bg-bear/10',
                      )}
                      role="status"
                    >
                      <p className="flex items-center gap-1.5 font-medium">
                        {correct ? (
                          <Check className="size-4 text-bull" aria-hidden />
                        ) : (
                          <X className="size-4 text-bear" aria-hidden />
                        )}
                        {correct ? 'Correct' : 'Not quite'}
                      </p>
                      <ContentBlocks nodes={md[`question.${question.id}.explanation`]} />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="self-start"
                        onClick={() => {
                          setChecked(({ [question.id]: _removed, ...rest }) => rest);
                          setAnswers(({ [question.id]: _answer, ...rest }) => rest);
                          delete firstChoiceRef.current[question.id];
                        }}
                      >
                        <RotateCcw className="size-3.5" aria-hidden /> Try again
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="flashcards" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="flashcards" className="text-base font-semibold">
            Flashcards
          </h2>
          <p className="numeric text-sm text-muted-foreground">
            {known.size} of {cards.length} known
          </p>
        </div>
        {card && (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => setFlipped((value) => !value)}
              aria-label={flipped ? 'Show the question' : 'Show the answer'}
              className="flex min-h-48 flex-col justify-center gap-3 rounded-xl border bg-card p-6 text-left shadow-sm transition-colors hover:border-primary/40"
            >
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {flipped ? 'Answer' : 'Question'}
              </span>
              <ContentBlocks nodes={md[`card.${card.id}.${flipped ? 'back' : 'front'}`]} className="text-base" />
              {!flipped && <span className="text-xs text-muted-foreground">Tap to reveal</span>}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <span className="numeric mr-auto text-sm text-muted-foreground">
                Card {cardIndex + 1} of {cards.length}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  rate(card, false);
                  setKnown((value) => {
                    const next = new Set(value);
                    next.delete(card.id);
                    return next;
                  });
                  setFlipped(false);
                  setCardIndex((value) => (value + 1) % cards.length);
                }}
              >
                Again
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  rate(card, true);
                  setKnown((value) => new Set(value).add(card.id));
                  setFlipped(false);
                  setCardIndex((value) => (value + 1) % cards.length);
                }}
              >
                Got it
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
