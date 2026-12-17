/**
 * Questions, templates, quizzes, drills and assessments (Blueprint §10).
 *
 * Template items take their answer keys from scenario ground truth, so chart-recognition practice
 * never needs a hand-written key.
 */

import type {
  AnnotationId,
  AssessmentId,
  AtrMultiple,
  BaseLiquidityClass,
  ConceptId,
  ContentStatus,
  Difficulty,
  DrillId,
  ExampleArchetype,
  Fraction,
  Geometry,
  LiquidityClass,
  MarketCondition,
  Markdown,
  ModuleId,
  OverlayLayerId,
  Percent,
  Price,
  Probability,
  QuestionId,
  QuestionTemplateId,
  QuizId,
  ScenarioRef,
  Seed,
  TimeframeId,
  TrackId,
} from '../core';
import type { SetupGrade } from '../grading';

export const QUESTION_TYPES = [
  'single-choice',
  'multi-select',
  'true-false',
  'classify-event',
  /** A+ Trade Models: grade a generated setup at its entry with the house rubric. */
  'grade-setup',
  'chart-tap',
  'chart-draw',
  'sequence-order',
  'match-pairs',
  'numeric',
  'scenario-predict',
  'compare-dimension',
  'error-spot',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const COGNITIVE_LEVELS = ['remember', 'understand', 'apply', 'analyze', 'evaluate'] as const;
export type CognitiveLevel = (typeof COGNITIVE_LEVELS)[number];

export interface QuestionOption {
  id: string;
  text: Markdown;
  feedback: Markdown | null;
}

/** Literal answer keys, one shape per question type. */
export type AnswerKey =
  | { type: 'single-choice'; optionId: string }
  | { type: 'multi-select'; optionIds: string[] }
  | { type: 'true-false'; value: boolean; justificationOptionId: string | null }
  | { type: 'classify-event'; class: LiquidityClass; hybridSequence: BaseLiquidityClass[] | null }
  | { type: 'grade-setup'; grade: SetupGrade }
  | { type: 'chart-tap'; geometry: Geometry }
  | { type: 'chart-draw'; geometry: Geometry }
  | { type: 'sequence-order'; order: string[] }
  | { type: 'match-pairs'; pairs: [string, string][] }
  | { type: 'numeric'; value: number }
  | { type: 'scenario-predict'; targetAnnotationId: AnnotationId; invalidationPrice: Price }
  | { type: 'compare-dimension'; optionId: string }
  | { type: 'error-spot'; mistakeIds: string[] };

/** Where in a scenario's ground truth the answer is read from. */
export type GroundTruthPath =
  | { select: 'event'; eventSpecId: string; field: 'resolution' | 'geometry' | 'annotation' }
  | { select: 'annotation-role'; role: string; field: 'geometry' | 'id' }
  | { select: 'narrative-order' };

export interface GroundTruthAnswer {
  type: 'from-ground-truth';
  path: GroundTruthPath;
}

export interface AnswerTolerance {
  bars: number | null;
  atr: AtrMultiple | null;
  absolute: number | null;
  relative: Fraction | null;
  /** Minimum intersection-over-union for drawn zones. */
  minIoU: Fraction | null;
}

export interface QuestionHint {
  text: Markdown;
  /** Share of the item's points lost when the hint is used. */
  penalty: Fraction;
}

export type CursorRule =
  | { type: 'before-event'; eventSpecId: string; bars: number }
  | { type: 'after-event'; eventSpecId: string; bars: number }
  | { type: 'at-end' };

export type QuestionMedia =
  | {
      type: 'scenario';
      scenario: ScenarioRef;
      timeframes: TimeframeId[];
      cursor: CursorRule | null;
      overlays: OverlayLayerId[];
    }
  | { type: 'asset'; asset: string; alt: string };

export interface QuestionTags {
  conceptIds: ConceptId[];
  archetype: ExampleArchetype | null;
  condition: MarketCondition | null;
  timeframe: TimeframeId | null;
  classification: LiquidityClass | null;
  difficulty: Difficulty;
  cognitiveLevel: CognitiveLevel;
}

export interface QuestionItem {
  id: QuestionId;
  type: QuestionType;
  status: ContentStatus;
  version: number;
  stem: Markdown;
  media: QuestionMedia | null;
  options: QuestionOption[];
  answer: AnswerKey | GroundTruthAnswer;
  tolerance: AnswerTolerance | null;
  explanation: Markdown;
  /** Overlays switched on after the learner answers. */
  revealOverlays: OverlayLayerId[];
  hints: QuestionHint[];
  tags: QuestionTags;
  points: number;
  timeLimitSec: number | null;
}

export type DistractorStrategy =
  | { type: 'nearest-classes'; count: number }
  | { type: 'geometry-offsets'; count: number; offsetsAtr: AtrMultiple[] }
  | { type: 'authored'; options: QuestionOption[] }
  | { type: 'none' };

export type SeedPolicy = { mode: 'random' } | { mode: 'pinned'; seeds: Seed[] };

export interface QuestionTemplate {
  id: QuestionTemplateId;
  type: QuestionType;
  status: ContentStatus;
  version: number;
  recipeSelector: {
    conceptIds: ConceptId[];
    archetypes: ExampleArchetype[];
    conditions: MarketCondition[];
    timeframes: TimeframeId[];
  };
  cursor: CursorRule;
  /** Prompt with slots, e.g. "Classify the interaction with {pool} on {tf}". */
  prompt: string;
  answerFrom: GroundTruthPath;
  distractors: DistractorStrategy;
  tolerance: AnswerTolerance | null;
  seedPolicy: SeedPolicy;
  explanation: Markdown;
  tags: Omit<QuestionTags, 'archetype' | 'condition'>;
  points: number;
  timeLimitSec: number | null;
}

/** questions.yaml inside a concept folder. */
export interface QuestionsFile {
  items: QuestionItem[];
  templates: QuestionTemplate[];
}

// ---- Quizzes, drills, assessments -----------------------------------------------------------------

export const QUIZ_MODES = ['practice', 'assessment', 'placement', 'daily', 'adaptive', 'timed-exam', 'drill'] as const;
export type QuizMode = (typeof QUIZ_MODES)[number];

export type FeedbackTiming = 'immediate' | 'end';

export interface QuizBlueprint {
  conceptIds: ConceptId[];
  counts: Partial<Record<QuestionType, number>>;
  difficulty: Partial<Record<`${Difficulty}`, Fraction>>;
  requiredArchetypes: ExampleArchetype[];
  minConditions: number;
  templateIds: QuestionTemplateId[];
}

export type QuizSelection =
  { type: 'fixed'; questionIds: QuestionId[] } | { type: 'blueprint'; blueprint: QuizBlueprint };

export interface QuizScoring {
  partialCredit: boolean;
  hintPenalty: Fraction;
  timeLimitSec: number | null;
  pointsByType: Partial<Record<QuestionType, number>>;
}

/** quizzes/<id>.yaml: a named quiz referenced by modules, lessons and unlock rules. */
export interface QuizDefinition {
  id: QuizId;
  title: string;
  description: Markdown;
  mode: QuizMode;
  selection: QuizSelection;
  scoring: QuizScoring;
  passScore: Percent;
  attemptsAllowed: number | null;
  shuffle: boolean;
  feedback: FeedbackTiming;
  status: ContentStatus;
}

/** drills/<id>.yaml: timed chart-recognition sets built from templates. */
export interface DrillDefinition {
  id: DrillId;
  title: string;
  description: Markdown;
  conceptIds: ConceptId[];
  templateIds: QuestionTemplateId[];
  items: number;
  timeLimitSec: number;
  scoring: 'accuracy' | 'accuracy-and-speed';
  status: ContentStatus;
}

/** assessments/<id>.yaml: placement test, track exam or module exam. */
export interface AssessmentDefinition {
  id: AssessmentId;
  kind: 'placement' | 'track-exam' | 'module-exam';
  trackId: TrackId | null;
  moduleId: ModuleId | null;
  quiz: QuizDefinition;
  /** Mastery probability above which a concept is marked tested out (placement only). */
  testOutThreshold: Probability | null;
}
