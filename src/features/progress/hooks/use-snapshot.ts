'use client';

/**
 * The tracker's snapshot and this week's active time, for the pages that show a summary (home, the profile): a few
 * small live queries instead of loading and computing every source.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { getRepositories } from '@/db/client';
import type { ActivityDayRecord } from '@/db/records';
import { weekStartOf } from '@/engines/progress/calendar';
import { readSnapshot, SNAPSHOT_KEY } from '@/engines/progress/snapshot';
import type { ProgressSnapshot } from '@/engines/progress/types';
import { useNow } from '@/lib/hooks/use-now';
import { compositeId } from '@/lib/ids';
import { dayKey } from '@/lib/time';
import { useProgressProfile } from './use-progress-profile';

export interface ProgressSummary {
  status: ReturnType<typeof useProgressProfile>['status'];
  zone: string;
  goalMinutes: number;
  today: string;
  /** Undefined while loading; null before the tracker has run for the profile. */
  snapshot: ProgressSnapshot | null | undefined;
  /** This week's days so far (undefined while loading). */
  week: ActivityDayRecord[] | undefined;
}

export function useProgressSummary(): ProgressSummary {
  const profile = useProgressProfile();
  const now = useNow();
  const today = dayKey(now, profile.zone);
  const monday = weekStartOf(today);
  const { profileId } = profile;
  const snapshot = useLiveQuery(
    async () =>
      profileId ? readSnapshot(await getRepositories().settings.get(compositeId(profileId, SNAPSHOT_KEY))) : null,
    [profileId],
  );
  const week = useLiveQuery(
    () => (profileId ? getRepositories().activity.range(profileId, monday, today) : Promise.resolve([])),
    [profileId, monday, today],
  );
  return { status: profile.status, zone: profile.zone, goalMinutes: profile.goalMinutes, today, snapshot, week };
}
