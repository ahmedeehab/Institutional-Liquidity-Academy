/**
 * Mastery engine: Bayesian knowledge tracing with breadth gates (Blueprint §16.2).
 * A concept is not mastered until it is recognized in failed and trap examples
 * across several conditions and timeframes.
 */

import type {
  ConceptId,
  DomainId,
  ExampleArchetype,
  Fraction,
  MarketCondition,
  Percent,
  Probability,
  TimeframeId,
  UtcMs,
} from '../core';

export const MASTERY_LEVELS = [
  'unseen',
  'introduced',
  'practising',
  'proficient',
  'mastered',
  'institutional',
] as const;
export type MasteryLevel = (typeof MASTERY_LEVELS)[number];

export const MASTERY_EVIDENCE_TYPES = [
  'lesson-view',
  'checkpoint',
  'quiz-choice',
  'quiz-chart',
  'drill',
  'flashcard',
  'simulator-trade',
  'journal-trade',
] as const;
export type MasteryEvidenceType = (typeof MASTERY_EVIDENCE_TYPES)[number];

export interface BktParams {
  pInit: Probability;
  pLearn: Probability;
  pSlip: Probability;
  pGuess: Probability;
}

export interface MasteryEvidence {
  conceptId: ConceptId;
  type: MasteryEvidenceType;
  correct: boolean;
  score: Fraction | null;
  archetype: ExampleArchetype | null;
  condition: MarketCondition | null;
  timeframe: TimeframeId | null;
  at: UtcMs;
}

export interface MasteryModelConfig {
  /** Per evidence type; a type without parameters (a view, a journal review) moves the level but not p. */
  bkt: Partial<Record<MasteryEvidenceType, BktParams>>;
  /** The prior before any evidence. */
  pInit: Probability;
  /** Harder archetypes count more: the share of an update an example of the archetype makes (0–1). */
  archetypeWeights: Record<ExampleArchetype, number>;
  /** A simulator trade is correct evidence at this process score or above; a lab round at its pass score. */
  goodProcess: Percent;
  gates: {
    proficient: { minP: Probability; minArchetypes: number; requiredArchetypes: ExampleArchetype[] };
    /**
     * `minStabilityDays`: flashcard stability, which the flashcard engine will report; until it exists, retention is
     * read from the evidence itself: right answers on the concept this many days apart.
     */
    mastered: { minConditions: number; minTimeframes: number; minStabilityDays: number };
    institutional: { minTrades: number; minAverageProcess: Percent };
  };
}

export interface CoverageCell {
  attempts: number;
  correct: number;
  lastAt: UtcMs | null;
}

export interface ConceptMastery {
  conceptId: ConceptId;
  p: Probability;
  level: MasteryLevel;
  /** Scored evidence of every kind (views not counted). */
  evidenceCount: number;
  /** Scored evidence that was right. */
  correctCount: number;
  firstSeenAt: UtcMs | null;
  lastEvidenceAt: UtcMs | null;
  /** Days between the first and the last right answer: retention until flashcards report stability. */
  retentionSpanDays: number | null;
  byArchetype: Partial<Record<ExampleArchetype, CoverageCell>>;
  byCondition: Partial<Record<MarketCondition, CoverageCell>>;
  byTimeframe: Partial<Record<TimeframeId, CoverageCell>>;
  /** Median FSRS stability of the concept's cards, in days. */
  retentionStabilityDays: number | null;
  simTrades: number;
  simAverageProcess: Percent | null;
  updatedAt: UtcMs;
}

export interface DomainMastery {
  domainId: DomainId;
  /** Mean p of the domain's concepts, weighted by how many concepts depend on each (unseen concepts count as 0). */
  score: Probability;
  conceptCount: number;
  /** Concepts of the domain with any scored evidence. */
  practised: number;
}

/** When a concept first reached a level, replaying the evidence in time order. */
export interface LevelReached {
  conceptId: ConceptId;
  level: MasteryLevel;
  at: UtcMs;
}

/** A concept to work on, and why. */
export interface WeakSpot {
  conceptId: ConceptId;
  p: Probability;
  level: MasteryLevel;
  reason: 'low-accuracy' | 'missing-archetypes' | 'missing-conditions' | 'stale' | 'not-practised';
  /** The archetypes or conditions still missing, for the reason text. */
  missing: string[];
}
