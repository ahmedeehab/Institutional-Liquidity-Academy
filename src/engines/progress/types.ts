/**
 * Progress tracking (Blueprint §16): the learning record store's statements, active time and streaks, periods,
 * the statistics of each practice source, the facts achievements are judged on, and the achievements themselves.
 * Pure types: the database records extend them, and the pages and the tracker compute with them.
 */

import type {
  AchievementId,
  ConceptId,
  ExampleArchetype,
  Fraction,
  IsoDate,
  LibraryId,
  LiquidityClass,
  MarketCondition,
  Percent,
  RMultiple,
  TimeframeId,
  UtcMs,
} from '../core';
import type { LabId } from '../lab/types';
import type { MasteryLevel, WeakSpot } from '../mastery/types';
import type { RateEstimate } from '../statistics/types';

// ---- The learning record store (§16.1): ./statements, kept apart so the database layer takes only it ---------

export * from './statements';

// ---- Active time, goals and streaks (§16.3) ---------------------------------------------------------

/** Where active time was spent, from the route. */
export const ACTIVITY_AREAS = [
  'library',
  'lab',
  'practice',
  'simulator',
  'journal',
  'playbooks',
  'progress',
  'other',
] as const;
export type ActivityArea = (typeof ACTIVITY_AREAS)[number];

/** One calendar day's active time, in the profile's display time zone. */
export interface ActivityDay {
  day: IsoDate;
  activeMs: number;
  byArea: Partial<Record<ActivityArea, number>>;
  /** The goal in force that day (a later change of goal does not rewrite it). */
  goalMinutes: number;
}

export const DAY_STATUSES = ['met', 'frozen', 'partial', 'logged', 'missed', 'today', 'future'] as const;
/**
 * `met`: the goal reached; `frozen`: a missed day the week's freeze kept the streak over; `partial`: some active time,
 * under the goal; `logged`: before time was tracked, a day with progress events (it counts as met); `missed`: no
 * time; `today`: the goal not yet reached today; `future`: after today.
 */
export type DayStatus = (typeof DAY_STATUSES)[number];

export interface StreakDay {
  day: IsoDate;
  minutes: number;
  status: DayStatus;
}

export interface StreakSummary {
  goalMinutes: number;
  /** Days met in a row, ending today if met or else yesterday; frozen days keep it but do not add to it. */
  current: number;
  longest: number;
  todayMinutes: number;
  todayMet: boolean;
  /** Whether this week's freeze is still unused. */
  freezeAvailable: boolean;
  /** Days kept by a freeze in the current streak. */
  frozenDays: IsoDate[];
  /** Days the goal was met, all time. */
  goalDays: number;
  totalMinutes: number;
}

// ---- Periods ---------------------------------------------------------------------------------------------

export const PERIOD_KINDS = ['week', 'month'] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

export interface PeriodRange {
  kind: PeriodKind;
  /** "2026-W51" or "2026-12". */
  key: string;
  start: IsoDate;
  /** Inclusive. */
  end: IsoDate;
}

/** What happened on one day, from every source. */
export interface DayTotals {
  day: IsoDate;
  minutes: number;
  byArea: Partial<Record<ActivityArea, number>>;
  goalMet: boolean;
  questions: number;
  questionsCorrect: number;
  labRounds: number;
  labPassed: number;
  labScoreSum: number;
  simTrades: number;
  simR: RMultiple;
  simProcessSum: number;
  simProcessCount: number;
  journalEntries: number;
  journalR: RMultiple;
  journalClosed: number;
  reviews: number;
  conceptsViewed: ConceptId[];
  conceptsPractised: ConceptId[];
  achievements: AchievementId[];
  /** Concepts reaching proficient, mastered or institutional that day. */
  levelsReached: { conceptId: ConceptId; level: MasteryLevel }[];
}

export interface PeriodSummary {
  range: PeriodRange;
  days: DayTotals[];
  minutes: number;
  activeDays: number;
  goalDays: number;
  questions: number;
  questionAccuracy: Percent | null;
  labRounds: number;
  labAverage: Percent | null;
  labPassRate: Percent | null;
  simTrades: number;
  simR: RMultiple;
  simAverageProcess: Percent | null;
  journalEntries: number;
  journalR: RMultiple;
  reviews: number;
  conceptsViewed: number;
  conceptsPractised: number;
  achievements: number;
  levelsReached: number;
  byArea: Partial<Record<ActivityArea, number>>;
}

// ---- Practice (quiz history) -----------------------------------------------------------------------

export interface PracticeItemResult {
  instanceId: string;
  questionId: string | null;
  type: string;
  conceptIds: ConceptId[];
  correct: boolean;
  timeMs: number;
  /** The question's stem as plain text. */
  stem: string;
}

