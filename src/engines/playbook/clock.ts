/**
 * The time features' vocabulary: the session windows a New York minute falls in and the weekday ids. Kept apart from
 * the market reading, so the journal's figures (which read only an entry's time) do not bring the reading and the
 * grader's measurements into the pages that show them.
 */

import { DEFAULT_SESSION_PROFILE, inWindow } from '../scenario/session-clock';
import { WEEKDAYS } from './registry';

/** The session windows a New York minute falls in, by id. */
export function windowsAt(minuteOfDay: number): string[] {
  return DEFAULT_SESSION_PROFILE.windows
    .filter((window) => inWindow(minuteOfDay, window.window))
    .map((window) => window.id);
}

/** The weekday id of a 0 = Sunday index. */
export const weekdayId = (index: number) => WEEKDAYS[(index + 6) % 7]!;
