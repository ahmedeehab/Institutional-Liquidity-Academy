/**
 * Writes learning to the record (loaded on demand by ./progress-record): concept views, practice answers as quiz
 * attempts with their statements and question statistics, and flashcard ratings. Each write announces itself on the
 * event bus so the progress tracker updates mastery and achievements.
 */

import { getRepositories } from '@/db/client';
import type { LessonProgressRecord, ProgressEventRecord, QuestionStatsRecord, QuizAttemptRecord } from '@/db/records';
import type { ConceptId, ExampleArchetype, MarketCondition, TimeframeId, UtcMs } from '@/engines/core';
import type { QuestionItem, QuizMode } from '@/engines/content';
import { dayOf } from '@/engines/progress/dates';
import type { LearningContext } from '@/engines/progress/types';
import type { QuestionInstance, QuestionResponse, QuizResult, ScoredResponse } from '@/engines/quiz';
import type { Rating } from '@/engines/srs';
import { appEvents } from '@/lib/event-bus';
import { compositeId, newId } from '@/lib/ids';
import type { ProgressContext } from './progress-record';

/** Practice attempts of a concept's self-check share this quiz id. */
export const practiceQuizId = (conceptId: ConceptId) => `practice:${conceptId}`;
/** A self-check counts as passed at this share right (it is practice: the mark is only shown). */
const PRACTICE_PASS = 70;

function statement(
  context: ProgressContext,
  fields: Omit<ProgressEventRecord, 'id' | 'profileId'>,
): ProgressEventRecord {
  return { id: newId(), profileId: context.profileId, ...fields };
}

// ---- Concept views ---------------------------------------------------------------------------------------

export async function logConceptView(context: ProgressContext, conceptId: ConceptId, now: UtcMs = Date.now()) {
  const repos = getRepositories();
  const last = await repos.progress.lastOf(context.profileId, 'concept', conceptId);
  if (last && dayOf(last.at, context.zone) === dayOf(now, context.zone)) return;
  const event = statement(context, {
    at: now,
    verb: 'viewed',
    objectType: 'concept',
    objectId: conceptId,
    conceptIds: [conceptId],
    result: { score: null, success: null, durationMs: null, response: null },
    context: { source: 'library', archetype: null, condition: null, timeframe: null, classification: null },
  });
  await repos.progress.append(event);
  appEvents.emit('progress.recorded', { source: 'library', conceptIds: [conceptId] });
}

// ---- Lessons ------------------------------------------------------------------------------------------------

export interface LessonProgressInput {
  lessonId: string;
  moduleId: string;
  trackId: string;
  /** The concept the lesson teaches (none for walkthroughs and condition lessons). */
  conceptIds: ConceptId[];
  /** "open" when the lesson is shown, "complete" when the learner finishes it. */
  action: 'open' | 'complete';
  /** Checkpoint answers to keep with the lesson (question id: correct). */
  checkpoint?: Record<string, boolean>;
}

/** Opens or completes a lesson: its progress record, and a learning statement the first time each happens. */
export async function logLessonProgress(context: ProgressContext, input: LessonProgressInput, now: UtcMs = Date.now()) {
  const repos = getRepositories();
  const existing = await repos.lessonProgress.get(context.profileId, input.lessonId);
  const completing = input.action === 'complete' && existing?.status !== 'completed';
  const opening = !existing;
  const record: LessonProgressRecord = {
    id: compositeId(context.profileId, input.lessonId),
    profileId: context.profileId,
    lessonId: input.lessonId,
    moduleId: input.moduleId,
    trackId: input.trackId,
    status: input.action === 'complete' || existing?.status === 'completed' ? 'completed' : 'in-progress',
    sectionsDone: existing?.sectionsDone ?? [],
    percent: input.action === 'complete' || existing?.status === 'completed' ? 1 : (existing?.percent ?? 0),
    lastSectionId: existing?.lastSectionId ?? null,
    timeSpentMs: existing ? existing.timeSpentMs + Math.max(0, now - existing.updatedAt) : 0,
    checkpointResults: { ...(existing?.checkpointResults ?? {}), ...(input.checkpoint ?? {}) },
    startedAt: existing?.startedAt ?? now,
    completedAt: completing ? now : (existing?.completedAt ?? null),
    updatedAt: now,
  };
  await repos.lessonProgress.put(record);
  if (opening || completing) {
    await repos.progress.append(
      statement(context, {
        at: now,
        verb: completing ? 'completed' : 'started',
        objectType: 'lesson',
        objectId: input.lessonId,
        conceptIds: input.conceptIds,
        result: { score: null, success: completing ? true : null, durationMs: null, response: null },
        context: { source: 'lesson', archetype: null, condition: null, timeframe: null, classification: null },
      }),
    );
    appEvents.emit('progress.recorded', { source: 'lesson', conceptIds: input.conceptIds });
  }
  appEvents.emit('lesson.progress', { lessonId: input.lessonId, status: record.status });
}

// ---- Practice answers ------------------------------------------------------------------------------------

