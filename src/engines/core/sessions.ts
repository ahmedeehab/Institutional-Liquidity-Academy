/**
 * Session clock: sessions, killzones and reference opens.
 *
 * Educators publish different hours for the same windows, so every window lives in a
 * configurable session profile rather than in code or lesson text.
 */

import type { SessionProfileId } from './ids';
import type { ClockTime, ClockWindow, IanaTimeZone, IsoDate, Weekday } from './time';

export const SESSION_WINDOW_KINDS = ['session', 'killzone', 'macro', 'opening-range'] as const;
export type SessionWindowKind = (typeof SESSION_WINDOW_KINDS)[number];

export interface SessionWindow {
  /** e.g. "asia", "london", "ny-am", "london-killzone", "silver-bullet-am". */
  id: string;
  label: string;
  kind: SessionWindowKind;
  window: ClockWindow;
  /** Restrict to these weekdays; every trading day when null. */
  weekdays: Weekday[] | null;
}

/** A reference opening price, e.g. midnight open or 08:30 open. */
export interface ReferenceOpen {
  id: string;
  label: string;
  time: ClockTime;
}

/** Handover between two sessions, used by the session-transition condition. */
export interface SessionTransition {
  id: string;
  fromSessionId: string;
  toSessionId: string;
  window: ClockWindow;
}

export interface SessionProfile {
  id: SessionProfileId;
  name: string;
  /** Clock every window is expressed in; default "America/New_York". */
  timeZone: IanaTimeZone;
  /** Trading-day boundary, e.g. 17:00 for FX. */
  dayBoundary: ClockTime;
  weekStartsOn: Weekday;
  windows: SessionWindow[];
  opens: ReferenceOpen[];
  transitions: SessionTransition[];
}

/** Session context computed once per bar of a series. */
export interface BarSessionContext {
  tradingDay: IsoDate;
  sessionIds: string[];
  killzoneIds: string[];
  isTradingDayOpen: boolean;
  isWeekOpen: boolean;
  /** Minutes since the current session opened; null outside sessions. */
  minutesIntoSession: number | null;
}
