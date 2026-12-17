/**
 * Zustand `persist` storage backed by the Dexie `kv` table (Blueprint §6.3), so persisted UI slices
 * live with the rest of the user's data, travel in backups and never touch localStorage.
 */

import type { StateStorage } from 'zustand/middleware';
import { getRepositories, openDatabase } from '@/db/client';
import { logger } from '@/lib/diagnostics';

const log = logger('store');

export const kvStateStorage: StateStorage = {
  async getItem(name) {
    try {
      await openDatabase();
      const value = await getRepositories().settings.get<string>(name);
      return typeof value === 'string' ? value : null;
    } catch (error) {
      log.warn('could not read a persisted slice', { name, error: String(error) });
      return null;
    }
  },
  async setItem(name, value) {
    try {
      await openDatabase();
      await getRepositories().settings.set(name, value);
    } catch (error) {
      log.warn('could not save a persisted slice', { name, error: String(error) });
    }
  },
  async removeItem(name) {
    try {
      await openDatabase();
      await getRepositories().settings.delete(name);
    } catch (error) {
      log.warn('could not remove a persisted slice', { name, error: String(error) });
    }
  },
};
