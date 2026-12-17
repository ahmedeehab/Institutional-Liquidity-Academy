/**
 * Application configuration contracts: navigation tree, shortcuts, feature flags.
 */

import type { IconName } from './icons';
import type { RouteId } from './routes';

export type Breakpoint = 'mobile' | 'tablet' | 'desktop';

export type NavPlacement =
  | { area: 'sidebar'; group: string | null }
  | { area: 'bottom-bar'; slot: 1 | 2 | 3 | 4 | 5 }
  | { area: 'top-bar' }
  | { area: 'avatar-menu' }
  | { area: 'hidden' };

export const BADGE_SOURCES = [
  'streak-days',
  'cards-due',
  'open-sim-session',
  'entries-to-review',
  'backup-due',
] as const;
export type BadgeSource = (typeof BADGE_SOURCES)[number];

export interface NavItem {
  id: string;
  label: string;
  icon: IconName;
  route: RouteId;
  children: NavItem[];
  placement: Record<Breakpoint, NavPlacement>;
  badge: BadgeSource | null;
  /** Keyboard chord, e.g. "g l". */
  shortcut: string | null;
  featureFlag: FeatureFlagId | null;
}

export interface Shortcut {
  id: string;
  keys: string;
  description: string;
  scope: 'global' | 'workspace' | 'replay' | 'quiz' | 'review';
}

export const FEATURE_FLAG_IDS = [
  'simulator-challenges',
  'playbook-scanner',
  'dataset-import',
  'custom-paths',
  'pattern-search',
] as const;
export type FeatureFlagId = (typeof FEATURE_FLAG_IDS)[number];

export type FeatureFlags = Record<FeatureFlagId, boolean>;

export interface AppConfig {
  appName: string;
  appVersion: string;
  defaultSessionProfileId: string;
  defaultInstrument: string;
  cacheMaxBytes: number;
  minSampleForRates: number;
  replaySnapshotEvery: number;
  diagnosticsBufferSize: number;
  flags: FeatureFlags;
}
