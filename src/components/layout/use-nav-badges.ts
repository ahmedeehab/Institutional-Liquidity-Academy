'use client';

/**
 * Navigation badges (Blueprint §4): live counts from IndexedDB that update in every tab without
 * reloads. Counts recompute when data changes and once a minute (for due times).
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import type { BadgeSource } from '@/config/types';
import { getDatabase } from '@/db/client';
import { MAX_KEY, MIN_KEY } from '@/db/repositories/shared';
import type * as StreakEngine from '@/engines/progress/activity';
import { dayKey } from '@/lib/time';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';

export type NavBadges = Record<BadgeSource, number>;

const EMPTY: NavBadges = {
  'streak-days': 0,
  'cards-due': 0,
  'open-sim-session': 0,
  'entries-to-review': 0,
  'backup-due': 0,
};

/** The streak rules, loaded after the page: the badge is not needed for the first paint. */
function useStreakEngine(): typeof StreakEngine | null {
  const [engine, setEngine] = useState<typeof StreakEngine | null>(null);
  useEffect(() => {
    let live = true;
    void import('@/engines/progress/activity').then((loaded) => {
      if (live) setEngine(loaded);
    });
    return () => {
      live = false;
    };
  }, []);
  return engine;
}

function useMinuteTick(): number {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return tick;
}

/**
 * One live query per table: a write re-runs only the count that reads it. (A running simulator session saves every
 * couple of seconds; with one query over four tables, each save in any tab re-ran the 400-day streak scan.)
 */
export function useNavBadges(): NavBadges {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const timeZone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const goal = useProfileStore((state) => state.profile?.preferences.dailyGoalMinutes ?? 20);
  const backupDue = useSettingsStore((state) => state.storage.backupDue);
  const now = useMinuteTick();
  const engine = useStreakEngine();

  const streak = useLiveQuery(
    async () => {
      if (!profileId || !engine) return 0;
      const db = getDatabase();
      const activity = await db.activity
        .where('[profileId+day]')
        .between([profileId, MIN_KEY], [profileId, MAX_KEY])
        .toArray();
      let trackingSince: number | null = null;
      for (const day of activity)
        if (trackingSince === null || day.firstAt < trackingSince) trackingSince = day.firstAt;
      // Before time tracking began, a day with any learning statement counts (only those days are read).
      const eventKeys = await db.progressEvents
        .where('[profileId+at]')
        .between([profileId, MIN_KEY], [profileId, trackingSince ?? MAX_KEY])
        .keys();
      const legacy = new Set<string>();
      for (const key of eventKeys) {
        const at = Array.isArray(key) ? key[1] : null;
        if (typeof at === 'number') legacy.add(dayKey(at, timeZone));
      }
      return engine.streakSummary({ days: activity, legacy, goalMinutes: goal, today: dayKey(now, timeZone) }).current;
    },
    [profileId, timeZone, goal, now, engine],
    0,
  );
  const cardsDue = useLiveQuery(
    () =>
      profileId
        ? getDatabase()
            .cardStates.where('[profileId+due]')
            .between([profileId, MIN_KEY], [profileId, now], true, true)
            .filter((state) => !state.suspended && (state.buriedUntil === null || state.buriedUntil <= now))
            .count()
        : 0,
    [profileId, now],
    0,
  );
  const toReview = useLiveQuery(
    () =>
      profileId
        ? getDatabase()
            .journalEntries.where('[profileId+status]')
            .equals([profileId, 'closed'])
            .filter((entry) => entry.deletedAt === null && entry.review.status === 'unreviewed')
            .count()
        : 0,
    [profileId],
    0,
  );
  const openSessions = useLiveQuery(
    () =>
      profileId
        ? getDatabase()
            .simSessions.where('[profileId+status]')
            .equals([profileId, 'running'])
            .filter((session) => session.deletedAt === null)
            .count()
        : 0,
    [profileId],
    0,
  );

  return {
    ...EMPTY,
    'streak-days': streak,
    'cards-due': cardsDue,
    'open-sim-session': openSessions,
    'entries-to-review': toReview,
    'backup-due': backupDue ? 1 : 0,
  };
}
