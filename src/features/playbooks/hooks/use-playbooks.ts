'use client';

/**
 * The playbook pages' live data: the active profile, its playbooks and their versions, the journal entries linked to
 * them and the latest scans. Live queries, so a version saved in the builder shows on the playbook page at once.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { getRepositories } from '@/db/client';
import type { JournalEntryRecord, PlaybookRecord, PlaybookVersionRecord } from '@/db/records';
import type * as JournalStats from '@/engines/playbook/journal';
import type { ScanSummary, VersionStats } from '@/engines/playbook/types';
import { useProfileStore } from '@/stores/profile-store';
import { readScan, scanKey } from '../lib/scans';

export type PlaybookProfileStatus = 'loading' | 'ready' | 'no-profile' | 'error';

export interface PlaybookProfile {
  status: PlaybookProfileStatus;
  profileId: string | null;
  timeZone: string;
}

export function usePlaybookProfile(): PlaybookProfile {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const timeZone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  return {
    status:
      status === 'ready' ? 'ready' : status === 'no-profile' ? 'no-profile' : status === 'error' ? 'error' : 'loading',
    profileId,
    timeZone,
  };
}

/** The profile's playbooks (archived ones too), most recently changed first; undefined while loading. */
export function usePlaybookList(profileId: string | null): PlaybookRecord[] | undefined {
  return useLiveQuery(
    () => (profileId ? getRepositories().playbooks.list(profileId) : Promise.resolve([] as PlaybookRecord[])),
    [profileId],
    undefined,
  );
}

/** One playbook: null when it is missing, deleted or another profile's; undefined while loading. */
export function usePlaybookRecord(id: string | null, profileId: string | null): PlaybookRecord | null | undefined {
  return useLiveQuery(
    async () => {
      if (!id || !profileId) return null;
      const playbook = await getRepositories().playbooks.get(id);
      return playbook?.profileId === profileId ? playbook : null;
    },
    [id, profileId],
    undefined,
  );
}

/** A playbook's versions, oldest first. */
export function usePlaybookVersions(playbookId: string | null): PlaybookVersionRecord[] | undefined {
  return useLiveQuery(
    () =>
      playbookId ? getRepositories().playbooks.versions(playbookId) : Promise.resolve([] as PlaybookVersionRecord[]),
    [playbookId],
    undefined,
  );
}

/** The journal entries linked to any of these versions. */
export function useLinkedEntries(
  profileId: string | null,
  versionIds: readonly string[],
): JournalEntryRecord[] | undefined {
  const key = versionIds.join(',');
  return useLiveQuery(
    async () => {
      if (!profileId || versionIds.length === 0) return [] as JournalEntryRecord[];
      const wanted = new Set(versionIds);
      return (await getRepositories().journal.listAll(profileId)).filter(
        (entry) => entry.plan.playbookVersionId !== null && wanted.has(entry.plan.playbookVersionId),
      );
    },
    [profileId, key],
    undefined,
  );
}

/** The latest stored scan of each version. */
export function useScans(profileId: string | null, versionIds: readonly string[]): Record<string, ScanSummary> {
  const key = versionIds.join(',');
  return (
    useLiveQuery(
      async () => {
        if (!profileId) return {};
        const settings = getRepositories().settings;
        const entries = await Promise.all(
          versionIds.map(async (id) => [id, readScan(await settings.get(scanKey(profileId, id)))] as const),
        );
        return Object.fromEntries(
          entries.filter((entry): entry is readonly [string, ScanSummary] => entry[1] !== null),
        );
      },
      [profileId, key],
      {} as Record<string, ScanSummary>,
    ) ?? {}
  );
}

/** The profile's journal entries (newest first), for examples and the cards' figures. */
export function useJournalEntries(profileId: string | null): JournalEntryRecord[] | undefined {
  return useLiveQuery(
    () => (profileId ? getRepositories().journal.listAll(profileId) : Promise.resolve([] as JournalEntryRecord[])),
    [profileId],
    undefined,
  );
}

/**
 * Each version's figures from the journal, by source (R64), worked out once the statistics code has loaded: the
 * playbook page and the print view show their rules first, and the journal's samples, breakdowns and rate estimates
 * are not part of their first load.
 */
export function useVersionStats(
  versions: readonly PlaybookVersionRecord[] | undefined,
  entries: readonly JournalEntryRecord[] | undefined,
  timeZone: string,
): Record<string, VersionStats[]> | null {
  const [module, setModule] = useState<typeof JournalStats | null>(null);
  useEffect(() => {
    let cancelled = false;
    void import('@/engines/playbook/journal').then((loaded) => {
      if (!cancelled) setModule(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return useMemo(() => {
    if (!module || !versions || !entries) return null;
    return Object.fromEntries(
      versions.map((version) => [
        version.id,
        module.versionStatsFromJournal(version.id, entries, version.definition, timeZone),
      ]),
    );
  }, [module, versions, entries, timeZone]);
}
