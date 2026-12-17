/**
 * What the progress statistics read from each source, as the structural shapes the database records already have
 * (engines import no database code; a quiz attempt record, a lab run record or a simulator session record is passed
 * as it is).
 */

import type { ConceptId, ExampleArchetype, LiquidityClass, MarketCondition, TimeframeId, UtcMs } from '../core';
import type { LabId } from '../lab/types';
import type { ActivityDay, LearningStatement } from './types';

/** A practice or quiz attempt: the items shown and the answers given (the first answer to each counts). */
export interface AttemptInput {
  id: string;
  quizId: string | null;
  mode: string;
  status: 'in-progress' | 'finished' | 'abandoned';
  assembled: {
    title: string;
    items: readonly {
      instanceId: string;
      questionId: string | null;
      type: string;
      stem: string;
      /** A classify question's class and a grading question's grade are what the confusion matrices read. */
      answerKey: { type: string; class?: LiquidityClass; grade?: string };
      tags: {
        conceptIds: readonly ConceptId[];
        archetype: ExampleArchetype | null;
        condition: MarketCondition | null;
      };
    }[];
  };
  responses: readonly {
    instanceId: string;
    response: { type: string; class?: LiquidityClass; grade?: string } | null;
    correct: boolean;
    timeMs: number;
  }[];
  startedAt: UtcMs;
  finishedAt: UtcMs | null;
}

export type LabTruthInput =
  { lab: 'classify'; cls: LiquidityClass } | { lab: 'grade'; grade: string; learnerGrade: string };

export interface LabRoundInput {
  cell: { conceptId: ConceptId; condition: MarketCondition; archetype: ExampleArchetype; seed: number };
  timeframe: TimeframeId;
  /** A classify round's answer carries the class chosen. */
  response: { lab: LabId; cls?: LiquidityClass | null };
  score: number;
  parts: readonly { id: string; points: number; max: number }[];
  elapsedMs: number;
  answeredAt: UtcMs;
  truth?: LabTruthInput;
}

export interface LabRunInput {
  id: string;
  lab: LabId;
  status: 'in-progress' | 'finished';
  rounds: readonly LabRoundInput[];
  score: number | null;
  startedAt: UtcMs;
  finishedAt: UtcMs | null;
}

export interface SimSessionInput {
  id: string;
  mode: string;
  name: string;
  status: 'running' | 'paused' | 'ended';
  createdAt: UtcMs;
  endedAt: UtcMs | null;
  config: { markets: readonly unknown[]; playbook?: unknown };
  result: {
    netR: number;
    trades: number;
    wins: number;
    averageProcess: number | null;
    challengeStatus: string | null;
    marketsPlayed: number;
  } | null;
}

/** A journal review note (a day's or a week's review) by its owner id and when it was written. */
export interface ReviewNoteInput {
  ownerId: string;
  createdAt: UtcMs;
}

/** Everything the facts, the day totals and the achievements are computed from. */
export interface ProgressSources {
  statements: readonly LearningStatement[];
  activity: readonly ActivityDay[];
  /** When time tracking began (the earliest activity day's first write); null before it has. */
  trackingSince: UtcMs | null;
  attempts: readonly AttemptInput[];
  labRuns: readonly LabRunInput[];
  simSessions: readonly SimSessionInput[];
  /** Live journal entries: when each was opened, closed, reviewed, and its result. */
  journal: readonly JournalEntryInput[];
  reviewNotes: readonly ReviewNoteInput[];
  playbookVersions: number;
  playbookScans: number;
  achievements: readonly { achievementId: string; unlockedAt: UtcMs }[];
}

export interface JournalEntryInput {
  id: string;
  kind: string;
  status: string;
  openedAt: UtcMs;
  closedAt: UtcMs | null;
  outcome: { rMultiple: number | null };
  review: { status: string; reviewedAt: UtcMs | null };
  plan: { playbookVersionId: string | null; checklist: Record<string, boolean> };
}

/** What the progress pages need beyond the sources: the profile's zone, goal and the current time. */
export interface ProgressClock {
  zone: string;
  now: UtcMs;
  goalMinutes: number;
}
