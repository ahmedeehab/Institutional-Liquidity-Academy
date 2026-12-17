/**
 * Profile store (Blueprint §6.2): the active local profile and the list of profiles on this device.
 * Boot opens the database and loads the active profile; every tab follows profile switches.
 *
 * The profile's preferences live here and nowhere else. Stores that show a preference (the UI store's theme
 * and motion) subscribe to this store; this store imports no other store, so the dependency runs one way.
 */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { ProfileId } from '@/engines/core';
import { getRepositories, openDatabase } from '@/db/client';
import { createProfileRecord } from '@/db/defaults';
import { toDbError } from '@/db/errors';
import type { Preferences, ProfileRecord } from '@/db/records';
import { appBroadcast } from '@/lib/broadcast';
import { logger } from '@/lib/diagnostics';
import { appEvents } from '@/lib/event-bus';
import { KV_KEYS } from '@/lib/storage-keys';
import { systemTimeZone } from '@/lib/time';
import type { ProfileState, ProfileStore, ProfileSummary } from './types';

const log = logger('profile');

const summarize = (profile: ProfileRecord): ProfileSummary => ({
  id: profile.id,
  name: profile.name,
  avatar: profile.avatar,
  lastActiveAt: profile.lastActiveAt,
});

const INITIAL_STATE: ProfileState = {
  status: 'idle',
  activeProfileId: null,
  profile: null,
  profiles: [],
  error: null,
};

let bootPromise: Promise<void> | null = null;

export const useProfileStore = create<ProfileStore>()(
  devtools(
    (set, get) => {
      /** Makes a profile active in this tab: state, preferences, last-active time and the device default. */
      async function activate(profile: ProfileRecord, profiles: ProfileRecord[], announce: boolean) {
        const repos = getRepositories();
        const now = Date.now();
        set({
          status: 'ready',
          activeProfileId: profile.id,
          profile: { ...profile, lastActiveAt: now },
          profiles: profiles.map(summarize),
          error: null,
        });
        await Promise.all([
          repos.profiles.touch(profile.id, now),
          repos.settings.set(KV_KEYS.activeProfileId, profile.id),
        ]);
        appEvents.emit('profile.switched', { profileId: profile.id });
        if (announce) appBroadcast().post({ type: 'profile.switched', profileId: profile.id });
      }

      async function runBoot() {
        set({ status: 'booting', error: null });
        try {
          await openDatabase();
          const repos = getRepositories();
          const profiles = await repos.profiles.list();
          if (profiles.length === 0) {
            set({ ...INITIAL_STATE, status: 'no-profile' });
            return;
          }
          const storedId = await repos.settings.get<ProfileId>(KV_KEYS.activeProfileId);
          const active = profiles.find((profile) => profile.id === storedId) ?? profiles[0];
          if (active) await activate(active, profiles, false);
        } catch (error) {
          const mapped = toDbError(error);
          log.error('boot failed', { code: mapped.code, message: mapped.message });
          set({ ...INITIAL_STATE, status: 'error', error: { code: mapped.code, message: mapped.message } });
        }
      }

      return {
        ...INITIAL_STATE,

        boot() {
          if (get().status === 'ready') return Promise.resolve();
          bootPromise ??= runBoot().finally(() => {
            bootPromise = null;
          });
          return bootPromise;
        },

        async switchProfile(id, options) {
          if (id === get().activeProfileId) return;
          const repos = getRepositories();
          const [profile, profiles] = await Promise.all([repos.profiles.get(id), repos.profiles.list()]);
          if (!profile) throw toDbError(new Error(`Profile ${id} not found`));
          await activate(profile, profiles, options?.announce ?? true);
        },

        async createProfile(input) {
          await openDatabase();
          const repos = getRepositories();
          const profile = createProfileRecord(input, systemTimeZone());
          await repos.profiles.put(profile);
          const profiles = await repos.profiles.list();
          await activate(profile, profiles, true);
          return profile.id;
        },

        async updatePreferences(patch: Partial<Preferences>) {
          const current = get().profile;
          if (!current) throw new Error('No active profile');
          const next: ProfileRecord = {
            ...current,
            preferences: {
              ...current.preferences,
              ...patch,
              chart: { ...current.preferences.chart, ...patch.chart },
              risk: { ...current.preferences.risk, ...patch.risk },
            },
          };
          set({ profile: next });
          try {
            await getRepositories().profiles.put(next);
            appBroadcast().post({ type: 'profile.updated', profileId: next.id });
          } catch (error) {
            set({ profile: current });
            throw toDbError(error);
          }
        },

        async reload() {
          const id = get().activeProfileId;
          if (!id) return;
          const repos = getRepositories();
          const [profile, profiles] = await Promise.all([repos.profiles.get(id), repos.profiles.list()]);
          if (!profile) {
            set({ ...INITIAL_STATE });
            await get().boot();
            return;
          }
          set({ profile, profiles: profiles.map(summarize) });
        },
      };
    },
    { name: 'profile', enabled: process.env.NODE_ENV === 'development' },
  ),
);

/** Test hook: forget the boot state between tests. */
export function resetProfileStoreForTests(): void {
  bootPromise = null;
  useProfileStore.setState({ ...INITIAL_STATE });
}
