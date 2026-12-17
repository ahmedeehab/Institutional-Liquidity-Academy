/**
 * Calendar arithmetic on day keys ("YYYY-MM-DD"), ISO weeks ("2026-W51") and months ("2026-12"): pure, on UTC dates,
 * so it never meets DST. Reading which day an instant falls on in a zone is ./dates.
 */

import type { IsoDate } from '../core';

const DAY_MS = 86_400_000;

function utcOf(day: IsoDate): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function fromUtc(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: IsoDate, days: number): IsoDate {
  return fromUtc(utcOf(day) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((utcOf(to) - utcOf(from)) / DAY_MS);
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayOf(day: IsoDate): number {
  return (new Date(utcOf(day)).getUTCDay() + 6) % 7;
}

/** The Monday of the day's ISO week. */
export function weekStartOf(day: IsoDate): IsoDate {
  return addDays(day, -weekdayOf(day));
}

/** The ISO week, as "2026-W51": the week belongs to the year of its Thursday. */
export function isoWeekOf(day: IsoDate): string {
  const thursday = addDays(weekStartOf(day), 3);
  const year = Number(thursday.slice(0, 4));
  const firstThursday = addDays(weekStartOf(`${year}-01-04`), 3);
  const week = Math.floor(daysBetween(firstThursday, thursday) / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The Monday of an ISO week given as "2026-W51"; null when malformed. */
export function isoWeekStart(week: string): IsoDate | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) return null;
  const year = Number(match[1]);
  const number = Number(match[2]);
  if (number < 1 || number > 53) return null;
  const start = addDays(weekStartOf(`${year}-01-04`), (number - 1) * 7);
  return isoWeekOf(start) === week ? start : null;
}

/** "2026-12". */
export function monthOf(day: IsoDate): string {
  return day.slice(0, 7);
}

export function monthStart(month: string): IsoDate {
  return `${month}-01`;
}

export function monthEnd(month: string): IsoDate {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return fromUtc(Date.UTC(year, number, 0));
}

/** The month before or after ("2026-12", -1 → "2026-11"). */
export function addMonths(month: string, months: number): string {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + months, 1)).toISOString().slice(0, 7);
}

export function isMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Every day from `from` to `to` inclusive (empty when `to` is earlier). */
export function daysFrom(from: IsoDate, to: IsoDate): IsoDate[] {
  const count = daysBetween(from, to);
  const days: IsoDate[] = [];
  for (let index = 0; index <= count; index++) days.push(addDays(from, index));
  return days;
}