export interface PracticeAttemptSummary {
  id: string;
  quizId: string | null;
  title: string;
  mode: string;
  conceptIds: ConceptId[];
  startedAt: UtcMs;
  finishedAt: UtcMs | null;
  status: 'in-progress' | 'finished' | 'abandoned';
  answered: number;
  total: number;
  correct: number;
  score: Percent | null;
  items: PracticeItemResult[];
}

export interface QuestionHistory {
  questionId: string;
  stem: string;
  conceptIds: ConceptId[];
  type: string;
  attempts: number;
  correct: number;
  lastAt: UtcMs;
}

export interface PracticeStats {
  attempts: PracticeAttemptSummary[];
  questions: number;
  correct: number;
  accuracy: RateEstimate | null;
  /** Questions answered at least once. */
  distinctQuestions: number;
  perfectAttempts: number;
  byType: Record<string, { answered: number; correct: number }>;
  /** The questions most often missed, then the least recently right. */
  missed: QuestionHistory[];
}

// ---- Pattern recognition (the lab and chart questions) ----------------------------------------------

/** A lab round as the statistics read it. */
export interface LabRoundFact {
  lab: LabId;
  runId: string;
  conceptId: ConceptId;
  archetype: ExampleArchetype;
  condition: MarketCondition;
  timeframe: TimeframeId;
  score: number;
  passed: boolean;
  elapsedMs: number;
  at: UtcMs;
  /** The class the round's take was, and the one answered (classify rounds recorded since v0.13.0). */
  expectedClass: LiquidityClass | null;
  answeredClass: LiquidityClass | null;
  /** The grader's grade and the learner's (grade rounds recorded since v0.13.0). */
  expectedGrade: string | null;
  answeredGrade: string | null;
}

export interface LabRunFact {
  id: string;
  lab: LabId;
  status: 'in-progress' | 'finished';
  score: number | null;
  rounds: number;
  startedAt: UtcMs;
  finishedAt: UtcMs | null;
}

export interface AccuracyCell {
  attempts: number;
  passed: number;
  scoreSum: number;
}

export interface LabStats {
  lab: LabId;
  runs: number;
  finishedRuns: number;
  rounds: number;
  passed: number;
  average: Percent | null;
  passRate: RateEstimate | null;
  best: number | null;
  /** Mean score of the last ten rounds, and of the ten before. */
  recent: Percent | null;
  previous: Percent | null;
  lastAt: UtcMs | null;
}

export interface ConfusionMatrix<T extends string> {
  labels: readonly T[];
  /** counts[expected][answered] */
  counts: Record<T, Record<T, number>>;
  total: number;
  correct: number;
}

export interface RecognitionStats {
  labs: LabStats[];
  rounds: number;
  passed: number;
  byArchetype: Partial<Record<ExampleArchetype, AccuracyCell>>;
  byCondition: Partial<Record<MarketCondition, AccuracyCell>>;
  byClass: Partial<Record<LiquidityClass, AccuracyCell>>;
  /** Classify rounds and classify questions: the class of the take against the one answered. */
  classes: ConfusionMatrix<LiquidityClass>;
  /** Grade rounds and grading questions: the grader's grade against the one given. */
  grades: ConfusionMatrix<string>;
  /** Trap and failed examples read right: what a pattern-recognition achievement counts. */
  trapsRight: number;
}

// ---- Simulator ----------------------------------------------------------------------------------------

export interface SimTradeFact {
  sessionId: string;
  tradeId: string;
  mode: string;
  conceptIds: ConceptId[];
  archetype: ExampleArchetype | null;
  condition: MarketCondition | null;
  rMultiple: RMultiple;
  process: Percent | null;
  closedAt: UtcMs;
  followedPlan: boolean | null;
}

export interface SimSessionFact {
  id: string;
  mode: string;
  name: string;
  status: 'running' | 'paused' | 'ended';
  createdAt: UtcMs;
  endedAt: UtcMs | null;
  trades: number;
  netR: RMultiple;
  challenge: 'in-progress' | 'passed' | 'failed' | null;
  markets: number;
  marketsPlayed: number;
  playbook: boolean;
}

