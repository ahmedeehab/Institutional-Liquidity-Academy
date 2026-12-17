/**
 * Interactive Learning Lab vocabulary (Phase 9): the five labs, run settings, the tasks built from a generated
 * scenario, the learner's responses and the scored results. Pure data; no framework.
 */

import type {
  AnnotationId,
  BaseLiquidityClass,
  ConceptId,
  ExampleArchetype,
  LibraryId,
  LiquidityClass,
  LiquiditySide,
  LiquidityTier,
  MarketCondition,
  TimeframeId,
  UtcMs,
} from '../core';
import type { GradeFactorId, SetupGrade, SetupGradeReport } from '../grading/types';

/** Version of the task and scoring rules. Saved runs record it, so a review knows whether it scores the same way. */
export const LAB_VERSION = '1.0.0';

/**
 * - map: mark the resting liquidity before the take.
 * - classify: replay the take and classify it.
 * - draw: after the shift, call the pool price is drawn to.
 * - plan: after the shift, place the entry, stop and target.
 * - grade: at the entry, tick the rubric factors the setup meets.
 */
export const LAB_IDS = ['map', 'classify', 'draw', 'plan', 'grade'] as const;
export type LabId = (typeof LAB_IDS)[number];

/** How hard the markets are: which example archetypes a run draws from. */
export const LAB_LEVELS = ['foundation', 'standard', 'institutional'] as const;
export type LabLevel = (typeof LAB_LEVELS)[number];

export const LEVEL_ARCHETYPES: Record<LabLevel, readonly ExampleArchetype[]> = {
  foundation: ['clean', 'complex', 'multi-timeframe'],
  standard: ['clean', 'complex', 'multi-timeframe', 'messy', 'multi-liquidity', 'multi-inducement', 'advanced'],
  institutional: [
    'clean',
    'complex',
    'multi-timeframe',
    'messy',
    'multi-liquidity',
    'multi-inducement',
    'advanced',
    'trap',
    'failed',
  ],
};

export const LAB_ROUND_COUNTS = [5, 10] as const;

export type LabScope =
  { kind: 'all' } | { kind: 'library'; library: LibraryId } | { kind: 'concept'; concept: ConceptId };

export interface LabRunSettings {
  lab: LabId;
  scope: LabScope;
  level: LabLevel;
  /** One market condition for every round, or null for a random one each round. */
  condition: MarketCondition | null;
  rounds: number;
  /** Seeds every round's choice of concept, archetype, condition and market. */
  seed: number;
}

/** What the lab needs to know about a concept to choose rounds; the recipe comes with the content chunk. */
export interface LabConceptRef {
  id: ConceptId;
  library: LibraryId;
  labs: LabId[];
}

/** One round's market: a concept's recipe generated in one cell. */
export interface LabCell {
  conceptId: ConceptId;
  condition: MarketCondition;
  archetype: ExampleArchetype;
  seed: number;
}

/** A pool shown or chosen in a lab, with what the chart can show of it. */
export interface LabPool {
  id: AnnotationId;
  price: number;
  side: LiquiditySide;
  tier: LiquidityTier;
  /** Short chart label ("Equal L", "Swing H"). */
  label: string;
  /** Plain name for lists ("internal equal lows"). */
  name: string;
  /** The pool the take just ran (no longer resting): offered when calling the draw as the continuation reading. */
  taken?: boolean;
}

interface TaskBase {
  timeframe: TimeframeId;
  /** Bars and annotations up to this time are shown while the learner works. */
  cursor: UtcMs;
  /** Kept in view when the chart opens. */
  focusTime: UtcMs;
  /** Average true range of the chart timeframe at the cursor, in price. */
  atr: number;
  precision: number;
  /** The last close at the cursor: levels above it are buy-side, below it sell-side. */
  lastClose: number;
  /** The main take's ground-truth event (spec id), for links and narrative; null for a setup that takes no liquidity. */
  takeSpecId: string | null;
}

export interface MapTask extends TaskBase {
  lab: 'map';
  /** The chart opens on the window from here to the cursor; the map asks only for pools formed in it. */
  viewFrom: UtcMs;
  /** Every horizontal pool resting at the cursor on the chart timeframe or above, formed in the window. */
  pools: LabPool[];
  /** The pool the take is about to run and the pool the move then delivers to: they count double. */
  keyPoolIds: AnnotationId[];
  /** How close a mark must be to a pool to count. */
  tolerance: number;
}

