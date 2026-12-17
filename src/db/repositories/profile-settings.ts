/** Profiles and key-value settings. */

import type { ProfileId, UtcMs } from '@/engines/core';
import type { IlaDatabase } from '../schema';
import { guard, liveOnly, createStampedCrud, type Clock } from './shared';
import type { ProfileRepository, SettingsRepository } from './types';

export function createProfileRepository(db: IlaDatabase, clock: Clock): ProfileRepository {
  return {
    ...createStampedCrud(db.profiles, clock),
    list: () => guard(async () => liveOnly(await db.profiles.orderBy('lastActiveAt').reverse().toArray())),
    touch: (id: ProfileId, at: UtcMs) =>
      guard(async () => {
        await db.profiles.update(id, { lastActiveAt: at });
      }),
  };
}

export function createSettingsRepository(db: IlaDatabase, clock: Clock): SettingsRepository {
  return {
    get: <T>(key: string) => guard(async () => (await db.kv.get(key))?.value as T | undefined),
    set: <T>(key: string, value: T) =>
      guard(async () => {
        await db.kv.put({ key, value, updatedAt: clock() });
      }),
    delete: (key: string) => guard(() => db.kv.delete(key)),
    countPrefix: (prefix: string) => guard(() => db.kv.where('key').startsWith(prefix).count()),
  };
}
