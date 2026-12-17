/**
 * Session clock for generated markets (Blueprint §1.2 session profile, §14.1 step 3).
 *
 * Generated scenarios are dated between mid-January and late February 2026, when New York keeps
 * standard time, so New York is always UTC−5 inside a scenario and session windows need no DST rules.
 * The FX trading day runs from 17:00 to 17:00 New York time.
 */

import type { ClockWindow, SessionProfile, UtcMs } from '../core';
import { DEFAULT_SESSION_PROFILE_ID } from './instruments';

export const MINUTE_MS = 60_000;
export const DAY_MINUTES = 1440;
/** New York offset from UTC inside generated scenarios (standard time). */
export const NY_OFFSET_MINUTES = -300;
const NY_OFFSET_MS = NY_OFFSET_MINUTES * MINUTE_MS;
/** Trading day boundary, minutes after midnight New York time. */
export const DAY_BOUNDARY_MINUTE = 17 * 60;

export const DEFAULT_SESSION_PROFILE: SessionProfile = {
  id: DEFAULT_SESSION_PROFILE_ID,
  name: 'New York clock (ICT defaults)',
  timeZone: 'America/New_York',
  dayBoundary: { hour: 17, minute: 0 },
  weekStartsOn: 'sun',
  windows: [
    { id: 'asia', label: 'Asia session', kind: 'session', window: win(20, 0, 0, 0), weekdays: null },
    { id: 'london', label: 'London open killzone', kind: 'killzone', window: win(2, 0, 5, 0), weekdays: null },
    { id: 'ny-am', label: 'New York AM killzone', kind: 'killzone', window: win(7, 0, 10, 0), weekdays: null },
    { id: 'london-close', label: 'London close killzone', kind: 'killzone', window: win(10, 0, 12, 0), weekdays: null },
    { id: 'ny-pm', label: 'New York PM session', kind: 'session', window: win(13, 30, 16, 0), weekdays: null },
    {
      id: 'ny-open-range',
      label: 'New York opening range',
      kind: 'opening-range',
      window: win(9, 30, 10, 0),
      weekdays: null,
    },
    { id: 'silver-bullet-am', label: 'AM silver bullet', kind: 'macro', window: win(10, 0, 11, 0), weekdays: null },
  ],
  opens: [
    { id: 'midnight', label: 'Midnight open', time: { hour: 0, minute: 0 } },
    { id: 'ny-0830', label: '08:30 open', time: { hour: 8, minute: 30 } },
    { id: 'ny-0930', label: 'Equities open', time: { hour: 9, minute: 30 } },
  ],
  transitions: [
    { id: 'asia-to-london', fromSessionId: 'asia', toSessionId: 'london', window: win(0, 0, 2, 0) },
    { id: 'london-to-ny', fromSessionId: 'london', toSessionId: 'ny-am', window: win(7, 0, 8, 30) },
  ],
};

function win(fromHour: number, fromMinute: number, toHour: number, toMinute: number): ClockWindow {
  return { start: { hour: fromHour, minute: fromMinute }, end: { hour: toHour, minute: toMinute } };
}

/** Minutes after midnight New York time. */
export function nyMinuteOfDay(time: UtcMs): number {
  const local = time + NY_OFFSET_MS;
  const day = Math.floor(local / (DAY_MINUTES * MINUTE_MS));
  return Math.round((local - day * DAY_MINUTES * MINUTE_MS) / MINUTE_MS);
}

/** New York calendar date (YYYY-MM-DD) of a UTC instant. */
export function nyDate(time: UtcMs): string {
  return new Date(time + NY_OFFSET_MS).toISOString().slice(0, 10);
}

/** New York weekday, 0 = Sunday. */
export function nyWeekday(time: UtcMs): number {
  return new Date(time + NY_OFFSET_MS).getUTCDay();
}

/** UTC instant of a New York wall-clock time on a New York calendar date. */
export function nyTimeToUtc(date: string, hour: number, minute: number): UtcMs {
  return Date.parse(`${date}T00:00:00Z`) + (hour * 60 + minute) * MINUTE_MS - NY_OFFSET_MS;
}

/** Trading day a bar belongs to: the New York date of the 17:00 close that ends it. */
export function tradingDayOf(time: UtcMs): string {
  return nyDate(time + (DAY_MINUTES - DAY_BOUNDARY_MINUTE) * MINUTE_MS);
}

/** Start of a trading day: 17:00 New York on the previous calendar day. */
export function tradingDayStart(tradingDay: string): UtcMs {
  return nyTimeToUtc(tradingDay, 17, 0) - DAY_MINUTES * MINUTE_MS;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MINUTES * MINUTE_MS).toISOString().slice(0, 10);
}