export interface ClassifyTask extends TaskBase {
  lab: 'classify';
  /** The replay runs from `cursor` to here, the take's completion plus two bars. */
  replayTo: UtcMs;
  answer: { cls: LiquidityClass; hybridSequence: BaseLiquidityClass[] | null; poolId: AnnotationId | null };
  /** Pools resting when the replay starts; empty when the taken pool is not a horizontal level. */
  options: LabPool[];
  /** The interaction annotation that records the take, revealed with the feedback. */
  interactionId: AnnotationId | null;
}

export interface DrawTask extends TaskBase {
  lab: 'draw';
  /** The pools resting after the shift, and the pool the take just ran: back through it is the continuation reading. */
  options: LabPool[];
  answer: { poolId: AnnotationId; side: LiquiditySide };
  /** The replay after the answer shows the delivery up to here. */
  revealTo: UtcMs;
}

export interface PlanTask extends TaskBase {
  lab: 'plan';
  direction: 'long' | 'short';
  /** The model's plan, shown with the feedback. */
  answer: { entry: number; stop: number; target: number };
  /** A plan that scores 100: the model's entry and stop, and the nearest target that pays 2 R. */
  best: { entry: number; stop: number; target: number };
  /** The reward a plan should reach: 2 R, or less when no liquidity ahead pays 2 R. */
  rewardGoal: number;
  /** The array the model enters in (or a narrow band around its entry). */
  zone: { id: AnnotationId; top: number; bottom: number; label: string };
  /**
   * The leg from where the setup began (the take, or the shift when the take comes later) to the cursor, from its
   * protected end: its midpoint splits discount from premium.
   */
  leg: { from: number; to: number };
  /** Resting pools on the trade's side, and the model's target when no pool sits there: where a target belongs. */
  targets: LabPool[];
  tolerance: number;
  revealTo: UtcMs;
}

export interface GradeTask extends TaskBase {
  lab: 'grade';
  report: SetupGradeReport;
  /** Factors the chart cannot show, stated as facts: the daily bias, the calendar and, with a twin, SMT. */
  offChart: { id: GradeFactorId; evidence: string }[];
}

export type LabTask = MapTask | ClassifyTask | DrawTask | PlanTask | GradeTask;

export type LabResponse =
  | { lab: 'map'; levels: number[] }
  | { lab: 'classify'; cls: LiquidityClass | null; poolId: AnnotationId | null }
  | { lab: 'draw'; poolId: AnnotationId | null }
  | { lab: 'plan'; entry: number | null; stop: number | null; target: number | null }
  | { lab: 'grade'; met: GradeFactorId[] };

/** One line of a score: what was checked, the points it earned and why. */
export interface LabScorePart {
  id: string;
  label: string;
  points: number;
  max: number;
  detail: string;
}

export type LabFeedback =
  | { lab: 'map'; found: AnnotationId[]; missed: AnnotationId[]; extra: number[] }
  | { lab: 'classify'; classRight: boolean; poolRight: boolean | null }
  | {
      lab: 'draw';
      chosen: AnnotationId | null;
      /** The chosen pool is on the same side of price (above or below) as the draw. */
      sideRight: boolean;
    }
  | {
      lab: 'plan';
      /** The learner's reward in R, when the levels are in order. */
      reward: number | null;
      modelReward: number;
      /** How the learner's plan would have played out after the cursor; not scored. */
      outcome: 'target' | 'stop' | 'not filled' | 'open';
    }
  | {
      lab: 'grade';
      factors: { id: GradeFactorId; learner: boolean; grader: boolean; weight: number; evidence: string }[];
      learnerGrade: SetupGrade;
      graderGrade: SetupGrade;
    };

export interface LabResult {
  /** 0 to 100. */
  score: number;
  parts: LabScorePart[];
  /** One sentence for the round. */
  summary: string;
  feedback: LabFeedback;
  /** Annotations to emphasise when the answer is revealed. */
  highlight: AnnotationId[];
}
