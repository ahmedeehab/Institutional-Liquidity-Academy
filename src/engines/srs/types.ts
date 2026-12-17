/**
 * Spaced repetition (FSRS through ts-fsrs). Memory state is stored as plain numbers so it survives
 * IndexedDB and JSON backups; the adapter converts to and from the library's Date-based card.
 */

import type { CardId, ConceptId, DeckId, Probability, UtcMs } from '../core';

export const RATINGS = ['again', 'hard', 'good', 'easy'] as const;
export type Rating = (typeof RATINGS)[number];

export const CARD_STATES = ['new', 'learning', 'review', 'relearning'] as const;
export type CardStateName = (typeof CARD_STATES)[number];

/** Mirrors the ts-fsrs card fields (minus the deprecated elapsed_days). */
export interface FsrsMemoryState {
  due: UtcMs;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: CardStateName;
  lastReview: UtcMs | null;
}

export interface DeckSettings {
  newPerDay: number;
  reviewLimit: number;
  desiredRetention: Probability;
  maximumIntervalDays: number;
  learningStepsMinutes: number[];
  relearningStepsMinutes: number[];
  buryNewSiblings: boolean;
  /** Interleaving: no more than this many consecutive cards from one concept. */
  maxSameConceptInARow: number;
  enableFuzz: boolean;
}

/** Everything the session builder needs to know about one card. */
export interface SchedulableCard {
  cardId: CardId;
  deckId: DeckId;
  conceptIds: ConceptId[];
  siblingGroup: string | null;
  memory: FsrsMemoryState | null;
  suspended: boolean;
  buriedUntil: UtcMs | null;
  /** Position in curriculum order, for introducing new cards. */
  curriculumOrder: number;
}

export type QueueKind = 'new' | 'learning' | 'review';

export interface ReviewQueueItem {
  cardId: CardId;
  deckId: DeckId;
  kind: QueueKind;
  due: UtcMs;
  conceptIds: ConceptId[];
}

export interface ReviewSessionPlan {
  generatedAt: UtcMs;
  items: ReviewQueueItem[];
  counts: Record<QueueKind, number>;
  /** Cram sessions never change schedules. */
  cram: boolean;
}

export interface ReviewOutcome {
  cardId: CardId;
  rating: Rating;
  reviewedAt: UtcMs;
  elapsedMs: number;
  before: FsrsMemoryState | null;
  after: FsrsMemoryState;
}

/** Thin wrapper over ts-fsrs, so the rest of the app never imports the library directly. */
export interface SchedulerAdapter {
  next(memory: FsrsMemoryState | null, rating: Rating, now: UtcMs, settings: DeckSettings): FsrsMemoryState;
  preview(memory: FsrsMemoryState | null, now: UtcMs, settings: DeckSettings): Record<Rating, FsrsMemoryState>;
  retrievability(memory: FsrsMemoryState, now: UtcMs): Probability;
}
