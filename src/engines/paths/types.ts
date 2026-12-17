/**
 * Learning path engine: unlock rules, node states, placement and next-best-action recommendations
 * (Blueprint §17).
 */

import type {
  AttemptId,
  BooleanTree,
  ConceptId,
  Fraction,
  LessonId,
  ModuleId,
  Percent,
  Probability,
  QuizId,
  TrackId,
  Uuid,
  UtcMs,
} from '../core';
import type { ConceptMastery, MasteryLevel } from '../mastery';

export type UnlockPredicate =
  | { type: 'lesson-completed'; lessonId: LessonId }
  | { type: 'module-passed'; moduleId: ModuleId }
  | { type: 'track-completed'; trackId: TrackId }
  | { type: 'quiz-passed'; quizId: QuizId; minScore: Percent }
  | { type: 'mastery-at-least'; conceptId: ConceptId; level: MasteryLevel }
  | { type: 'sim-process-at-least'; conceptId: ConceptId; minScore: Percent; minTrades: number }
  | { type: 'tested-out'; conceptId: ConceptId };

export type UnlockRule = BooleanTree<UnlockPredicate>;

export const PATH_NODE_STATES = ['locked', 'available', 'in-progress', 'completed', 'mastered', 'tested-out'] as const;
export type PathNodeState = (typeof PATH_NODE_STATES)[number];

export type PathNodeType = 'track' | 'module' | 'lesson' | 'concept';

export interface PathGraphNode {
  id: string;
  type: PathNodeType;
  title: string;
  parentId: string | null;
  order: number;
  unlock: UnlockRule | null;
  conceptIds: ConceptId[];
  estimatedMinutes: number;
}

export interface GraphLayout {
  width: number;
  height: number;
  nodes: { id: string; x: number; y: number; layer: number }[];
  edges: { from: string; to: string; points: { x: number; y: number }[] }[];
}

/** Built at compile time from tracks, modules, lessons and concept prerequisites. */
export interface PathGraph {
  nodes: PathGraphNode[];
  prerequisites: { from: ConceptId; to: ConceptId }[];
  layout: GraphLayout | null;
}

export interface PathNode {
  id: string;
  type: PathNodeType;
  state: PathNodeState;
  progress: Fraction;
  /** Predicates still unmet, for "why is this locked?". */
  lockedBy: UnlockPredicate[];
}

export type LessonStatus = 'not-started' | 'in-progress' | 'completed';

/** Inputs the engine evaluates rules against. */
export interface ProgressSnapshot {
  at: UtcMs;
  mastery: Record<ConceptId, ConceptMastery>;
  lessons: Record<LessonId, LessonStatus>;
  modulesPassed: ModuleId[];
  tracksCompleted: TrackId[];
  quizBest: Record<QuizId, Percent>;
  testedOut: ConceptId[];
  dueCards: number;
  simByConcept: Record<ConceptId, { trades: number; averageProcess: Percent | null }>;
}

export const RECOMMENDATION_KINDS = [
  'next-lesson',
  'due-reviews',
  'weak-prerequisite',
  'breadth-drill',
  'simulator-session',
  'spiral-revisit',
] as const;
export type RecommendationKind = (typeof RECOMMENDATION_KINDS)[number];

export const RECOMMENDATION_FACTORS = [
  'prerequisite-gap',
  'due-urgency',
  'path-order',
  'breadth-gap',
  'recency-penalty',
] as const;
export type RecommendationFactor = (typeof RECOMMENDATION_FACTORS)[number];
export type RecommendationWeights = Record<RecommendationFactor, number>;

export interface Recommendation {
  id: string;
  kind: RecommendationKind;
  title: string;
  /** Shown to the learner, e.g. "23 cards due". */
  reason: string;
  href: string;
  score: number;
  factors: Record<RecommendationFactor, number>;
  conceptIds: ConceptId[];
}

export interface PlacementResult {
  attemptId: AttemptId;
  testedOut: ConceptId[];
  scores: Record<ConceptId, Probability>;
  completedAt: UtcMs;
}

export interface CustomPath {
  id: Uuid;
  name: string;
  conceptIds: ConceptId[];
  createdAt: UtcMs;
  updatedAt: UtcMs;
}
