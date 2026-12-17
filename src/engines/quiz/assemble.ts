/**
 * Quiz assembly: picks questions from a pool across concepts (round-robin, so no concept dominates), shuffles the
 * questions and their options with a seed, and turns each into the instance the player shows and the attempt keeps.
 * Only the question types the player answers without a chart are used: single choice, multi-select, true or false.
 */

import type { QuestionItem, QuizMode } from '../content';
import type { AssembledQuiz, QuestionInstance } from './types';

export const TEXT_QUESTION_TYPES = ['single-choice', 'multi-select', 'true-false'] as const;

/** A small, fast seeded generator (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const random = seededRandom(seed);
  const out = [...items];
  for (let index = out.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [out[index], out[swap]] = [out[swap]!, out[index]!];
  }
  return out;
}

export function isTextQuestion(question: QuestionItem): boolean {
  return (
    (TEXT_QUESTION_TYPES as readonly string[]).includes(question.type) && question.answer.type !== 'from-ground-truth'
  );
}

/** The instance of a question as a quiz shows it, its options shuffled by the seed (null for chart questions). */
export function toInstance(question: QuestionItem, seed: number, explanation = ''): QuestionInstance | null {
  if (question.answer.type === 'from-ground-truth') return null;
  return {
    instanceId: question.id,
    questionId: question.id,
    templateId: null,
    type: question.type,
    stem: question.stem,
    media: null,
    options: question.type === 'true-false' ? question.options : seededShuffle(question.options, seed),
    answerKey: question.answer,
    tolerance: question.tolerance,
    explanation,
    revealAnnotationIds: [],
    hints: question.hints,
    tags: question.tags,
    points: question.points,
    timeLimitSec: question.timeLimitSec,
  };
}

export interface AssembleOptions {
  quizId: string;
  title: string;
  mode: QuizMode;
  count: number;
  seed: number;
  now: number;
  timeLimitSec?: number | null;
  passScore?: number;
}

/** Picks up to `count` text questions, one concept at a time in turn, in a seeded order. */
export function assembleQuiz(pool: readonly QuestionItem[], options: AssembleOptions): AssembledQuiz {
  const byConcept = new Map<string, QuestionItem[]>();
  for (const question of pool.filter(isTextQuestion)) {
    const concept = question.tags.conceptIds[0] ?? '';
    const list = byConcept.get(concept) ?? [];
    list.push(question);
    byConcept.set(concept, list);
  }
  const queues = seededShuffle([...byConcept.keys()].sort(), options.seed).map((concept, index) =>
    seededShuffle(byConcept.get(concept)!, options.seed + index + 1),
  );
  const picked: QuestionItem[] = [];
  while (picked.length < options.count && queues.some((queue) => queue.length > 0))
    for (const queue of queues) {
      const next = queue.shift();
      if (next) picked.push(next);
      if (picked.length >= options.count) break;
    }
  return {
    quizId: options.quizId,
    mode: options.mode,
    title: options.title,
    items: seededShuffle(picked, options.seed + 7919)
      .map((question, index) => toInstance(question, options.seed + index * 31, question.explanation))
      .filter((item): item is QuestionInstance => item !== null),
    timeLimitSec: options.timeLimitSec ?? null,
    passScore: options.passScore ?? 70,
    shuffle: true,
    feedback: 'immediate',
    assembledAt: options.now,
  };
}
