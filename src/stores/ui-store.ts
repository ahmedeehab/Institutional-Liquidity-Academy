/**
 * UI store (Blueprint §6.2): theme, sidebar, palette and sheets. Only `sidebarCollapsed` persists
 * (to the `kv` table); theme and motion belong to the active profile and are mirrored here: a subscription at the
 * end of this file applies them whenever the profile store's preferences change, whatever changed them.
 */

import { create } from 'zustand';
import { createJSONStorage, devtools, persist } from 'zustand/middleware';
import { KV_KEYS } from '@/lib/storage-keys';
import {
  DEFAULT_DISPLAY,
  applyMotion,
  applySidebar,
  applyTheme,
  readDisplayMirror,
  resolveTheme,
  systemPrefersDark,
  writeDisplayMirror,
} from '@/lib/theme/display';
import { kvStateStorage } from './kv-storage';
import { useProfileStore } from './profile-store';
import type { UiState, UiStore } from './types';

const UI_SLICE_VERSION = 1;

/**
 * Server and client start from the same defaults, so hydration always matches. The pre-paint
 * script has already applied the real values to <html>; `syncFromMirror` copies them in after mount.
 */
const INITIAL_STATE: UiState = {
  theme: DEFAULT_DISPLAY.theme,
  sidebarCollapsed: DEFAULT_DISPLAY.sidebar === 'collapsed',
  paletteOpen: false,
  shortcutsSheetOpen: false,
  mobileSheet: null,
  reducedMotionOverride: DEFAULT_DISPLAY.motion,
};

/** Saves a preference to the active profile when one is loaded. */
async function savePreference(patch: { theme?: UiState['theme']; reducedMotion?: UiState['reducedMotionOverride'] }) {
  const { status, updatePreferences } = useProfileStore.getState();
  if (status === 'ready') await updatePreferences(patch);
}

/** Copies the locally mirrored display preferences into the store (call once after mount). */
export function syncUiFromMirror(): void {
  const mirror = readDisplayMirror();
  useUiStore.setState({
    theme: mirror.theme,
    reducedMotionOverride: mirror.motion,
    sidebarCollapsed: mirror.sidebar === 'collapsed',
  });
}

export const useUiStore = create<UiStore>()(
  devtools(
    persist(
      (set, get) => ({
        ...INITIAL_STATE,

        setTheme(theme) {
          const previous = get().theme;
          set({ theme });
          applyTheme(resolveTheme(theme, systemPrefersDark()));
          writeDisplayMirror({ theme });
          savePreference({ theme }).catch(() => {
            set({ theme: previous });
            applyTheme(resolveTheme(previous, systemPrefersDark()));
            writeDisplayMirror({ theme: previous });
          });
        },

        setReducedMotion(value) {
          const previous = get().reducedMotionOverride;
          set({ reducedMotionOverride: value });
          applyMotion(value);
          writeDisplayMirror({ motion: value });
          savePreference({ reducedMotion: value }).catch(() => {
            set({ reducedMotionOverride: previous });
            applyMotion(previous);
            writeDisplayMirror({ motion: previous });
          });
        },

        toggleSidebar() {
          get().setSidebarCollapsed(!get().sidebarCollapsed);
        },

        setSidebarCollapsed(collapsed) {
          set({ sidebarCollapsed: collapsed });
          applySidebar(collapsed);
          writeDisplayMirror({ sidebar: collapsed ? 'collapsed' : 'expanded' });
        },

        setPaletteOpen: (open) => set({ paletteOpen: open }),
        setShortcutsSheetOpen: (open) => set({ shortcutsSheetOpen: open }),
        openMobileSheet: (id) => set({ mobileSheet: id }),

        syncFromPreferences({ theme, reducedMotion }) {
          set({ theme, reducedMotionOverride: reducedMotion });
          applyTheme(resolveTheme(theme, systemPrefersDark()));
          applyMotion(reducedMotion);
          writeDisplayMirror({ theme, motion: reducedMotion });
        },
      }),
      {
        name: KV_KEYS.uiSlice,
        version: UI_SLICE_VERSION,
        storage: createJSONStorage(() => kvStateStorage),
        partialize: (state) => ({ sidebarCollapsed: state.sidebarCollapsed }),
        // Rehydrated by AppBootstrap after the database opens, never during server rendering.
        skipHydration: true,
        migrate: (persisted) => persisted as Pick<UiState, 'sidebarCollapsed'>,
        onRehydrateStorage: () => (state) => {
          if (!state) return;
          applySidebar(state.sidebarCollapsed);
          writeDisplayMirror({ sidebar: state.sidebarCollapsed ? 'collapsed' : 'expanded' });
        },
      },
    ),
    { name: 'ui', enabled: process.env.NODE_ENV === 'development' },
  ),
);

// Theme and motion follow the active profile: on boot, on a switch, after an update (here or in another tab) and
// when a failed save rolls back. Applying the same values twice is harmless, so no comparison of fields is needed.
useProfileStore.subscribe((state, previous) => {
  const preferences = state.profile?.preferences;
  if (preferences && preferences !== previous.profile?.preferences)
    useUiStore.getState().syncFromPreferences(preferences);
});
