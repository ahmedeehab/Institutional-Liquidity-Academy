/**
 * Evaluation engine: process-first scoring of every trade, separate from P&L (Blueprint §14.4). A generated market's
 * ground truth says what the setup was; a trade is scored on how it read and traded that setup, whatever it made.
 */

import type {
  AnnotationId,
  ConceptId,
  Direction,
  Fraction,
  Percent,
  Price,
  RMultiple,
  SimSessionId,
  TradeId,
  UtcMs,
} from '../core';

export const PROCESS_COMPONENTS = [
  'context',
  'timing',
  'location',
  'stop-logic',
  'target-logic',
  'risk',
  'management',
] as const;
export type ProcessComponent = (typeof PROCESS_COMPONENTS)[number];

export type ProcessWeights = Record<ProcessComponent, number>;

export interface ProcessCheck {
  component: ProcessComponent;
  /** `unknown`: the market cannot say (an imported dataset has no ground truth); left out of the total. */
  result: 'pass' | 'partial' | 'fail' | 'unknown';
  score: Fraction;
  weight: number;
  reason: string;
  annotationIds: AnnotationId[];
  /** Playbook rule paths or rulebook ids behind the check. */
  ruleRefs: string[];
}

export interface ProcessScore {
  /** 0–100 over the checks that could be made. */
  total: Percent;
  /** `ground-truth`: a generated market's setup; `account`: risk and management only (imported data). */
  basis: 'ground-truth' | 'playbook' | 'both' | 'account';
  checks: ProcessCheck[];
}

export const OUTCOME_QUADRANTS = [
  'good-process-win',
  'good-process-loss',
  'poor-process-win',
  'poor-process-loss',
] as const;
export type OutcomeQuadrant = (typeof OUTCOME_QUADRANTS)[number];

export const MISTAKE_TAGS = [
  'against-setup',
  'entered-before-confirmation',
  'against-htf-bias',
  'outside-session-window',
  'stop-inside-sweep',
  'target-before-liquidity',
  'target-past-liquidity',
  'oversized',
  'moved-stop-away',
  'early-break-even',
  'no-invalidation-defined',
  'chased-displacement',
  'ignored-news-window',
  'revenge-trade',
  'early-exit',
] as const;
export type MistakeTag = (typeof MISTAKE_TAGS)[number];

export interface KeyMoment {
  time: UtcMs;
  label: string;
  annotationIds: AnnotationId[];
  /** Where it sits on the chart, when it has a price. */
  price: Price | null;
  kind: 'setup' | 'narrative' | 'trade';
}

/** The setup a generated market was built around, read from its ground truth. */
export interface SetupFacts {
  direction: Direction;
  /** The take that sets the trade up, and the extreme it printed (the setup's invalidation). */
  take: { startedAt: UtcMs; completedAt: UtcMs; extreme: Price; label: string; annotationIds: AnnotationId[] };
  /** The displacement or opening gap that confirms the shift. */
  shiftAt: UtcMs | null;
  /** The model trade the scenario engineered. */
  plan: { entry: Price; stop: Price; target: Price; at: UtcMs; until: UtcMs | null } | null;
  /** The liquidity the move was drawn to (the delivered pool, else the model's target). */
  draw: { price: Price; label: string; at: UtcMs | null } | null;
  /** The setup fails by design: the model's own trade is stopped. */
  failed: boolean;
  moments: KeyMoment[];
}

export interface TradeEvaluation {
  tradeId: TradeId;
  market: number;
  process: ProcessScore;
  rMultiple: RMultiple;
  /** Reward of the final target in R, as planned. */
  plannedR: RMultiple | null;
  win: boolean;
  quadrant: OutcomeQuadrant;
  mistakes: MistakeTag[];
  keyMoments: KeyMoment[];
  conceptIds: ConceptId[];
}

/** A market's setup and whether it was traded (missed setups are as instructive as taken ones). */
export interface SetupOpportunity {
  market: number;
  conceptId: ConceptId | null;
  direction: Direction;
  entry: Price;
  stop: Price;
  target: Price;
  at: UtcMs;
  rewardR: RMultiple;
  /** What the model's own trade did. */
  outcome: 'target' | 'stop';
  taken: boolean;
}

export interface MistakeCost {
  tag: MistakeTag;
  count: number;
  /** Net R of the trades that carry the tag. */
  costR: RMultiple;
}

export interface Debrief {
  sessionId: SimSessionId;
  evaluations: TradeEvaluation[];
  averageProcess: Percent | null;
  netR: RMultiple;
  summary: string;
  groundTruthAvailable: boolean;
  opportunities: SetupOpportunity[];
  mistakes: MistakeCost[];
  /** A journal entry for the session in Markdown, to copy or edit (not saved by the simulator). */
  journalDraft: string;
}
