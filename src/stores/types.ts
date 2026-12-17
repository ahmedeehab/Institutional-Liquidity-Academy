/**
 * Global Zustand store contracts (Blueprint §6.2). Feature stores live with their features.
 * Each store is State & Actions; only small preference slices persist (to the Dexie `kv` table).
 */

import type { ProfileId, UtcMs } from '@/engines/core';
import type { NewProfileInput } from '@/db/defaults';
import type { DbErrorCode } from '@/db/errors';
import type { Preferences, ProfileRecord, ThemePreference } from '@/db/records';
import type { WorkerName, WorkerTask } from '@/workers/contracts';
import type { StorageStatus } from '@/lib/types';

/** Convenience: a store is its state plus its actions. */
export type Store<S, A> = S & A;

/** Every persisted slice declares a version and a migration. */
export interface PersistedSliceMeta {
  name: string;
  version: number;
}

export type MotionOverride = 'system' | 'reduce' | 'full';

// ---- ui ----------------------------------------------------------------------------------------------

export interface UiState {
  /** The theme preference currently applied (mirrors the active profile's preference). */
  theme: ThemePreference;
  sidebarCollapsed: boolean;
  paletteOpen: boolean;
  shortcutsSheetOpen: boolean;
  /** Id of the open mobile sheet (the avatar sheet is "account"), or null. */
  mobileSheet: string | null;
  reducedMotionOverride: MotionOverride;
}

export interface UiActions {
  /** Applies a theme at once and saves it to the active profile. */
  setTheme: (theme: ThemePreference) => void;
  setReducedMotion: (value: MotionOverride) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setPaletteOpen: (open: boolean) => void;
  setShortcutsSheetOpen: (open: boolean) => void;
  openMobileSheet: (id: string | null) => void;
  /** Applies display preferences loaded from a profile, without writing them back. */
  syncFromPreferences: (preferences: Pick<Preferences, 'theme' | 'reducedMotion'>) => void;
}

export type UiStore = Store<UiState, UiActions>;

// ---- profile -------------------------------------------------------------------------------------------

export type ProfileSummary = Pick<ProfileRecord, 'id' | 'name' | 'avatar' | 'lastActiveAt'>;

export interface ProfileState {
  status: 'idle' | 'booting' | 'ready' | 'no-profile' | 'error';
  activeProfileId: ProfileId | null;
  profile: ProfileRecord | null;
  profiles: ProfileSummary[];
  error: { code: DbErrorCode; message: string } | null;
}

export interface ProfileActions {
  /** Opens the database and loads the active profile (Blueprint §1.6). Safe to call more than once. */
  boot: () => Promise<void>;
  /** Activates a profile; other tabs follow unless `announce` is false (used when following another tab). */
  switchProfile: (id: ProfileId, options?: { announce?: boolean }) => Promise<void>;
  createProfile: (input: NewProfileInput) => Promise<ProfileId>;
  /** Optimistic: the store updates at once and rolls back if the write fails (the error is rethrown). */
  updatePreferences: (patch: Partial<Preferences>) => Promise<void>;
  /** Reloads the active profile from the database, e.g. after another tab changed it. */
  reload: () => Promise<void>;
}

export type ProfileStore = Store<ProfileState, ProfileActions>;

// ---- settings (device state; preferences stay in the profile store) ------------------------------------------

export interface SettingsState {
  storage: StorageStatus;
  installPromptAvailable: boolean;
  updateReady: boolean;
}

export interface SettingsActions {
  refreshStorage: () => Promise<void>;
  requestPersistence: () => Promise<boolean>;
  markBackupDone: (at: UtcMs) => Promise<void>;
  /** Activates a waiting service worker; the page reloads when it takes control. */
  applyUpdate: () => void;
  /** Called by the PWA layer when an update is waiting (or with null once applied). */
  setUpdateHandler: (handler: (() => void) | null) => void;
  setInstallPrompt: (prompt: (() => Promise<boolean>) | null) => void;
  /** Shows the browser's install dialog; resolves true when the user installs. */
  promptInstall: () => Promise<boolean>;
}

export type SettingsStore = Store<SettingsState, SettingsActions>;

// ---- workers --------------------------------------------------------------------------------------------

export interface WorkersState {
  ready: Record<WorkerName, boolean>;
  tasks: WorkerTask[];
  lastError: { worker: WorkerName; message: string; at: UtcMs } | null;
}

export interface WorkersActions {
  setReady: (worker: WorkerName, ready: boolean) => void;
  taskStarted: (task: WorkerTask) => void;
  taskProgress: (id: string, progress: number) => void;
  taskFinished: (id: string) => void;
  reportError: (worker: WorkerName, message: string) => void;
}

export type WorkersStore = Store<WorkersState, WorkersActions>;