export interface PracticeAnswerInput {
  conceptId: ConceptId;
  conceptTitle: string;
  /** One attempt per visit to the practice tab (and per "Start over"). */
  attemptId: string;
  startedAt: UtcMs;
  /** Every question of the self-check, in order: the attempt's items. */
  questions: readonly QuestionItem[];
  questionId: string;
  response: QuestionResponse;
  correct: boolean;
  timeMs: number;
  /** A quiz assembled across concepts (Practice): its id, mode and pass mark. Absent for a concept's self-check. */
  quiz?: {
    quizId: string;
    mode: QuizMode;
    title: string;
    passScore: number;
    timeLimitSec: number | null;
    /** The items exactly as the quiz showed them (shuffled options, explanations); replaces `questions`. */
    items: QuestionInstance[];
  };
}

interface ExampleTags {
  archetype: ExampleArchetype | null;
  condition: MarketCondition | null;
  timeframe: TimeframeId | null;
}

/** The example a question is asked on: a chart question's scenario (as the panel draws it), else its tags. */
function exampleOf(question: QuestionItem): ExampleTags {
  const media = question.media?.type === 'scenario' ? question.media : null;
  return {
    archetype: question.tags.archetype ?? (media ? (media.scenario.archetype ?? 'clean') : null),
    condition: question.tags.condition ?? (media ? (media.scenario.condition ?? 'sideways') : null),
    timeframe: media?.timeframes[0] ?? question.tags.timeframe,
  };
}

/** A question as the attempt keeps it: what was shown and the key, without the explanation and hints. */
export function instanceOf(question: QuestionItem): QuestionInstance | null {
  if (question.answer.type === 'from-ground-truth') return null;
  return {
    instanceId: question.id,
    questionId: question.id,
    templateId: null,
    type: question.type,
    stem: question.stem,
    media: question.media,
    options: question.options,
    answerKey: question.answer,
    tolerance: question.tolerance,
    explanation: '',
    revealAnnotationIds: [],
    hints: [],
    tags: { ...question.tags, ...exampleOf(question) },
    points: question.points,
    timeLimitSec: question.timeLimitSec,
  };
}

function resultOf(attempt: QuizAttemptRecord, responses: ScoredResponse[], finishedAt: UtcMs): QuizResult {
  const points = responses.reduce((sum, response) => sum + response.points, 0);
  const maxPoints = attempt.assembled.items.reduce((sum, item) => sum + item.points, 0);
  const breakdown: QuizResult['conceptBreakdown'] = {};
  const byId = new Map(attempt.assembled.items.map((item) => [item.instanceId, item]));
  for (const response of responses)
    for (const conceptId of byId.get(response.instanceId)?.tags.conceptIds ?? []) {
      const cell = (breakdown[conceptId] ??= { correct: 0, total: 0 });
      cell.total++;
      if (response.correct) cell.correct++;
    }
  const score = maxPoints > 0 ? Math.round((points / maxPoints) * 100) : 0;
  return {
    attemptId: attempt.id,
    quizId: attempt.quizId,
    mode: attempt.mode,
    score,
    points,
    maxPoints,
    passed: attempt.mode === 'practice' ? null : score >= attempt.assembled.passScore,
    items: responses,
    conceptBreakdown: breakdown,
    startedAt: attempt.startedAt,
    finishedAt,
  };
}

async function openAttempt(context: ProgressContext, input: PracticeAnswerInput, now: UtcMs) {
  const repos = getRepositories();
  const existing = await repos.quizzes.get(input.attemptId);
  if (existing) return existing.profileId === context.profileId ? existing : null;
  const quizId = input.quiz?.quizId ?? practiceQuizId(input.conceptId);
  // An earlier visit left part-way is closed: its answers stay, it no longer waits for the rest.
  const stale = (await repos.quizzes.all(context.profileId)).filter(
    (attempt) => attempt.quizId === quizId && attempt.status === 'in-progress',
  );
  if (stale.length > 0)
    await repos.quizzes.bulkPut(stale.map((attempt) => ({ ...attempt, status: 'abandoned' as const, updatedAt: now })));
  const items =
    input.quiz?.items ?? input.questions.map(instanceOf).filter((item): item is QuestionInstance => item !== null);
  const attempt: QuizAttemptRecord = {
    id: input.attemptId,
    profileId: context.profileId,
    quizId,
    mode: input.quiz?.mode ?? 'practice',
    status: 'in-progress',
    assembled: {
      quizId,
      mode: input.quiz?.mode ?? 'practice',
      title: input.quiz?.title ?? `${input.conceptTitle}: self-check`,
      items,
      timeLimitSec: input.quiz?.timeLimitSec ?? null,
      passScore: input.quiz?.passScore ?? PRACTICE_PASS,
      shuffle: input.quiz !== undefined,
      feedback: 'immediate',
      assembledAt: input.startedAt,
    },
    responses: [],
    result: null,
    startedAt: input.startedAt,
    finishedAt: null,
    updatedAt: now,
  };
  return attempt;
}

/**
 * Saves a checked answer: the first answer to each question of an attempt counts (a retry after the explanation is
 * practice, not evidence). The attempt finishes when every question has an answer.
 */
