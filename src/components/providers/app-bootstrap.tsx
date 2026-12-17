'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { toast } from 'sonner';
import { APP_CONFIG, TOMBSTONE_RETENTION_DAYS } from '@/config/app-config';
import { href, matchRoute } from '@/config/route-utils';
import type { RouteId } from '@/config/routes';
import { getDatabase, onDatabaseEvent } from '@/db/client';
import { dbErrorMessage } from '@/db/errors';
import { runMaintenance } from '@/db/maintenance';
import { appBroadcast } from '@/lib/broadcast';
import { whenIdle } from '@/lib/idle';
import { logger } from '@/lib/diagnostics';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';
import { syncUiFromMirror, useUiStore } from '@/stores/ui-store';
import { ErrorPanel } from '../common/error-panel';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

const log = logger('boot');

/** Pages that work without a profile, so onboarding never traps the user. */
const NO_PROFILE_ROUTES = new Set<RouteId>(['onboarding', 'about', 'disclaimer', 'offline']);

/**
 * Boot sequence (Blueprint §1.6): the prerendered shell paints first; then the database opens,
 * the active profile loads into the stores, persisted UI state rehydrates, and housekeeping runs
 * in idle time. With no profile yet, the user is sent to onboarding.
 */
export function AppBootstrap({ children }: { children: ReactNode }) {
  const status = useProfileStore((state) => state.status);
  const error = useProfileStore((state) => state.error);
  const boot = useProfileStore((state) => state.boot);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    syncUiFromMirror();
    void boot();
  }, [boot]);

  useEffect(() => {
    if (status !== 'ready' && status !== 'no-profile') return;
    void useUiStore.persist.rehydrate();
    if (status !== 'ready') return;
    void useSettingsStore.getState().refreshStorage();
    return whenIdle(() => {
      runMaintenance(getDatabase(), {
        retentionDays: TOMBSTONE_RETENTION_DAYS,
        cacheMaxBytes: APP_CONFIG.cacheMaxBytes,
      })
        .then((report) => log.info('maintenance finished', { ...report }))
        .catch((cause: unknown) => log.warn('maintenance failed', { error: String(cause) }));
    }, 10_000);
  }, [status]);

  useEffect(() => {
    if (status !== 'no-profile') return;
    const route = matchRoute(pathname)?.id;
    if (route && NO_PROFILE_ROUTES.has(route)) return;
    // Keep where the visitor was going (a shared concept or example link) so onboarding can continue there.
    const next = route && route !== 'dashboard' ? `${window.location.pathname}${window.location.search}` : undefined;
    router.replace(href('onboarding', undefined, next ? { next } : undefined));
  }, [status, pathname, router]);

  useEffect(() => {
    const unsubscribe = appBroadcast().subscribe((message) => {
      const profiles = useProfileStore.getState();
      if (message.type === 'profile.switched' && message.profileId !== profiles.activeProfileId) {
        void profiles.switchProfile(message.profileId, { announce: false });
      } else if (message.type === 'profile.updated' && message.profileId === profiles.activeProfileId) {
        void profiles.reload();
      } else if (message.type === 'data.reset') {
        window.location.reload();
      }
    });
    const stopDbEvents = onDatabaseEvent((event) => {
      if (event.type === 'versionchange') {
        toast.warning('A newer version of the academy was opened in another tab.', {
          id: 'db-versionchange',
          duration: Infinity,
          action: { label: 'Reload', onClick: () => window.location.reload() },
        });
      }
    });
    return () => {
      unsubscribe();
      stopDbEvents();
    };
  }, []);

  return (
    <>
      {children}
      <Dialog open={status === 'error'}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md"
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <DialogTitle className="sr-only">Storage problem</DialogTitle>
          <DialogDescription className="sr-only">The academy could not open its local data.</DialogDescription>
          <ErrorPanel
            title="Your local data could not be opened"
            message={error ? dbErrorMessage(error.code) : 'Something went wrong while loading your data.'}
            onRetry={() => void boot()}
            showDiagnostics
            className="border-0 bg-transparent px-0 py-2"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
