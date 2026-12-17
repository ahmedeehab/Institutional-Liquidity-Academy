'use client';

import { useProfileStore } from '@/stores/profile-store';
import type { ProgressProfile } from '../types';

const GOAL_RANGE = { min: 5, max: 240 } as const;

/** The active profile's id, zone and daily goal (clamped as the streak rules clamp it). */
export function useProgressProfile(): ProgressProfile {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const zone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const goal = useProfileStore((state) => state.profile?.preferences.dailyGoalMinutes ?? 20);
  return {
    status:
      status === 'ready' ? 'ready' : status === 'no-profile' ? 'no-profile' : status === 'error' ? 'error' : 'loading',
    profileId,
    zone,
    goalMinutes: Math.min(GOAL_RANGE.max, Math.max(GOAL_RANGE.min, Math.round(goal))),
  };
}
