'use client';

import { useEffect, useMemo, useState } from 'react';
import { useProfileStore } from '@/stores/profile-store';
import { loadDebrief, type LoadedDebrief } from '../lib/debrief';
import { sessionStorageFor } from '../lib/storage';
import type { SimulatorPageData } from '../types';

export type DebriefState =
  | { status: 'loading'; message: string }
  | { status: 'ready'; loaded: LoadedDebrief }
  | { status: 'error'; message: string; retry: () => void };

/** Loads a session's debrief once the profile has loaded. */
export function useDebrief(sessionId: string, data: SimulatorPageData): DebriefState {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => state.profile?.id ?? null);
  const settled = status !== 'idle' && status !== 'booting';
  const activeProfile = status === 'ready' ? profileId : null;
  const storage = useMemo(() => (settled ? sessionStorageFor(activeProfile) : null), [settled, activeProfile]);
  const [attempt, setAttempt] = useState(0);
  const key = `${sessionId}|${activeProfile ?? ''}|${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    loaded: LoadedDebrief | null;
    error: string | null;
    message: string;
  }>({ key: '', loaded: null, error: null, message: 'Loading the session…' });

  useEffect(() => {
    if (!storage) return;
    let cancelled = false;
    loadDebrief(sessionId, storage, data, (message) => {
      if (!cancelled) setResult({ key: `${key}#loading`, loaded: null, error: null, message });
    }).then(
      (loaded) => {
        if (!cancelled) setResult({ key, loaded, error: null, message: '' });
      },
      (error: unknown) => {
        if (!cancelled)
          setResult({
            key,
            loaded: null,
            error: error instanceof Error ? error.message : 'The debrief could not be built.',
            message: '',
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [storage, sessionId, data, key]);

  if (result.key === key && result.loaded) return { status: 'ready', loaded: result.loaded };
  if (result.key === key && result.error)
    return { status: 'error', message: result.error, retry: () => setAttempt((value) => value + 1) };
  return {
    status: 'loading',
    message: result.key === `${key}#loading` ? result.message : 'Loading the session…',
  };
}
