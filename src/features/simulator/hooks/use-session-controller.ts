'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useProfileStore } from '@/stores/profile-store';
import { SessionController, type ControllerView } from '../lib/controller';
import { sessionStorageFor } from '../lib/storage';
import type { SimulatorPageData } from '../types';

const noSubscription = () => () => undefined;
const noView = () => null;

/**
 * The controller of one session, started once the profile has loaded (its database holds the session; with no
 * profile the session lives in this tab). Saves when the page is hidden, and pauses the clock then.
 */
export function useSessionController(
  sessionId: string | null,
  data: SimulatorPageData,
): { controller: SessionController | null; view: ControllerView | null } {
  const status = useProfileStore((state) => state.status);
  const profileId = useProfileStore((state) => state.profile?.id ?? null);
  const settled = status !== 'idle' && status !== 'booting';
  const activeProfile = status === 'ready' ? profileId : null;

  const controller = useMemo(() => {
    if (!sessionId || !settled) return null;
    const libraries = new Map(data.concepts.map((concept) => [concept.id, concept.library] as const));
    return new SessionController({
      sessionId,
      storage: sessionStorageFor(activeProfile),
      profileId: activeProfile,
      chunks: data.chunks,
      generatorVersion: data.generatorVersion,
      conceptLibrary: (id) => libraries.get(id) ?? null,
    });
  }, [sessionId, settled, activeProfile, data]);

  useEffect(() => {
    if (!controller) return;
    void controller.start();
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      controller.pause();
      void controller.flush();
    };
    const onPageHide = () => void controller.flush();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      controller.dispose();
    };
  }, [controller]);

  const view = useSyncExternalStore(controller?.subscribe ?? noSubscription, controller?.getView ?? noView, noView);
  return { controller, view };
}
