'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SimSessionRecord } from '@/db/records';
import type { SimPlaybookRef } from '@/engines/execution/events';
import { useProfileStore } from '@/stores/profile-store';
import { sessionStorageFor, type SessionStorage } from '../lib/storage';

export interface SessionsState {
  /** Null until the profile has loaded. */
  storage: SessionStorage | null;
  sessions: SimSessionRecord[] | null;
  error: string | null;
  reload: () => void;
  remove: (id: string) => Promise<void>;
}

/** The profile's saved sessions (this tab's, with no profile), newest first. */
export function useSessions(limit = 20): SessionsState {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => state.profile?.id ?? null);
  const settled = status !== 'idle' && status !== 'booting';
  const activeProfile = status === 'ready' ? profileId : null;
  const storage = useMemo(() => (settled ? sessionStorageFor(activeProfile) : null), [settled, activeProfile]);
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<{
    key: string;
    sessions: SimSessionRecord[] | null;
    error: string | null;
  }>({ key: '', sessions: null, error: null });
  const key = `${activeProfile ?? 'guest'}#${version}`;

  useEffect(() => {
    if (!storage) return;
    let cancelled = false;
    storage.list(limit).then(
      (sessions) => {
        if (!cancelled) setLoaded({ key, sessions, error: null });
      },
      () => {
        if (!cancelled) setLoaded({ key, sessions: null, error: 'Your sessions could not be read.' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [storage, key, limit]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const remove = useCallback(
    async (id: string) => {
      await storage?.remove(id);
      reload();
    },
    [storage, reload],
  );
  const current = loaded.key === key;
  return {
    storage,
    sessions: current ? loaded.sessions : null,
    error: current ? loaded.error : null,
    reload,
    remove,
  };
}

/** The playbook versions a new session can trade by (none without a profile). */
export function useSessionPlaybooks(): SimPlaybookRef[] | null {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const [loaded, setLoaded] = useState<{ profileId: string | null; options: SimPlaybookRef[] } | null>(null);
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    void import('../lib/playbook')
      .then(({ sessionPlaybookOptions }) => sessionPlaybookOptions(profileId))
      .then(
        (options) => {
          if (!cancelled) setLoaded({ profileId, options });
        },
        () => {
          if (!cancelled) setLoaded({ profileId, options: [] });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [profileId]);
  if (!profileId) return [];
  return loaded?.profileId === profileId ? loaded.options : null;
}
