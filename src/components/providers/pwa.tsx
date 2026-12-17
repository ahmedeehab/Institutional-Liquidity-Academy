'use client';

/**
 * PWA runtime (Blueprint §20): service-worker registration with a user-accepted update flow, the
 * install prompt, and the storage guard (persistent storage request and backup reminders).
 */

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import { appBroadcast } from '@/lib/broadcast';
import { logger } from '@/lib/diagnostics';
import { appEvents } from '@/lib/event-bus';
import { KV_KEYS } from '@/lib/storage-keys';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';

const log = logger('pwa');
const UPDATE_CHECK_MS = 60 * 60 * 1000;

/** Registers /sw.js in production builds. Updates wait for the user; nothing reloads on its own. */
export function ServiceWorkerManager() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let reloadWhenControlled = false;
    // On the very first visit the new worker claims this page (clientsClaim). That is not an
    // update, so it must not ask the user to reload.
    let hadController = navigator.serviceWorker.controller !== null;
    const settings = useSettingsStore.getState();

    const onControllerChange = () => {
      if (reloadWhenControlled) {
        window.location.reload();
        return;
      }
      if (!hadController) {
        hadController = true;
        log.info('service worker now controls this page');
        return;
      }
      // Another tab accepted the update; never interrupt this tab (it may be mid-quiz).
      toast('The academy was updated in another tab.', {
        id: 'sw-controller',
        duration: Infinity,
        action: { label: 'Reload', onClick: () => window.location.reload() },
      });
    };

    const offerUpdate = (worker: ServiceWorker) => {
      settings.setUpdateHandler(() => {
        reloadWhenControlled = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
      });
      appEvents.emit('sw.update-ready', { version: process.env.NEXT_PUBLIC_APP_VERSION ?? 'next' });
      toast('A new version of the academy is ready.', {
        id: 'sw-update',
        duration: Infinity,
        action: { label: 'Update', onClick: () => useSettingsStore.getState().applyUpdate() },
      });
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    let interval: number | undefined;
    let registered: ServiceWorkerRegistration | null = null;

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        registered = registration;
        if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
        registration.onupdatefound = () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.onstatechange = () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(installing);
          };
        };
        interval = window.setInterval(() => void registration.update().catch(() => undefined), UPDATE_CHECK_MS);
        log.info('service worker registered', { scope: registration.scope });
      })
      .catch((error: unknown) => log.warn('service worker registration failed', { error: String(error) }));

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      if (registered) registered.onupdatefound = null;
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, []);

  return null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Keeps Chromium's install prompt so the app can offer its own "Install app" button. */
export function InstallPromptListener() {
  useEffect(() => {
    const settings = useSettingsStore.getState();
    const onPrompt = (event: Event) => {
      event.preventDefault();
      const deferred = event as BeforeInstallPromptEvent;
      settings.setInstallPrompt(async () => {
        await deferred.prompt();
        const choice = await deferred.userChoice;
        return choice.outcome === 'accepted';
      });
    };
    const onInstalled = () => {
      settings.setInstallPrompt(null);
      void settings.refreshStorage();
      toast.success('Installed. The academy now opens like an app.');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  return null;
}

/** After a few minutes of real use, ask the browser to keep data; remind about backups when due. */
const PERSIST_AFTER_MS = 3 * 60 * 1000;

export function StorageGuard() {
  const ready = useProfileStore((state) => state.status === 'ready');
  const backupDue = useSettingsStore((state) => state.storage.backupDue);
  const persisted = useSettingsStore((state) => state.storage.persisted);
  const router = useRouter();

  useEffect(() => {
    if (!ready || persisted) return;
    const timer = window.setTimeout(() => {
      void getRepositories()
        .settings.get<number>(KV_KEYS.persistRequestedAt)
        .then((requestedAt) => {
          if (requestedAt === undefined) void useSettingsStore.getState().requestPersistence();
        });
    }, PERSIST_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [ready, persisted]);

  useEffect(() => {
    if (!ready || !backupDue) return;
    toast('It’s been a while since your last backup.', {
      id: 'backup-due',
      description: 'Your data lives only on this device. Export a backup to keep it safe.',
      duration: 15_000,
      action: { label: 'Back up', onClick: () => router.push(href('settingsData')) },
    });
  }, [ready, backupDue, router]);

  useEffect(
    () =>
      appBroadcast().subscribe((message) => {
        if (message.type === 'sw.update-ready') log.info('update ready in another tab');
      }),
    [],
  );

  return null;
}
