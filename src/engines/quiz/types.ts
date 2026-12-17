/**
 * Quiz engine: instantiated questions, responses, scoring and adaptive selection (Blueprint §10).
 */

import type {
  AnnotationId,
  AttemptId,
  BaseLiquidityClass,
  ChartPoint,
  ConceptId,
  ExampleArchetype,
  Fraction,
  Geometry,
  LiquidityClass,
  Percent,
  Price,
  Probability,
  QuestionId,
  QuestionTemplateId,
  QuizId,
  UtcMs,
} from '../core';
import type {
  AnswerKey,
  AnswerTolerance,
  FeedbackTiming,
  QuestionHint,
  QuestionMedia,
  QuestionOption,
  QuestionTags,
  QuestionType,
  QuizMode,
} from '../content';
import type { SetupGrade } from '../grading';

/** A question ready to show: templates resolved against a generated scenario, answer key concrete. */
export interface QuestionInstance {
  instanceId: string;
  questionId: QuestionId | null;
  templateId: QuestionTemplateId | null;
  type: QuestionType;
  stem: string;
  media: QuestionMedia | null;
  options: QuestionOption[];
  answerKey: AnswerKey;
  tolerance: AnswerTolerance | null;
  explanation: string;
  revealAnnotationIds: AnnotationId[];
  hints: QuestionHint[];
  tags: QuestionTags;
  points: number;
  timeLimitSec: number | null;
}

export type QuestionResponse =
  | { type: 'single-choice'; optionId: string }
  | { type: 'multi-select'; optionIds: string[] }
  | { type: 'true-false'; value: boolean; justificationOptionId: string | null }
  | { type: 'classify-event'; class: LiquidityClass; hybridSequence: BaseLiquidityClass[] | null }
  | { type: 'grade-setup'; grade: SetupGrade }
  | { type: 'chart-tap'; point: ChartPoint }
  | { type: 'chart-draw'; geometry: Geometry }
  | { type: 'sequence-order'; order: string[] }
  | { type: 'match-pairs'; pairs: [string, string][] }
  | { type: 'numeric'; value: number }
  | {
      type: 'scenario-predict';
      targetAnnotationId: AnnotationId | null;
      targetPrice: Price | null;
      invalidationPrice: Price;
    }
  | { type: 'compare-dimension'; optionId: string }
  | { type: 'error-spot'; mistakeIds: string[] };

export interface ScoredResponse {
  instanceId: string;
  response: QuestionResponse | null;
  /** 0–1 before points are applied. */
  score: Fraction;
  points: number;
  maxPoints: number;
  correct: boolean;
  hintsUsed: number;
  timeMs: number;
  feedback: string;
}

/** Pure scorer for one question type. */
export interface Scorer<T extends QuestionType> {
  type: T;
  score(
    instance: QuestionInstance & { type: T },
    response: Extract<QuestionResponse, { type: T }>,
  ): { score: Fraction; feedback: string };
}

export type ScorerRegistry = { [T in QuestionType]: Scorer<T> };

export interface AssembledQuiz {
  quizId: QuizId | null;
  mode: QuizMode;
  title: string;
  items: QuestionInstance[];
  timeLimitSec: number | null;
  passScore: Percent;
  shuffle: boolean;
  feedback: FeedbackTiming;
  assembledAt: UtcMs;
}

export interface ConceptScore {
  correct: number;
  total: number;
}

export interface QuizResult {
  attemptId: AttemptId;
  quizId: QuizId | null;
  mode: QuizMode;
  score: Percent;
  points: number;
  maxPoints: number;
  /** null for practice modes without a pass mark. */
  passed: boolean | null;
  items: ScoredResponse[];
  conceptBreakdown: Record<ConceptId, ConceptScore>;
  startedAt: UtcMs;
  finishedAt: UtcMs;
}

export interface AdaptiveSelectionInput {
  candidates: QuestionInstance[];
  mastery: Record<ConceptId, Probability>;
  /** Last time each question or template was shown. */
  recentlySeen: Record<string, UtcMs>;
  requiredArchetypes: ExampleArchetype[];
  minConditions: number;
  remaining: number;
}