export interface SimStats {
  sessions: number;
  endedSessions: number;
  byMode: Record<string, { sessions: number; trades: number; netR: RMultiple }>;
  trades: number;
  wins: number;
  winRate: RateEstimate | null;
  expectancyR: RMultiple | null;
  netR: RMultiple;
  averageProcess: Percent | null;
  goodProcess: number;
  /** Process × outcome: good or poor process (70) against a win or not. */
  quadrants: { earned: number; normalLoss: number; lucky: number; poor: number };
  /** The longest run of trades with a good process. */
  bestDisciplineRun: number;
  challengesPassed: number;
  challengesFailed: number;
  gauntletsFinished: number;
  playbookSessions: number;
  /** Mean process score by ISO week, oldest first (the last twelve). */
  processByWeek: { week: string; average: Percent; trades: number }[];
}

// ---- Journal -------------------------------------------------------------------------------------------

export interface JournalStats {
  entries: number;
  byKind: Record<string, number>;
  closed: number;
  wins: number;
  winRate: RateEstimate | null;
  expectancyR: RMultiple | null;
  netR: RMultiple;
  reviewed: number;
  flagged: number;
  unreviewed: number;
  /** Mean share of the checklist met, over entries that filled one in. */
  checklist: Percent | null;
  withPlaybook: number;
  reviewsWritten: number;
  topMistakes: { tag: string; count: number; netR: RMultiple }[];
  /** Days with at least one entry opened, all time. */
  journalDays: number;
  /** Net R by month, oldest first (the last twelve). */
  rByMonth: { month: string; netR: RMultiple; trades: number }[];
}

// ---- Learning progress -------------------------------------------------------------------------------

/** A concept as the progress pages and the domain radar read it. */
export interface ProgressConcept {
  id: ConceptId;
  title: string;
  library: LibraryId;
  domainIds: string[];
  prerequisites: ConceptId[];
  classification: LiquidityClass;
}

export interface LibraryProgress {
  library: LibraryId;
  concepts: number;
  byLevel: Record<MasteryLevel, number>;
  /** Concepts opened, practised, and proficient or above, as shares of the library (0–100). */
  explored: Percent;
  practised: Percent;
  proficient: Percent;
}

// ---- Facts and achievements ------------------------------------------------------------------------

/** Every number an achievement can ask about, computed once from all the sources. */
export const PROGRESS_METRICS = [
  'conceptsViewed',
  'librariesViewed',
  'questionsAnswered',
  'questionsCorrect',
  'perfectPractice',
  'practiceAttempts',
  'labRounds',
  'labRunsFinished',
  'perfectLabRuns',
  'labsPlayed',
  'trapsRight',
  'classesRight',
  'simTrades',
  'simGoodProcess',
  'disciplineRun',
  'challengesPassed',
  'gauntletsFinished',
  'playbookSessions',
  'journalEntries',
  'journalReviewed',
  'reviewsWritten',
  'playbookVersions',
  'playbookScans',
  'streakDays',
  'longestStreak',
  'goalDays',
  'activeHours',
  'conceptsPractising',
  'conceptsProficient',
  'conceptsMastered',
  'conceptsInstitutional',
] as const;
export type ProgressMetric = (typeof PROGRESS_METRICS)[number];

export type ProgressFacts = Record<ProgressMetric, number>;

export const ACHIEVEMENT_CATEGORIES = [
  'learning',
  'practice',
  'recognition',
  'simulator',
  'journal',
  'playbooks',
  'consistency',
  'mastery',
] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export const ACHIEVEMENT_TIERS = ['bronze', 'silver', 'gold'] as const;
export type AchievementTier = (typeof ACHIEVEMENT_TIERS)[number];

/** A rule over the facts: unlocked once the metric reaches the target. */
export interface AchievementRule {
  metric: ProgressMetric;
  target: number;
}

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  rule: AchievementRule;
}

export interface AchievementStatus {
  definition: AchievementDefinition;
  current: number;
  /** 0–1 toward the target. */
  progress: Fraction;
  unlocked: boolean;
  unlockedAt: UtcMs | null;
}

// ---- The snapshot home and the profile page show ----------------------------------------------------------

/**
 * What the tracker last computed, kept for the pages that show a summary (home, the profile) so they need not load
 * and compute everything themselves.
 */
export interface ProgressSnapshot {
  version: 1;
  computedAt: UtcMs;
  /** The day it was computed on, in the profile's zone. */
  day: IsoDate;
  streak: StreakSummary;
  facts: ProgressFacts;
  /** This ISO week's figures so far. */
  week: {
    key: string;
    questions: number;
    questionAccuracy: Percent | null;
    labRounds: number;
    simTrades: number;
    conceptsPractised: number;
  };
  /** The concepts to work on next (up to three). */
  weakSpots: WeakSpot[];
  /** Unlocked achievements, newest first. */
  unlocked: AchievementStatus[];
  /** The locked achievements nearest to unlocking (up to three). */
  next: AchievementStatus[];
  achievementCount: number;
}
