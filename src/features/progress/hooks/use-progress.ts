'use client';

/**
 * The progress pages' data: every source of the active profile as a live query (a write in any tab updates the
 * page), and the model the views share, computed from it with the same engines the tracker uses.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { navConcept } from '@/content-runtime/nav-catalog';
import { DOMAIN_IDS } from '@/engines/core';
import type { ProgressConcept } from '@/engines/progress/types';
import { useNow } from '@/lib/hooks/use-now';
import { loadProgressSources, type LoadedProgress } from '@/lib/progress-sources';
import { progressModel } from '../lib/model';
import type { ProgressModel, ProgressPageData, ProgressProfile } from '../types';

export { useProgressProfile } from './use-progress-profile';

/** Every source of the profile; undefined while loading. */
export function useProgressSources(profileId: string | null): LoadedProgress | undefined {
  return useLiveQuery(() => (profileId ? loadProgressSources(profileId) : undefined), [profileId]);
}

/** The concepts with their titles from the navigation manifest. */
export function useProgressConcepts(data: ProgressPageData): ProgressConcept[] {
  return useMemo(
    () =>
      data.concepts.map((row) => ({
        id: row.id,
        title: navConcept(row.id)?.title ?? row.id,
        library: row.library,
        domainIds: row.domains.flatMap((index) => (DOMAIN_IDS[index] ? [DOMAIN_IDS[index]] : [])),
        prerequisites: row.prerequisites.flatMap((index) => (data.concepts[index] ? [data.concepts[index].id] : [])),
        classification: row.classification,
      })),
    [data],
  );
}

export function useProgressModel(data: ProgressPageData, profile: ProgressProfile): ProgressModel | undefined {
  const loaded = useProgressSources(profile.profileId);
  const concepts = useProgressConcepts(data);
  const now = useNow();
  const { zone, goalMinutes } = profile;
  return useMemo(
    () => (loaded ? progressModel(loaded, concepts, { now, zone, goalMinutes }) : undefined),
    [loaded, concepts, now, zone, goalMinutes],
  );
}
