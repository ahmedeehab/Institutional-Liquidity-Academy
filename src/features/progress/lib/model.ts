/**
 * The model the progress views share, computed from the loaded sources with the same engines the tracker uses:
 * mastery from the whole learning record, the streak, the day totals, the facts and every achievement's status.
 */

import { conceptLibrary } from '@/content-runtime/nav-catalog';
import { DOMAIN_IDS, type UtcMs } from '@/engines/core';
import { domainScores } from '@/engines/mastery/analysis';
import { computeMastery } from '@/engines/mastery/model';
import { achievementStatuses } from '@/engines/progress/achievements';
import { legacyDays, streakSummary } from '@/engines/progress/activity';
import { dayOf } from '@/engines/progress/dates';
import { progressFacts } from '@/engines/progress/facts';
import { dailyTotals } from '@/engines/progress/periods';
import type { ProgressConcept } from '@/engines/progress/types';
import type { LoadedProgress } from '@/lib/progress-sources';
import type { ProgressModel } from '../types';

export function progressModel(
  loaded: LoadedProgress,
  concepts: ProgressConcept[],
  options: { now: UtcMs; zone: string; goalMinutes: number },
): ProgressModel {
  const { now, zone, goalMinutes } = options;
  const { sources } = loaded;
  const today = dayOf(now, zone);
  const { concepts: mastery, reached } = computeMastery(sources.statements);
  const legacy = legacyDays(
    sources.statements.map((statement) => statement.at),
    sources.trackingSince,
    (time) => dayOf(time, zone),
  );
  const streak = streakSummary({ days: sources.activity, legacy, goalMinutes, today });
  const facts = progressFacts(sources, mastery.values(), streak, conceptLibrary);
  const unlocked = new Map(sources.achievements.map((record) => [record.achievementId, record.unlockedAt]));
  return {
    loaded,
    now,
    today,
    zone,
    goalMinutes,
    concepts,
    conceptById: new Map(concepts.map((concept) => [concept.id, concept])),
    mastery,
    reached,
    domains: domainScores(concepts, mastery, DOMAIN_IDS),
    streak,
    legacy,
    totals: dailyTotals(sources, { zone, now, goalMinutes }, reached),
    facts,
    achievements: achievementStatuses(facts, unlocked),
  };
}
