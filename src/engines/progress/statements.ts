/**
 * The learning record's statements (Blueprint §16.1): the vocabulary the database layer stores and every source
 * writes. Kept in its own module so the database's records carry nothing else of the progress engine.
 */

import type {
  ConceptId,
  ExampleArchetype,
  Fraction,
  LiquidityClass,
  MarketCondition,
  TimeframeId,
  UtcMs,
} from '../core';

export const LEARNING_VERBS = [
  'viewed',
  'started',
  'completed',
  'answered',
  'reviewed',
  'scored',
  'traded',
  'passed',
  'failed',
  'tested-out',
] as const;
export type LearningVerb = (typeof LEARNING_VERBS)[number];

export const LEARNING_OBJECT_TYPES = [
  'lesson',
  'section',
  'concept',
  'question',
  'quiz',
  'card',
  'drill',
  'scenario',
  'trade',
  'module',
  'track',
  'placement',
] as const;
export type LearningObjectType = (typeof LEARNING_OBJECT_TYPES)[number];

export const LEARNING_SOURCES = [
  'lesson',
  'quiz',
  'flashcards',
  'drill',
  'lab',
  'simulator',
  'journal',
  'library',
] as const;
export type LearningSource = (typeof LEARNING_SOURCES)[number];

export interface LearningResult {
  score: Fraction | null;
  success: boolean | null;
  durationMs: number | null;
  response: unknown;
}

export interface LearningContext {
  source: LearningSource;
  archetype: ExampleArchetype | null;
  condition: MarketCondition | null;
  timeframe: TimeframeId | null;
  classification: LiquidityClass | null;
}

/** An xAPI-style statement: the actor is the profile that stores it. */
export interface LearningStatement {
  at: UtcMs;
  verb: LearningVerb;
  objectType: LearningObjectType;
  objectId: string;
  conceptIds: ConceptId[];
  result: LearningResult;
  context: LearningContext;
}
