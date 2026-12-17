/**
 * Profiles, preferences, key-value settings and database metadata.
 */

import type {
  CurrencyCode,
  IanaTimeZone,
  InstrumentSymbol,
  OverlayLayerId,
  Percent,
  ProfileId,
  SessionProfileId,
  TimeframeId,
  UtcMs,
} from '@/engines/core';
import type { RecordMeta } from './base';

export const EXPERIENCE_LEVELS = ['new', 'developing', 'experienced', 'professional'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const THEME_PREFERENCES = ['dark', 'light', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const CHART_LAYOUTS = ['1', '2h', '2v', '3', '4'] as const;
export type ChartLayout = (typeof CHART_LAYOUTS)[number];

export interface ChartDefaults {
  layout: ChartLayout;
  /** One timeframe per pane, in layout order. */
  timeframes: TimeframeId[];
  overlays: OverlayLayerId[];
  magnet: boolean;
  showVolume: boolean;
  upColor: string | null;
  downColor: string | null;
}

export interface RiskDefaults {
  riskPercent: Percent;
  accountCurrency: CurrencyCode;
  startingBalance: number;
  propRuleSetId: string | null;
}

export interface Preferences {
  theme: ThemePreference;
  /** Time zone for labels and the chart axis. */
  displayTimeZone: IanaTimeZone;
  sessionProfileId: SessionProfileId;
  defaultInstrument: InstrumentSymbol;
  chart: ChartDefaults;
  risk: RiskDefaults;
  dailyGoalMinutes: number;
  reducedMotion: 'system' | 'reduce' | 'full';
  soundEffects: boolean;
  disclaimerAcceptedAt: UtcMs | null;
  backupReminderDays: number;
  /** Off by default; nothing leaves the device unless enabled. */
  telemetryOptIn: boolean;
}

export interface ProfileRecord extends RecordMeta {
  id: ProfileId;
  name: string;
  avatar: string | null;
  experienceLevel: ExperienceLevel;
  goals: string[];
  instruments: InstrumentSymbol[];
  preferences: Preferences;
  lastActiveAt: UtcMs;
}

/** Small settings and persisted store slices; key = "profileId:name" or a global name. */
export interface KvRecord {
  key: string;
  value: unknown;
  updatedAt: UtcMs;
}

export const META_KEYS = ['schemaVersion', 'contentVersion', 'lastBackupAt', 'migrationLog', 'installId'] as const;
export type MetaKey = (typeof META_KEYS)[number];

export interface MetaRecord {
  key: MetaKey;
  value: unknown;
}
