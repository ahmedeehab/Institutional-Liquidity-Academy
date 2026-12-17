'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { getRepositories } from '@/db/client';
import type { ArtifactExportRecord, ArtifactRecord } from '@/db/records';

/** The profile's live artifacts, last updated first; undefined while loading. */
export function useArtifacts(profileId: string | null): ArtifactRecord[] | undefined {
  return useLiveQuery(
    () => (profileId ? getRepositories().artifacts.list(profileId) : Promise.resolve([])),
    [profileId],
  );
}

/** The profile's newest exports. */
export function useExports(profileId: string | null, limit = 200): ArtifactExportRecord[] | undefined {
  return useLiveQuery(
    () => (profileId ? getRepositories().artifacts.exports(profileId, limit) : Promise.resolve([])),
    [profileId, limit],
  );
}

/** One artifact, kept live (renames, favourites and new revisions show at once). */
export function useArtifact(id: string | null): ArtifactRecord | null | undefined {
  return useLiveQuery(async () => (id ? ((await getRepositories().artifacts.get(id)) ?? null) : null), [id]);
}
