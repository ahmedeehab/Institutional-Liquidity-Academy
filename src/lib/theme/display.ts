/**
 * Display preferences applied to <html>: theme, motion and sidebar state.
 *
 * The active profile's preferences are the source of truth. A small mirror in localStorage lets the
 * pre-paint script (theme-script.ts) apply them before the first frame, so there is no theme flash.
 */

import type { ThemePreference } from '@/db/records';
import { LOCAL_KEYS } from '../storage-keys';

export type ResolvedTheme = 'dark' | 'light';
export type MotionPreference = 'system' | 'reduce' | 'full';

export interface DisplayMirror {
  theme: ThemePreference;
  motion: MotionPreference;
  sidebar: 'expanded' | 'collapsed';
}

export const DEFAULT_DISPLAY: DisplayMirror = { theme: 'dark', motion: 'system', sidebar: 'expanded' };

/** Background colours of each theme, for `<meta name="theme-color">` and the web manifest. */
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  dark: '#0a0e12',
  light: '#f9fafb',
};

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light';
  return preference;
}

export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function isTheme(value: unknown): value is ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system';
}

function isMotion(value: unknown): value is MotionPreference {
  return value === 'system' || value === 'reduce' || value === 'full';
}

export function readDisplayMirror(): DisplayMirror {
  if (typeof window === 'undefined') return DEFAULT_DISPLAY;
  try {
    const raw = window.localStorage.getItem(LOCAL_KEYS.displayMirror);
    if (!raw) return DEFAULT_DISPLAY;
    const parsed = JSON.parse(raw) as Partial<DisplayMirror>;
    return {
      theme: isTheme(parsed.theme) ? parsed.theme : DEFAULT_DISPLAY.theme,
      motion: isMotion(parsed.motion) ? parsed.motion : DEFAULT_DISPLAY.motion,
      sidebar: parsed.sidebar === 'collapsed' ? 'collapsed' : 'expanded',
    };
  } catch {
    return DEFAULT_DISPLAY;
  }
}

export function writeDisplayMirror(patch: Partial<DisplayMirror>): void {
  if (typeof window === 'undefined') return;
  try {
    const next = { ...readDisplayMirror(), ...patch };
    window.localStorage.setItem(LOCAL_KEYS.displayMirror, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode, quota); the preference still applies for this page.
  }
}

/** Applies a resolved theme to <html> and the browser chrome colour. */
export function applyTheme(theme: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  root.style.colorScheme = theme;
  root.dataset.theme = theme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = THEME_COLORS[theme];
  }
}

export function applyMotion(motion: MotionPreference): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = motion;
}

export function applySidebar(collapsed: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.sidebar = collapsed ? 'collapsed' : 'expanded';
}
