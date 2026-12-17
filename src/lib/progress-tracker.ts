/**
 * The progress tracker (Blueprint §16.4), loaded on demand: after learning is recorded it recomputes mastery from the
 * whole learning record, writes the concepts that changed, unlocks the achievements the facts now reach, and keeps a
 * snapshot for home and the profile page. It recomputes from scratch each time (cheap at this scale), so the first
 * run of a day is also the consistency pass: nothing is updated incrementally that could drift.
 */

import { getRepositories } from '@/db/client';
import type { AchievementRecord, MasteryRecord } from '@/db/records';
import { conceptLibrary } from '@/content-runtime/nav-catalog';
import { weakSpots } from '@/engines/mastery/analysis';
import { computeMastery, masteryChanged } from '@/engines/mastery/model';
import { legacyDays, streakSummary } from '@/engines/progress/activity';
import { achievementStatuses, newlyUnlocked, nextAchievements } from '@/engines/progress/achievements';
import { dayOf } from '@/engines/progress/dates';
import { progressFacts } from '@/engines/progress/facts';
import { dailyTotals, periodRange, periodSummary } from '@/engines/progress/periods';
import { progressSnapshot, SNAPSHOT_KEY } from '@/engines/progress/snapshot';
import type { AchievementDefinition, ProgressFacts, StreakSummary } from '@/engines/progress/types';
import { compositeId } from '@/lib/ids';
import type { ProgressContext } from './progress-record';
import { loadProgressSources } from './progress-sources';

export interface TrackerResult {
  /** Mastery records written. */
  written: number;
  /** Achievements unlocked by this run. */
  unlocked: AchievementDefinition[];
  /** Whether the profile had no achievement before this run (a first run over an existing history). */
  firstRun: boolean;
  streak: StreakSummary;
  facts: ProgressFacts;
}

export async function runProgressTracker(context: ProgressContext, now: number = Date.now()): Promise<TrackerResult> {
  const repos = getRepositories();
  const { profileId, zone } = context;
  const { sources, stored } = await loadProgressSources(profileId);

  const { concepts, reached: levels } = computeMastery(sources.statements);
  const storedById = new Map(stored.map((record) => [record.conceptId, record]));
  const writes: MasteryRecord[] = [];
  for (const [conceptId, mastery] of concepts)
    if (masteryChanged(storedById.get(conceptId), mastery))
      writes.push({ ...mastery, id: compositeId(profileId, conceptId), profileId });
  await repos.mastery.putMany(writes);

  const streak = streakSummary({
    days: sources.activity,
    legacy: legacyDays(
      sources.statements.map((statement) => statement.at),
      sources.trackingSince,
      (time) => dayOf(time, zone),
    ),
    goalMinutes: context.goalMinutes,
    today: dayOf(now, zone),
  });
  const facts = progressFacts(sources, concepts.values(), streak, conceptLibrary);
  const held = new Set(sources.achievements.map((record) => record.achievementId));
  const reached = newlyUnlocked(facts, held);
  const records: AchievementRecord[] = reached.map((definition) => ({
    id: compositeId(profileId, definition.id),
    profileId,
    achievementId: definition.id,
    unlockedAt: now,
  }));
  const fresh = new Set((await repos.achievements.unlockMany(records)).map((record) => record.achievementId));

  const unlockedAt = new Map(sources.achievements.map((record) => [record.achievementId, record.unlockedAt]));
  for (const definition of reached) if (!unlockedAt.has(definition.id)) unlockedAt.set(definition.id, now);
  const statuses = achievementStatuses(facts, unlockedAt);
  const today = dayOf(now, zone);
  const totals = dailyTotals(sources, { zone, now, goalMinutes: context.goalMinutes }, levels);
  await repos.settings.set(
    compositeId(profileId, SNAPSHOT_KEY),
    progressSnapshot({
      now,
      day: today,
      streak,
      facts,
      week: periodSummary(periodRange('week', today), totals),
      weakSpots: weakSpots(concepts.values(), now, 3),
      statuses,
      next: nextAchievements(statuses, 3),
    }),
  );
  return {
    written: writes.length,
    unlocked: reached.filter((definition) => fresh.has(definition.id)),
    firstRun: held.size === 0,
    streak,
    facts,
  };
}
