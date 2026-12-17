'use client';

import { useProfileStore } from '@/stores/profile-store';

export interface ArtifactProfile {
  status: 'loading' | 'ready' | 'no-profile' | 'error';
  profileId: string | null;
  /** The profile's name, printed as "Prepared for". */
  author: string;
  zone: string;
  goalMinutes: number;
}

/** The active profile as the artifact pages need it. */
export function useArtifactProfile(): ArtifactProfile {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const author = useProfileStore((state) => state.profile?.name ?? '');
  const zone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const goal = useProfileStore((state) => state.profile?.preferences.dailyGoalMinutes ?? 20);
  return {
    status:
      status === 'ready' ? 'ready' : status === 'no-profile' ? 'no-profile' : status === 'error' ? 'error' : 'loading',
    profileId,
    author,
    zone,
    goalMinutes: Math.min(240, Math.max(5, Math.round(goal))),
  };
}