export async function logPracticeAnswer(context: ProgressContext, input: PracticeAnswerInput, now: UtcMs = Date.now()) {
  const repos = getRepositories();
  const attempt = await openAttempt(context, input, now);
  if (attempt?.status !== 'in-progress') return;
  if (attempt.responses.some((response) => response.instanceId === input.questionId)) return;
  const item = attempt.assembled.items.find((candidate) => candidate.instanceId === input.questionId);
  if (!item) return;
  const scored: ScoredResponse = {
    instanceId: item.instanceId,
    response: input.response,
    score: input.correct ? 1 : 0,
    points: input.correct ? item.points : 0,
    maxPoints: item.points,
    correct: input.correct,
    hintsUsed: 0,
    timeMs: Math.max(0, Math.round(input.timeMs)),
    feedback: '',
  };
  const responses = [...attempt.responses, scored];
  const finished = responses.length >= attempt.assembled.items.length;
  const result = finished ? resultOf(attempt, responses, now) : null;
  await repos.quizzes.put({
    ...attempt,
    responses,
    status: finished ? 'finished' : 'in-progress',
    result,
    finishedAt: finished ? now : null,
    updatedAt: now,
  });

  const conceptIds = item.tags.conceptIds.length > 0 ? item.tags.conceptIds : [input.conceptId];
  const example: LearningContext = {
    source: 'quiz',
    archetype: item.tags.archetype,
    condition: item.tags.condition,
    timeframe: item.tags.timeframe,
    classification: item.tags.classification,
  };
  await repos.progress.append(
    statement(context, {
      at: now,
      verb: 'answered',
      objectType: 'question',
      objectId: item.questionId ?? item.instanceId,
      conceptIds,
      result: { score: scored.score, success: input.correct, durationMs: scored.timeMs, response: input.response },
      context: example,
    }),
  );

  const key = item.questionId ?? item.instanceId;
  const [stats] = await repos.quizzes.stats(context.profileId, [key]);
  const attempts = (stats?.attempts ?? 0) + 1;
  const record: QuestionStatsRecord = {
    id: compositeId(context.profileId, key),
    profileId: context.profileId,
    questionKey: key,
    attempts,
    correct: (stats?.correct ?? 0) + (input.correct ? 1 : 0),
    averageTimeMs: Math.round(((stats?.averageTimeMs ?? 0) * (attempts - 1) + scored.timeMs) / attempts),
    lastSeen: now,
  };
  await repos.quizzes.putStats([record]);

  appEvents.emit('progress.recorded', { source: 'quiz', conceptIds });
  if (result)
    appEvents.emit('quiz.finished', {
      attemptId: attempt.id,
      quizId: attempt.quizId,
      score: result.score,
      passed: result.passed,
      conceptBreakdown: result.conceptBreakdown,
    });
}

/**
 * Closes a quiz whose time ran out or that was ended early: unanswered items score nothing. An attempt that is already
 * finished is left as it is.
 */
export async function finishQuizAttempt(context: ProgressContext, attemptId: string, now: UtcMs = Date.now()) {
  const repos = getRepositories();
  const attempt = await repos.quizzes.get(attemptId);
  if (attempt?.profileId !== context.profileId || attempt.status !== 'in-progress') return;
  const result = resultOf(attempt, attempt.responses, now);
  await repos.quizzes.put({ ...attempt, status: 'finished', result, finishedAt: now, updatedAt: now });
  appEvents.emit('quiz.finished', {
    attemptId: attempt.id,
    quizId: attempt.quizId,
    score: result.score,
    passed: result.passed,
    conceptBreakdown: result.conceptBreakdown,
  });
}

// ---- Flashcards ------------------------------------------------------------------------------------------

export interface CardReviewInput {
  cardId: string;
  conceptIds: ConceptId[];
  archetype: ExampleArchetype | null;
  condition: MarketCondition | null;
  timeframe: TimeframeId | null;
  /** "Got it" (true) or "Again" (false). */
  known: boolean;
  /** The spaced-repetition rating, when the card was reviewed in a scheduled session. */
  rating?: Rating;
}

export async function logCardReview(context: ProgressContext, input: CardReviewInput, now: UtcMs = Date.now()) {
  if (input.conceptIds.length === 0) return;
  await getRepositories().progress.append(
    statement(context, {
      at: now,
      verb: 'reviewed',
      objectType: 'card',
      objectId: input.cardId,
      conceptIds: input.conceptIds,
      result: {
        score: input.known ? 1 : 0,
        success: input.known,
        durationMs: null,
        response: { rating: input.rating ?? (input.known ? 'good' : 'again') },
      },
      context: {
        source: 'flashcards',
        archetype: input.archetype,
        condition: input.condition,
        timeframe: input.timeframe,
        classification: null,
      },
    }),
  );
  appEvents.emit('progress.recorded', { source: 'flashcards', conceptIds: input.conceptIds });
  appEvents.emit('card.reviewed', {
    cardId: input.cardId,
    rating: input.rating ?? (input.known ? 'good' : 'again'),
    conceptIds: input.conceptIds,
  });
}
