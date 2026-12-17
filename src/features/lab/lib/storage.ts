/**
 * Saving lab runs to the active profile, and logging each round to the learning record (it counts towards the
 * day's streak and, later, mastery). Callers save only when a profile is active, so the database is open.
 */

import { getRepositories } from '@/db/client';
import { DbError } from '@/db/errors';
import type { LabRoundRecord, LabRoundTruth, LabRunRecord, ProgressEventRecord } from '@/db/records';
import type { LabConceptChunk } from '@/content-runtime/library-types';
import type { LabFeedback, LabRunSettings, LabTask } from '@/engines/lab/types';
import { appEvents } from '@/lib/event-bus';
import { newId } from '@/lib/ids';
import { scopeToParam } from './settings';

/** A round at or above this score counts as a success in the learning record. */
export const PASS_SCORE = 70;

/** The run was played on in another tab or window since this page read it. */
export class LabRunConflictError extends Error {
  constructor() {
    super('The run was saved from another tab or window.');
    this.name = 'LabRunConflictError';
  }
}

/**
 * Saves a run after an answer; `roundsBefore` is how many rounds it had when the round was shown. A run that has
 * moved on elsewhere is not overwritten (its rounds would be lost): this rejects with `LabRunConflictError`.
 */
export async function saveRun(run: LabRunRecord, roundsBefore: number): Promise<void> {
  try {
    await getRepositories().labRuns.saveRound(run, roundsBefore);
  } catch (error) {
    throw error instanceof DbError && error.code === 'constraint' ? new LabRunConflictError() : error;
  }
}

export function loadRun(id: string): Promise<LabRunRecord | undefined> {
  return getRepositories().labRuns.get(id);
}

/** Two runs with the same settings play the same markets. */
export function sameSettings(a: LabRunSettings, b: LabRunSettings): boolean {
  return (
    a.lab === b.lab &&
    scopeToParam(a.scope) === scopeToParam(b.scope) &&
    a.level === b.level &&
    a.condition === b.condition &&
    a.rounds === b.rounds &&
    a.seed === b.seed
  );
}

/** A run with these settings left part-way, to resume. */
export async function findUnfinished(profileId: string, settings: LabRunSettings): Promise<LabRunRecord | undefined> {
  const runs = await getRepositories().labRuns.unfinished(profileId);
  return runs.find((run) => sameSettings(run.settings, settings));
}

export function logRound(run: LabRunRecord, round: LabRoundRecord, concept: LabConceptChunk | undefined) {
  const { cell } = round;
  const event: ProgressEventRecord = {
    id: newId(),
    profileId: run.profileId,
    at: round.answeredAt,
    verb: 'scored',
    objectType: 'scenario',
    objectId: `lab:${run.lab}:${cell.conceptId}:${cell.archetype}:${cell.condition}:${cell.seed}`,
    conceptIds: [cell.conceptId],
    result: {
      score: round.score / 100,
      success: round.score >= PASS_SCORE,
      durationMs: round.elapsedMs,
      response: round.response,
    },
    context: {
      source: 'lab',
      archetype: cell.archetype,
      condition: cell.condition,
      timeframe: round.timeframe,
      classification: concept?.classification ?? null,
    },
  };
  return getRepositories()
    .progress.append(event)
    .then(() => appEvents.emit('progress.recorded', { source: 'lab', conceptIds: event.conceptIds }));
}

/** What the round's market held, for the confusion matrices: the class of a classify take, a grade round's grades. */
export function roundTruth(task: LabTask, feedback: LabFeedback): { truth?: LabRoundTruth } {
  if (task.lab === 'classify') return { truth: { lab: 'classify', cls: task.answer.cls } };
  if (task.lab === 'grade' && feedback.lab === 'grade')
    return { truth: { lab: 'grade', grade: feedback.graderGrade, learnerGrade: feedback.learnerGrade } };
  return {};
}

/** The mean of the round scores, rounded. */
export function runScore(rounds: readonly Pick<LabRoundRecord, 'score'>[]): number {
  return rounds.length === 0 ? 0 : Math.round(rounds.reduce((sum, round) => sum + round.score, 0) / rounds.length);
}
