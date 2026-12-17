'use client';

/**
 * The journal's live data: the active profile's entries, its own tags, its playbook versions and the display
 * settings. Live queries, so a save in any tab (or a capture from the simulator) shows everywhere at once.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { getRepositories } from '@/db/client';
import type { JournalEntryRecord, PlaybookVersionRecord } from '@/db/records';
import { buildTaxonomy, type CustomTag, type Taxonomy } from '@/engines/journal/taxonomy';
import { useProfileStore } from '@/stores/profile-store';
import { readCustomTags, tagsKey } from '../lib/tags';
import type { JournalPageData } from '../types';

export type JournalStatus = 'loading' | 'ready' | 'no-profile' | 'error';

export interface JournalProfile {
  status: JournalStatus;
  profileId: string | null;
  timeZone: string;
  currency: string;
}

/** The active profile and the settings the journal reads from it. */
export function useJournalProfile(): JournalProfile {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const timeZone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const currency = useProfileStore((state) => state.profile?.preferences.risk.accountCurrency ?? 'USD');
  const journalStatus: JournalStatus =
    status === 'ready' ? 'ready' : status === 'no-profile' ? 'no-profile' : status === 'error' ? 'error' : 'loading';
  return { status: journalStatus, profileId, timeZone, currency };
}

/** Every live entry of the active profile, newest first; undefined while loading. */
export function useJournalEntries(profileId: string | null): JournalEntryRecord[] | undefined {
  return useLiveQuery(
    () => (profileId ? getRepositories().journal.listAll(profileId) : Promise.resolve([] as JournalEntryRecord[])),
    [profileId],
    undefined,
  );
}

/** The trader's own tags. */
export function useCustomTags(profileId: string | null): CustomTag[] {
  return (
    useLiveQuery(
      async () => (profileId ? readCustomTags(await getRepositories().settings.get(tagsKey(profileId))) : []),
      [profileId],
      [] as CustomTag[],
    ) ?? []
  );
}

/** Every tag on offer: the library's models as setups, the shipped tags and the trader's own. */
export function useTaxonomy(data: Pick<JournalPageData, 'setups'>, profileId: string | null): Taxonomy {
  const custom = useCustomTags(profileId);
  return useMemo(() => buildTaxonomy(data.setups, custom), [data.setups, custom]);
}

export interface PlaybookVersionOption {
  id: string;
  playbookId: string;
  /** "Silver Bullet v3", with "(archived)" or "(deleted)" when the playbook is. */
  label: string;
  version: number;
  definition: PlaybookVersionRecord['definition'];
  /** Whether new entries may pick it: archived and deleted playbooks stay only to label the entries linked to them. */
  selectable: boolean;
}

/**
 * The profile's saved playbook versions, oldest first within each playbook, deleted and archived playbooks included so
 * the entries linked to them keep their labels.
 */
export function usePlaybookVersions(profileId: string | null): PlaybookVersionOption[] {
  return (
    useLiveQuery(
      async () => {
        if (!profileId) return [];
        const repositories = getRepositories();
        const playbooks = (await repositories.playbooks.listAll(profileId)).filter((item) => item.currentVersion > 0);
        const versions = await Promise.all(playbooks.map((item) => repositories.playbooks.versions(item.id)));
        return playbooks.flatMap((playbook, index) => {
          const gone = playbook.deletedAt !== null;
          const archived = playbook.status === 'archived';
          const note = gone ? ' (deleted)' : archived ? ' (archived)' : '';
          return (versions[index] ?? [])
            .sort((a, b) => a.version - b.version)
            .map((version) => ({
              id: version.id,
              playbookId: playbook.id,
              label: `${playbook.name} v${version.version}${note}`,
              version: version.version,
              definition: version.definition,
              selectable: !gone && !archived,
            }));
        });
      },
      [profileId],
      [] as PlaybookVersionOption[],
    ) ?? []
  );
}
