/**
 * Time helpers. Everything stored is UTC epoch milliseconds (Blueprint §1.7); display time zone
 * and the session clock are user settings, so conversions always take an IANA zone explicitly.
 */

import { TZDate } from '@date-fns/tz';
import { addDays, format, startOfDay } from 'date-fns';
import type { IanaTimeZone, IsoDate, UtcMs } from '@/engines/core';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const FALLBACK_TIME_ZONE: IanaTimeZone = 'UTC';

export function now(): UtcMs {
  return Date.now();
}

/** The device's time zone, or UTC when the runtime cannot tell. */
export function systemTimeZone(): IanaTimeZone {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TIME_ZONE;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** All IANA zones the runtime knows, for time-zone pickers. */
export function supportedTimeZones(): IanaTimeZone[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] };
  try {
    return intl.supportedValuesOf?.('timeZone') ?? [FALLBACK_TIME_ZONE];
  } catch {
    return [FALLBACK_TIME_ZONE];
  }
}

/** Formats a UTC instant in a time zone with a date-fns pattern, e.g. "yyyy-MM-dd HH:mm". */
export function formatInZone(time: UtcMs, timeZone: IanaTimeZone, pattern: string): string {
  return format(new TZDate(time, timeZone), pattern);
}

/** Calendar day of an instant in a zone, as "yyyy-MM-dd". */
export function dayKey(time: UtcMs, timeZone: IanaTimeZone): IsoDate {
  return formatInZone(time, timeZone, 'yyyy-MM-dd');
}

/** Midnight of the instant's day in the given zone, as UTC milliseconds. */
export function startOfDayInZone(time: UtcMs, timeZone: IanaTimeZone): UtcMs {
  return startOfDay(new TZDate(time, timeZone)).getTime();
}

/** Adds whole calendar days in a zone (keeps wall-clock time across daylight-saving changes). */
export function addDaysInZone(time: UtcMs, days: number, timeZone: IanaTimeZone): UtcMs {
  return addDays(new TZDate(time, timeZone), days).getTime();
}

/** The calendar day before an ISO date ("2026-03-01" → "2026-02-28"). */
export function previousDayKey(day: IsoDate): IsoDate {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const previous = new Date(Date.UTC(year, month - 1, date) - DAY_MS);
  return previous.toISOString().slice(0, 10);
}

/**
 * Consecutive active days ending today (or yesterday, so a streak survives until the day ends).
 * `activeDays` are "yyyy-MM-dd" keys in the display zone.
 */
export function dayStreak(activeDays: Iterable<IsoDate>, today: IsoDate): number {
  const days = new Set(activeDays);
  let cursor = days.has(today) ? today : previousDayKey(today);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = previousDayKey(cursor);
  }
  return streak;
}

/** "2026-12-15T08:10:00.000Z" for manifests and exports. */
export function toIsoDateTime(time: UtcMs): string {
  return new Date(time).toISOString();
}
