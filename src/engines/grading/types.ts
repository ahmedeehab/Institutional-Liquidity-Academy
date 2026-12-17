/**
 * Setup grading (A+ Trade Models): the house rubric, a model's own requirements and the report a graded setup gets.
 *
 * A grade judges the setup at the moment of entry, from what the chart showed then: the outcome is reported beside
 * it, never folded into it, because an A+ setup can still lose.
 */

import type { ConceptId } from '../core';

export const GRADE_FACTOR_IDS = [
  'htf-bias',
  'draw',
  'time',
  'liquidity',
  'inducement',
  'shift',
  'smt',
  'location',
  'confluence',
  'reward',
  'reward-3',
  'calendar',
] as const;
export type GradeFactorId = (typeof GRADE_FACTOR_IDS)[number];

export const GRADE_FACTOR_GROUPS = ['narrative', 'time', 'liquidity', 'structure', 'location', 'risk'] as const;
export type GradeFactorGroup = (typeof GRADE_FACTOR_GROUPS)[number];

/** Best first. */
export const SETUP_GRADES = ['A+', 'A', 'B', 'C'] as const;
export type SetupGrade = (typeof SETUP_GRADES)[number];

export interface GradeFactorSpec {
  id: GradeFactorId;
  group: GradeFactorGroup;
  /** Short label, e.g. "Trades with the daily bias". */
  label: string;
  weight: number;
  /** A gate must be met for an A or A+ grade. */
  gate: boolean;
}

/** A grade is the first band, best first, whose score and missed gates the setup meets. */
export interface GradeBand {
  grade: SetupGrade;
  minScore: number;
  maxMissedGates: number;
}

/** The measurable thresholds behind the factors. */
export interface GradingParams {
  /** Completed daily bars the daily bias is read over. */
  htfLookbackDays: number;
  /** Daily move, in daily ATR, that counts as a bias. */
  htfMinMoveAtr: number;
  /** Liquidity score (0–100) a taken pool needs when it is not external. */
  liquidityMinScore: number;
  /** Session or higher-timeframe significance (0–100) that makes a pool count as a draw or as meaningful. */
  significanceMin: number;
  /** Displacement, in ATR of bodies, that confirms a turn without a structure break. */
  shiftMinBodyAtr: number;
  /** How far back into the leg the entry must be: 0.5 is the leg's equilibrium. */
  locationMinRetracement: number;
  /** Optimal trade entry band, as retracements of the leg. */
  ote: [number, number];
  /** Reward, in R, the gate asks for. */
  minReward: number;
  /** Reward, in R, that earns the extra point. */
  bonusReward: number;
}

export interface GradingRubric {
  version: string;
  factors: GradeFactorSpec[];
  grades: GradeBand[];
  params: GradingParams;
}

/** What an A+ model asks on top of the house rubric. */
export interface ModelGrading {
  /** The entry model this A+ model upgrades. */
  upgrades: ConceptId;
  /** Factors that are gates for this model as well as the house gates. */
  requires: GradeFactorId[];
  /** Session windows (session profile ids) where the take counts for the time factor; empty means the killzones. */
  windows: string[];
}

export interface FactorResult {
  id: GradeFactorId;
  met: boolean;
  gate: boolean;
  weight: number;
  /** What the chart shows, in one sentence. */
  evidence: string;
}

export interface GradeSummary {
  grade: SetupGrade;
  score: number;
  maxScore: number;
  missedGates: GradeFactorId[];
}

export interface SetupGradeReport extends GradeSummary {
  factors: FactorResult[];
  direction: 'long' | 'short';
  /** Planned reward in R. */
  rewardRisk: number;
  /** What happened after the entry: the target or the stop first, or neither by the end of the chart. */
  outcome: 'target' | 'stop' | 'open';
}
