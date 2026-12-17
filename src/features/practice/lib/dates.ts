/** Calendar keys for practice: today in the learner's time zone (daily quizzes, cards introduced today). */

import type { IanaTimeZone } from '@/engines/core';
import { dayKey, startOfDayInZone } from '@/lib/time';
import { useProfileStore } from '@/stores/profile-store';

function zone(): IanaTimeZone {
  return (
    useProfileStore.getState().profile?.preferences.displayTimeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  );
}

/** YYYY-MM-DD in the profile's display time zone (the browser's when no profile is loaded). */
export function todayKey(now: number = Date.now()): string {
  return dayKey(now, zone());
}

/** The instant today began in the profile's time zone. */
export function startOfToday(now: number = Date.now()): number {
  return startOfDayInZone(now, zone());
}
