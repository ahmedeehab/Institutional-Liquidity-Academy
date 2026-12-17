/**
 * Learning Lab runs (Phase 9). A run stores its settings and, per round, the market's cell, the response and the
 * score; the market itself is not stored, because the cell regenerates it exactly (see engines/scenario/examples).
 */

import type { LiquidityClass, ProfileId, TimeframeId, Uuid, UtcMs } from '@/engines/core';
import type { SetupGrade } from '@/engines/grading/types';
import type { LabCell, LabId, LabResponse, LabRunSettings } from '@/engines/lab';

/**
 * What the round's market held, kept with the answer for the confusion matrices of the progress pages (v0.13.0):
 * a classify round's class of the take, a grade round's rubric grade and the grade the learner's ticks gave.
 */
export type LabRoundTruth =
  { lab: 'classify'; cls: LiquidityClass } | { lab: 'grade'; grade: SetupGrade; learnerGrade: SetupGrade };

export interface LabRoundRecord {
  /** The round's market. */
  cell: LabCell;
  /** Markets drawn before this one could hold the task (they lacked what the lab needs). */
  attempt: number;
  /** The chart the round was played on. */
  timeframe: TimeframeId;
  response: LabResponse;
  /** 0 to 100. */
  score: number;
  parts: { id: string; points: number; max: number }[];
  summary: string;
  elapsedMs: number;
  answeredAt: UtcMs;
  /** Absent in rounds saved before v0.13.0 and in the labs without one. */
  truth?: LabRoundTruth;
}

export interface LabRunRecord {
  id: Uuid;
  profileId: ProfileId;
  lab: LabId;
  settings: LabRunSettings;
  status: 'in-progress' | 'finished';
  rounds: LabRoundRecord[];
  /** The mean round score once the run is finished. */
  score: number | null;
  /** The versions the run was played with: a review regenerates the same markets only on the same generator. */
  versions: { generator: string; lab: string; content: string };
  startedAt: UtcMs;
  finishedAt: UtcMs | null;
  updatedAt: UtcMs;
}