function isWeekend(date: string): boolean {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

/** The weekday trading day after `day`. */
export function nextTradingDay(day: string): string {
  let next = addDays(day, 1);
  while (isWeekend(next)) next = addDays(next, 1);
  return next;
}

/** The weekday trading day before `day`. */
export function previousTradingDay(day: string): string {
  let previous = addDays(day, -1);
  while (isWeekend(previous)) previous = addDays(previous, -1);
  return previous;
}

/** The `count` weekday trading days ending with `lastDay` (inclusive), oldest first. */
export function tradingDays(lastDay: string, count: number): string[] {
  const days: string[] = [];
  let cursor = lastDay;
  while (days.length < count) {
    if (!isWeekend(cursor)) days.unshift(cursor);
    cursor = addDays(cursor, -1);
  }
  return days;
}

/** Labels of the profile's windows with these ids, in profile order ("AM silver bullet", "London open killzone"). */
export function windowLabels(ids: readonly string[], profile: SessionProfile = DEFAULT_SESSION_PROFILE): string[] {
  return profile.windows.filter((window) => ids.includes(window.id)).map((window) => window.label);
}

/** True when the New York minute falls inside a window that may wrap midnight. */
export function inWindow(minute: number, window: ClockWindow) {
  const from = window.start.hour * 60 + window.start.minute;
  const to = window.end.hour * 60 + window.end.minute;
  return from <= to ? minute >= from && minute < to : minute >= from || minute < to;
}

// ---- Trading sessions --------------------------------------------------------------------------------
// The simulator's clock, its process checks and its debrief read the sessions from the profile's windows, so a
// profile with other hours moves all of them together.

/** The sessions of the trading day by window id, with their short names. */
const SESSION_NAMES: Record<string, string> = {
  asia: 'Asia',
  london: 'London',
  'ny-am': 'New York AM',
  'london-close': 'London close',
  'ny-pm': 'New York PM',
};

/** Windows the academy trades in: the London and New York killzones, the London close and the New York PM session. */
export const TRADING_WINDOW_IDS = ['london', 'ny-am', 'london-close', 'ny-pm'] as const;

/** Sessions whose opens the clock can skip to. */
export const SESSION_OPEN_IDS = ['asia', 'london', 'ny-am', 'ny-pm'] as const;

const windowsWith = (ids: readonly string[], profile: SessionProfile) =>
  profile.windows.filter((window) => ids.includes(window.id));

/** Whether a New York minute falls inside the windows the academy trades. */
export function inTradingWindow(minute: number, profile: SessionProfile = DEFAULT_SESSION_PROFILE): boolean {
  return windowsWith(TRADING_WINDOW_IDS, profile).some((window) => inWindow(minute, window.window));
}

/** New York minutes at which the sessions open (Asia, London, New York AM, New York PM). */
export function sessionOpenMinutes(profile: SessionProfile = DEFAULT_SESSION_PROFILE): number[] {
  return windowsWith(SESSION_OPEN_IDS, profile).map(
    (window) => window.window.start.hour * 60 + window.window.start.minute,
  );
}

/**
 * The session a New York minute falls in, by its short name: "London", "New York AM"…, "Between sessions" outside
 * them. Asia runs on until London opens (the profile's Asia-to-London transition).
 */
export function sessionAt(minute: number, profile: SessionProfile = DEFAULT_SESSION_PROFILE): string {
  for (const window of windowsWith(Object.keys(SESSION_NAMES), profile))
    if (window.id !== 'asia' && inWindow(minute, window.window)) return SESSION_NAMES[window.id]!;
  const asia = profile.windows.find((window) => window.id === 'asia');
  const intoLondon = profile.transitions.find((transition) => transition.fromSessionId === 'asia');
  if ((asia && inWindow(minute, asia.window)) || (intoLondon && inWindow(minute, intoLondon.window)))
    return SESSION_NAMES.asia!;
  return 'Between sessions';
}

// ---- Intraday volatility seasonality -------------------------------------------------------

const SEASONALITY_POINTS: [minute: number, multiplier: number][] = [
  [0, 0.55],
  [60, 0.6],
  [120, 1.15],
  [180, 1.7],
  [240, 1.3],
  [300, 1.0],
  [360, 0.85],
  [420, 1.05],
  [480, 1.2],
  [510, 1.65],
  [540, 1.3],
  [570, 1.8],
  [600, 1.45],
  [660, 1.0],
  [720, 0.7],
  [780, 0.7],
  [810, 0.95],
  [840, 1.0],
  [900, 0.95],
  [960, 0.6],
  [1020, 0.35],
  [1080, 0.45],
  [1140, 0.5],
  [1200, 0.62],
  [1260, 0.58],
  [1320, 0.5],
  [1380, 0.5],
  [1440, 0.55],
];

const RAW_SEASONALITY = new Float64Array(DAY_MINUTES);
for (let minute = 0; minute < DAY_MINUTES; minute++) {
  let index = 0;
  while (index < SEASONALITY_POINTS.length - 2 && (SEASONALITY_POINTS[index + 1] as [number, number])[0] <= minute)
    index++;
  const [m0, v0] = SEASONALITY_POINTS[index] as [number, number];
  const [m1, v1] = SEASONALITY_POINTS[index + 1] as [number, number];
  RAW_SEASONALITY[minute] = v0 + ((v1 - v0) * (minute - m0)) / (m1 - m0);
}
// Normalize so the curve preserves daily variance (mean of squares = 1).
const SEASONALITY_NORM = Math.sqrt(RAW_SEASONALITY.reduce((sum, value) => sum + value * value, 0) / DAY_MINUTES);

/** Volatility multiplier for a New York minute of the day; averages to 1 in variance over a day. */
export function seasonality(minuteOfDay: number): number {
  return (RAW_SEASONALITY[((minuteOfDay % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES] ?? 1) / SEASONALITY_NORM;
}
