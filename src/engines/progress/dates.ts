/**
 * Calendar days for progress tracking: the day an instant falls on in the profile's display time zone, and (from
 * ./calendar) the arithmetic on days, ISO weeks and months once the day is known.
 */

import type { IsoDate, UtcMs } from '../core';
import { isTimeZone, zoneOffsetAt } from '../core/zones';

export * from './calendar';

export const DAY_MS = 86_400_000;

const validated = new Map<string, string>();

/** The zone if Intl knows it, else UTC (a profile restored from another device may name a zone this one lacks). */
export function safeZone(zone: string): string {
  let known = validated.get(zone);
  if (known === undefined) {
    known = isTimeZone(zone) ? zone : 'UTC';
    if (validated.size > 64) validated.clear();
    validated.set(zone, known);
  }
  return known;
}

/** The calendar day an instant falls on in a zone. */
export function dayOf(at: UtcMs, zone: string): IsoDate {
  const valid = safeZone(zone);
  return new Date(at + zoneOffsetAt(at, valid)).toISOString().slice(0, 10);
}
