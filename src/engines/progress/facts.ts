/**
 * The numbers achievements are judged on, computed once from every source: what has been opened, answered, played,
 * traded, logged and kept up.
 */

import type { ConceptId } from '../core';
import { countAtLeast } from '../mastery/analysis';
import type { ConceptMastery } from '../mastery/types';
import type { ProgressSources } from './inputs';
import { GOOD_PROCESS, LAB_PASS_SCORE } from './periods';
import { firstResponses } from './practice';
import { classRight } from './recognition';
import { disciplineRun, simTrades } from './simulator';
import type { ProgressFacts, StreakSummary } from './types';

/** A self-check counts as a clean sheet with at least this many questions, all right. */
export const CLEAN_SHEET_MIN = 5;
const HARD_ARCHETYPES = new Set(['trap', 'failed']);

export function progressFacts(
  sources: ProgressSources,
  mastery: Iterable<ConceptMastery>,
  streak: StreakSummary,
  libraryOf: (conceptId: ConceptId) => string | null,
): ProgressFacts {
  const viewed = new Set<ConceptId>();
  let questionsAnswered = 0;
  let questionsCorrect = 0;
  for (const statement of sources.statements) {
    if (statement.verb === 'viewed' && statement.objectType === 'concept')
      for (const id of statement.conceptIds) viewed.add(id);
    if (statement.verb === 'answered' && statement.objectType === 'question') {
      questionsAnswered++;
      if (statement.result.success) questionsCorrect++;
    }
  }
  const libraries = new Set<string>();
  for (const id of viewed) {
    const library = libraryOf(id);
    if (library) libraries.add(library);
  }

  let perfectPractice = 0;
  let practiceAttempts = 0;
  let trapsRight = 0;
  let classesRight = 0;
  for (const attempt of sources.attempts) {
    const first = firstResponses(attempt);
    if (attempt.status === 'finished') {
      practiceAttempts++;
      const items = attempt.assembled.items.length;
      if (items >= CLEAN_SHEET_MIN && first.length >= items && first.every((response) => response.correct))
        perfectPractice++;
    }
    const byId = new Map(attempt.assembled.items.map((item) => [item.instanceId, item]));
    for (const response of first) {
      const item = byId.get(response.instanceId);
      if (!item || !response.correct) continue;
      if (item.tags.archetype && HARD_ARCHETYPES.has(item.tags.archetype)) trapsRight++;
      if (item.answerKey.type === 'classify-event') classesRight++;
    }
  }

  let labRounds = 0;
  let labRunsFinished = 0;
  let perfectLabRuns = 0;
  const labsPlayed = new Set<string>();
  for (const run of sources.labRuns) {
    if (run.rounds.length > 0) labsPlayed.add(run.lab);
    if (run.status === 'finished') {
      labRunsFinished++;
      if (run.rounds.length > 0 && run.rounds.every((round) => round.score >= 100)) perfectLabRuns++;
    }
    for (const round of run.rounds) {
      labRounds++;
      if (round.score >= LAB_PASS_SCORE && HARD_ARCHETYPES.has(round.cell.archetype)) trapsRight++;
      if (classRight(round)) classesRight++;
    }
  }

  const trades = simTrades(sources.statements);
  const states = [...mastery];
  return {
    conceptsViewed: viewed.size,
    librariesViewed: libraries.size,
    questionsAnswered,
    questionsCorrect,
    perfectPractice,
    practiceAttempts,
    labRounds,
    labRunsFinished,
    perfectLabRuns,
    labsPlayed: labsPlayed.size,
    trapsRight,
    classesRight,
    simTrades: trades.length,
    simGoodProcess: trades.filter((trade) => trade.process !== null && trade.process >= GOOD_PROCESS).length,
    disciplineRun: disciplineRun(trades),
    challengesPassed: sources.simSessions.filter((session) => session.result?.challengeStatus === 'passed').length,
    gauntletsFinished: sources.simSessions.filter(
      (session) => session.mode === 'gauntlet' && session.status === 'ended',
    ).length,
    playbookSessions: sources.simSessions.filter((session) => Boolean(session.config.playbook)).length,
    journalEntries: sources.journal.length,
    journalReviewed: sources.journal.filter((entry) => entry.review.status !== 'unreviewed').length,
    reviewsWritten: sources.reviewNotes.length,
    playbookVersions: sources.playbookVersions,
    playbookScans: sources.playbookScans,
    streakDays: streak.current,
    longestStreak: streak.longest,
    goalDays: streak.goalDays,
    activeHours: Math.floor(streak.totalMinutes / 60),
    conceptsPractising: countAtLeast(states, 'practising'),
    conceptsProficient: countAtLeast(states, 'proficient'),
    conceptsMastered: countAtLeast(states, 'mastered'),
    conceptsInstitutional: countAtLeast(states, 'institutional'),
  };
}
