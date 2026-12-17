/**
 * Time primitives.
 *
 * All stored and computed times are UTC epoch milliseconds. Display time zones and the
 * session clock are applied only at the edges (formatting, session labelling, chart axis).
 */

/** Milliseconds since the Unix epoch, UTC. */
export type UtcMs = number;

/** Seconds since the Unix epoch, UTC (the unit Lightweight Charts expects). */
export type UtcSeconds = number;

/** Calendar date "YYYY-MM-DD", meaningful only together with a time zone. */
export type IsoDate = string;

/** ISO 8601 date-time with offset; used in exports and backups only. */
export type IsoDateTime = string;

/** IANA time-zone name, e.g. "America/New_York". */
export type IanaTimeZone = string;

/** Duration in milliseconds. */
export type DurationMs = number;

/** Half-open time range [from, to). */
export interface TimeRange {
  from: UtcMs;
  to: UtcMs;
}

/** Wall-clock time in some time zone. */
export interface ClockTime {
  /** 0–23 */
  hour: number;
  /** 0–59 */
  minute: number;
}

/** Daily wall-clock window; an `end` earlier than `start` crosses midnight. */
export interface ClockWindow {
  start: ClockTime;
  end: ClockTime;
}

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
