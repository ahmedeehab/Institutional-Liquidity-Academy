/**
 * Settings store (Blueprint §6.2): device state that is not user data — storage durability, the install prompt and a
 * waiting app update. The profile's preferences are read from the profile store when needed, never copied here.
 */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { UtcMs } from '@/engines/core';
import { getDatabase, getRepositories } from '@/db/client';
import { readStorageStatus, requestPersistentStorage, writeLastBackupAt } from '@/db/storage';
import { logger } from '@/lib/diagnostics';
import { KV_KEYS } from '@/lib/storage-keys';
import type { StorageStatus } from '@/lib/types';
import { useProfileStore } from './profile-store';
import type { SettingsStore } from './types';

const log = logger('settings');

export const UNKNOWN_STORAGE: StorageStatus = {
  persisted: false,
  usageBytes: null,
  quotaBytes: null,
  installed: false,
  lastBackupAt: null,
  backupDue: false,
};

let updateHandler: (() => void) | null = null;
let installPrompt: (() => Promise<boolean>) | null = null;
const startedAt: UtcMs = Date.now();

export const useSettingsStore = create<SettingsStore>()(
  devtools(
    (set, get) => ({
      storage: UNKNOWN_STORAGE,
      installPromptAvailable: false,
      updateReady: false,

      async refreshStorage() {
        const profile = useProfileStore.getState().profile;
        try {
          const storage = await readStorageStatus(getDatabase(), {
            since: profile?.createdAt ?? startedAt,
            reminderDays: profile?.preferences.backupReminderDays ?? 7,
          });
          set({ storage });
        } catch (error) {
          log.warn('could not read storage status', { error: String(error) });
        }
      },

      async requestPersistence() {
        const granted = await requestPersistentStorage();
        await getRepositories()
          .settings.set(KV_KEYS.persistRequestedAt, Date.now())
          .catch(() => undefined);
        log.info('persistent storage requested', { granted });
        await get().refreshStorage();
        return granted;
      },

      async markBackupDone(at) {
        await writeLastBackupAt(getDatabase(), at);
        await get().refreshStorage();
      },

      applyUpdate() {
        if (!updateHandler) return;
        const handler = updateHandler;
        updateHandler = null;
        set({ updateReady: false });
        handler();
      },

      setUpdateHandler(handler) {
        updateHandler = handler;
        set({ updateReady: handler !== null });
      },

      setInstallPrompt(prompt) {
        installPrompt = prompt;
        set({ installPromptAvailable: prompt !== null });
      },

      async promptInstall() {
        if (!installPrompt) return false;
        const prompt = installPrompt;
        const accepted = await prompt();
        if (accepted) get().setInstallPrompt(null);
        return accepted;
      },
    }),
    { name: 'settings', enabled: process.env.NODE_ENV === 'development' },
  ),
);
