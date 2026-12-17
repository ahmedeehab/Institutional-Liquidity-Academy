/**
 * Defaults for new profiles. Values here are starting points the user can change in Settings.
 */

import type { IanaTimeZone, InstrumentSymbol, UtcMs } from '@/engines/core';
import { APP_CONFIG } from '@/config/app-config';
import { newId } from '@/lib/ids';
import { normalizeWhitespace } from '@/lib/strings';
import { newRecordMeta } from './record-meta';
import type { ExperienceLevel, Preferences, ProfileRecord } from './records';

export const PROFILE_NAME_MAX_LENGTH = 40;

export function defaultPreferences(timeZone: IanaTimeZone): Preferences {
  return {
    theme: 'dark',
    displayTimeZone: timeZone,
    sessionProfileId: APP_CONFIG.defaultSessionProfileId,
    defaultInstrument: APP_CONFIG.defaultInstrument,
    chart: {
      layout: '1',
      timeframes: ['H1'],
      overlays: ['liquidity', 'structure', 'sessions'],
      magnet: true,
      showVolume: false,
      upColor: null,
      downColor: null,
    },
    risk: {
      riskPercent: 1,
      accountCurrency: 'USD',
      startingBalance: 100_000,
      propRuleSetId: null,
    },
    dailyGoalMinutes: 20,
    reducedMotion: 'system',
    soundEffects: false,
    disclaimerAcceptedAt: null,
    backupReminderDays: 7,
    telemetryOptIn: false,
  };
}

export interface NewProfileInput {
  name: string;
  experienceLevel: ExperienceLevel;
  goals: string[];
  instruments: InstrumentSymbol[];
  preferences: Partial<Preferences>;
}

/** Builds a complete, valid profile record from the onboarding answers. */
export function createProfileRecord(
  input: NewProfileInput,
  timeZone: IanaTimeZone,
  now: UtcMs = Date.now(),
): ProfileRecord {
  const base = defaultPreferences(timeZone);
  const name = normalizeWhitespace(input.name).slice(0, PROFILE_NAME_MAX_LENGTH);
  return {
    id: newId(),
    name: name || 'Trader',
    avatar: null,
    experienceLevel: input.experienceLevel,
    goals: input.goals,
    instruments: input.instruments.length > 0 ? input.instruments : [base.defaultInstrument],
    preferences: {
      ...base,
      ...input.preferences,
      chart: { ...base.chart, ...input.preferences.chart },
      risk: { ...base.risk, ...input.preferences.risk },
    },
    lastActiveAt: now,
    ...newRecordMeta(now),
  };
}
