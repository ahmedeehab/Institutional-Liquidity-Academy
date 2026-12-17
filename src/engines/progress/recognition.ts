/**
 * Pattern recognition: how the Learning Lab's rounds and the chart questions went, by lab, archetype, market condition
 * and liquidity class, with confusion matrices of the class read against the class it was and the grade given against
 * the rubric's.
 */

import { LIQUIDITY_CLASSES, type ConceptId, type LiquidityClass } from '../core';
import { SETUP_GRADES } from '../grading/types';
import { LAB_IDS } from '../lab/types';
import { wilson } from '../statistics/summary';
import type { AttemptInput, LabRoundInput, LabRunInput } from './inputs';
import { LAB_PASS_SCORE } from './periods';
import { firstResponses } from './practice';
import type { AccuracyCell, ConfusionMatrix, LabStats, RecognitionStats } from './types';

const RECENT_ROUNDS = 10;
const HARD_ARCHETYPES = new Set(['trap', 'failed']);

export function emptyMatrix<T extends string>(labels: readonly T[]): ConfusionMatrix<T> {
  const counts = {} as Record<T, Record<T, number>>;
  for (const expected of labels) {
    counts[expected] = {} as Record<T, number>;
    for (const answered of labels) counts[expected][answered] = 0;
  }
  return { labels, counts, total: 0, correct: 0 };
}

function count<T extends string>(matrix: ConfusionMatrix<T>, expected: string, answered: string) {
  if (!matrix.labels.includes(expected as T) || !matrix.labels.includes(answered as T)) return;
  matrix.counts[expected as T][answered as T]++;
  matrix.total++;
  if (expected === answered) matrix.correct++;
}

function bump<K extends string>(cells: Partial<Record<K, AccuracyCell>>, key: K, passed: boolean, score: number) {
  const cell = (cells[key] ??= { attempts: 0, passed: 0, scoreSum: 0 });
  cell.attempts++;
  cell.scoreSum += score;
  if (passed) cell.passed++;
}

function mean(values: readonly number[]): number | null {
  return values.length > 0 ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
}

/** Whether a classify round read the class right: from its truth, or (before v0.13.0) its class part's points. */
export function classRight(round: LabRoundInput): boolean | null {
  if (round.response.lab !== 'classify') return null;
  if (round.truth?.lab === 'classify') return round.response.cls === round.truth.cls;
  const part = round.parts.find((item) => item.id === 'class');
  return part ? part.points >= part.max : null;
}

function labStats(lab: (typeof LAB_IDS)[number], runs: readonly LabRunInput[]): LabStats {
  const own = runs.filter((run) => run.lab === lab);
  const rounds = own.flatMap((run) => run.rounds).sort((a, b) => a.answeredAt - b.answeredAt);
  const passed = rounds.filter((round) => round.score >= LAB_PASS_SCORE).length;
  const finished = own.filter((run) => run.status === 'finished');
  const scores = rounds.map((round) => round.score);
  const best = finished.reduce<number | null>(
    (max, run) => (run.score === null ? max : max === null ? run.score : Math.max(max, run.score)),
    null,
  );
  return {
    lab,
    runs: own.length,
    finishedRuns: finished.length,
    rounds: rounds.length,
    passed,
    average: mean(scores),
    passRate: rounds.length > 0 ? wilson(passed, rounds.length) : null,
    best,
    recent: mean(scores.slice(-RECENT_ROUNDS)),
    previous: mean(scores.slice(-2 * RECENT_ROUNDS, -RECENT_ROUNDS)),
    lastAt: rounds.length > 0 ? rounds[rounds.length - 1]!.answeredAt : null,
  };
}

export function recognitionStats(
  labRuns: readonly LabRunInput[],
  attempts: readonly AttemptInput[],
  classOf: (conceptId: ConceptId) => LiquidityClass | null = () => null,
): RecognitionStats {
  const stats: RecognitionStats = {
    labs: LAB_IDS.map((lab) => labStats(lab, labRuns)),
    rounds: 0,
    passed: 0,
    byArchetype: {},
    byCondition: {},
    byClass: {},
    classes: emptyMatrix(LIQUIDITY_CLASSES),
    grades: emptyMatrix<string>(SETUP_GRADES),
    trapsRight: 0,
  };

  for (const run of labRuns)
    for (const round of run.rounds) {
      const passed = round.score >= LAB_PASS_SCORE;
      stats.rounds++;
      if (passed) stats.passed++;
      bump(stats.byArchetype, round.cell.archetype, passed, round.score);
      bump(stats.byCondition, round.cell.condition, passed, round.score);
      const cls = round.truth?.lab === 'classify' ? round.truth.cls : classOf(round.cell.conceptId);
      if (cls) bump(stats.byClass, cls, passed, round.score);
      if (passed && HARD_ARCHETYPES.has(round.cell.archetype)) stats.trapsRight++;
      if (round.truth?.lab === 'classify' && round.response.cls)
        count(stats.classes, round.truth.cls, round.response.cls);
      if (round.truth?.lab === 'grade') count(stats.grades, round.truth.grade, round.truth.learnerGrade);
    }

  // Chart questions (and any question on an example) count beside the lab's rounds.
  for (const attempt of attempts) {
    const items = new Map(attempt.assembled.items.map((item) => [item.instanceId, item]));
    for (const response of firstResponses(attempt)) {
      const item = items.get(response.instanceId);
      if (!item) continue;
      const score = response.correct ? 100 : 0;
      const archetype = item.tags.archetype;
      if (archetype) {
        bump(stats.byArchetype, archetype, response.correct, score);
        if (response.correct && HARD_ARCHETYPES.has(archetype)) stats.trapsRight++;
      }
      if (item.tags.condition) bump(stats.byCondition, item.tags.condition, response.correct, score);
      if (item.answerKey.type === 'classify-event' && item.answerKey.class) {
        bump(stats.byClass, item.answerKey.class, response.correct, score);
        if (response.response?.class) count(stats.classes, item.answerKey.class, response.response.class);
      }
      if (item.answerKey.type === 'grade-setup' && item.answerKey.grade && response.response?.grade)
        count(stats.grades, item.answerKey.grade, response.response.grade);
    }
  }
  return stats;
}

/** The share right of a cell, 0–100. */
export function cellRate(cell: AccuracyCell | undefined): number | null {
  return cell && cell.attempts > 0 ? Math.round((cell.passed / cell.attempts) * 100) : null;
}

/** The class most often given in place of each class (the commonest mistake), with its count. */
export function commonestConfusions<T extends string>(
  matrix: ConfusionMatrix<T>,
  limit = 3,
): { expected: T; answered: T; count: number }[] {
  const pairs: { expected: T; answered: T; count: number }[] = [];
  for (const expected of matrix.labels)
    for (const answered of matrix.labels)
      if (expected !== answered && matrix.counts[expected][answered] > 0)
        pairs.push({ expected, answered, count: matrix.counts[expected][answered] });
  return pairs.sort((a, b) => b.count - a.count).slice(0, limit);
}
