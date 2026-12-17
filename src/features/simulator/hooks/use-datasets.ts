'use client';

import { useCallback, useEffect, useState } from 'react';
import type { DatasetRecord } from '@/db/records';
import { useProfileStore } from '@/stores/profile-store';
import { deleteDataset, listDatasets } from '../lib/datasets';

export interface DatasetsState {
  /** False while the profile is loading. */
  settled: boolean;
  /** Imported data needs a profile: it is stored with it. */
  profileId: string | null;
  datasets: DatasetRecord[] | null;
  error: string | null;
  reload: () => void;
  remove: (id: string) => Promise<void>;
}

/** The profile's imported market data. */
export function useDatasets(): DatasetsState {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => (state.status === 'ready' ? (state.profile?.id ?? null) : null));
  const [version, setVersion] = useState(0);
  const key = `${profileId ?? ''}#${version}`;
  const [loaded, setLoaded] = useState<{ key: string; datasets: DatasetRecord[] | null; error: string | null }>({
    key: '',
    datasets: null,
    error: null,
  });

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    listDatasets(profileId).then(
      (datasets) => {
        if (!cancelled)
          setLoaded({ key, datasets: [...datasets].sort((a, b) => b.importedAt - a.importedAt), error: null });
      },
      () => {
        if (!cancelled) setLoaded({ key, datasets: null, error: 'Your imported data could not be read.' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [profileId, key]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const remove = useCallback(
    async (id: string) => {
      await deleteDataset(id);
      reload();
    },
    [reload],
  );
  const settled = status !== 'idle' && status !== 'booting';
  const current = loaded.key === key;
  return {
    settled,
    profileId,
    datasets: profileId ? (current ? loaded.datasets : null) : settled ? [] : null,
    error: current ? loaded.error : null,
    reload,
    remove,
  };
}
