import { beforeEach, describe, expect, it } from 'vitest';
import { getRepositories, IlaDatabase, isBackupDue, setDatabaseForTests } from '@/db';
import { newId } from '@/lib/ids';
import { DAY_MS } from '@/lib/time';
import { useProfileStore, useSettingsStore, useUiStore } from '@/stores';
import { resetProfileStoreForTests } from '@/stores/profile-store';

beforeEach(() => {
  setDatabaseForTests(new IlaDatabase(`stores-${newId()}`));
  resetProfileStoreForTests();
});

const input = (name: string) => ({
  name,
  experienceLevel: 'new' as const,
  goals: [],
  instruments: [],
  preferences: {},
});

describe('profile store', () => {
  it('boots to no-profile, then creates, activates and remembers a profile', async () => {
    await useProfileStore.getState().boot();
    expect(useProfileStore.getState().status).toBe('no-profile');

    const id = await useProfileStore.getState().createProfile(input('  Ada   Lovelace '));
    const state = useProfileStore.getState();
    expect(state.status).toBe('ready');
    expect(state.activeProfileId).toBe(id);
    expect(state.profile?.name).toBe('Ada Lovelace');
    expect(state.profile?.preferences.theme).toBe('dark');
    expect(await getRepositories().settings.get('activeProfileId')).toBe(id);

    resetProfileStoreForTests();
    await useProfileStore.getState().boot();
    expect(useProfileStore.getState().activeProfileId).toBe(id);
  });

  it('updates preferences optimistically, and the UI store follows without being told', async () => {
    await useProfileStore.getState().createProfile(input('Ben'));
    expect(useUiStore.getState().theme).toBe('dark');
    await useProfileStore.getState().updatePreferences({ theme: 'light', risk: { riskPercent: 0.5 } as never });

    const profile = useProfileStore.getState().profile!;
    expect(profile.preferences.theme).toBe('light');
    expect(profile.preferences.risk.riskPercent).toBe(0.5);
    expect(profile.preferences.risk.accountCurrency).toBe('USD');
    expect((await getRepositories().profiles.get(profile.id))?.preferences.theme).toBe('light');
    expect(useUiStore.getState().theme).toBe('light');
    // Preferences have one home: the settings store keeps device state only.
    expect(useSettingsStore.getState()).not.toHaveProperty('preferences');
  });

  it('applies the next profile’s display preferences on a switch', async () => {
    const first = await useProfileStore.getState().createProfile(input('Dark'));
    await useProfileStore.getState().createProfile(input('Light'));
    await useProfileStore.getState().updatePreferences({ theme: 'light' });
    expect(useUiStore.getState().theme).toBe('light');
    await useProfileStore.getState().switchProfile(first);
    expect(useUiStore.getState().theme).toBe('dark');
  });

  it('switches between profiles', async () => {
    const first = await useProfileStore.getState().createProfile(input('One'));
    const second = await useProfileStore.getState().createProfile(input('Two'));
    expect(useProfileStore.getState().activeProfileId).toBe(second);
    await useProfileStore.getState().switchProfile(first);
    expect(useProfileStore.getState().profile?.name).toBe('One');
    expect(useProfileStore.getState().profiles).toHaveLength(2);
  });
});

describe('backup reminders', () => {
  const base = { installed: false, persisted: false, lastBackupAt: null, since: 0, reminderDays: 7, now: 8 * DAY_MS };

  it('is due weekly while data could be evicted', () => {
    expect(isBackupDue(base)).toBe(true);
    expect(isBackupDue({ ...base, now: 6 * DAY_MS })).toBe(false);
    expect(isBackupDue({ ...base, lastBackupAt: 5 * DAY_MS })).toBe(false);
    expect(isBackupDue({ ...base, installed: true, persisted: true })).toBe(false);
    expect(isBackupDue({ ...base, reminderDays: 0 })).toBe(false);
  });
});
