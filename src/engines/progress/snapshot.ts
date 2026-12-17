/**
 * The progress snapshot the tracker keeps for home and the profile page (see ProgressSnapshot), and reading one back:
 * a stored value that does not read as a snapshot of this version is ignored.
 */

import type { IsoDate, UtcMs } from '../core';
import type { WeakSpot } from '../mastery/types';
import type { AchievementStatus, PeriodSummary, ProgressFacts, ProgressSnapshot, StreakSummary } from './types';

export const SNAPSHOT_KEY = 'progress.snapshot';
const SPOTS = 3;
const NEXT = 3;

export function progressSnapshot(input: {
  now: UtcMs;
  day: IsoDate;
  streak: StreakSummary;
  facts: ProgressFacts;
  week: PeriodSummary;
  weakSpots: readonly WeakSpot[];
  statuses: readonly AchievementStatus[];
  /** The locked achievements nearest to unlocking (./achievements `nextAchievements`). */
  next: readonly AchievementStatus[];
}): ProgressSnapshot {
  const { week } = input;
  return {
    version: 1,
    computedAt: input.now,
    day: input.day,
    streak: input.streak,
    facts: input.facts,
    week: {
      key: week.range.key,
      questions: week.questions,
      questionAccuracy: week.questionAccuracy,
      labRounds: week.labRounds,
      simTrades: week.simTrades,
      conceptsPractised: week.conceptsPractised,
    },
    weakSpots: input.weakSpots.slice(0, SPOTS),
    unlocked: input.statuses
      .filter((status) => status.unlocked)
      .sort((a, b) => (b.unlockedAt ?? 0) - (a.unlockedAt ?? 0)),
    next: input.next.slice(0, NEXT),
    achievementCount: input.statuses.length,
  };
}

export function readSnapshot(value: unknown): ProgressSnapshot | null {
  if (typeof value !== 'object' || value === null) return null;
  const snapshot = value as Partial<ProgressSnapshot>;
  return snapshot.version === 1 &&
    typeof snapshot.computedAt === 'number' &&
    typeof snapshot.streak === 'object' &&
    typeof snapshot.facts === 'object' &&
    typeof snapshot.week === 'object' &&
    Array.isArray(snapshot.weakSpots) &&
    Array.isArray(snapshot.unlocked) &&
    Array.isArray(snapshot.next)
    ? (snapshot as ProgressSnapshot)
    : null;
}
