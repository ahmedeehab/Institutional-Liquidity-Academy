/**
 * Daily goals and streaks (Blueprint §16.3). A day counts when its active time reaches the goal in force that day;
 * before time tracking began, a day with any learning statement counts instead, so a streak earned earlier carries
 * over. One missed day each ISO week is kept by a freeze, which is spent automatically while a streak is running.
 * Today never breaks a streak: until its goal is met it is simply not counted yet.
 */

import type { IsoDate, UtcMs } from '../core';
import { daysFrom, isoWeekOf } from './calendar';
import type { ActivityDay, DayStatus, StreakDay, StreakSummary } from './types';

export const MINUTE_MS = 60_000;
/** Goals outside this range are clamped (the setting offers 5 to 240). */
export const GOAL_RANGE = { min: 5, max: 240 } as const;

export function clampGoal(minutes: number): number {
  if (!Number.isFinite(minutes)) return 20;
  return Math.min(GOAL_RANGE.max, Math.max(GOAL_RANGE.min, Math.round(minutes)));
}

export interface StreakInput {
  days: readonly ActivityDay[];
  /** Days with a statement from before time tracking began (see `legacyDays`). */
  legacy: ReadonlySet<IsoDate>;
  /** Today's goal: the profile's setting. */
  goalMinutes: number;
  today: IsoDate;
}

/**
 * The days of statements made before time tracking began: they count as met. `dayOf` reads an instant's day in the
 * profile's zone (./dates `dayOf`, or the shell's own day key where a page carries no zone tables).
 */
export function legacyDays(
  statementTimes: Iterable<UtcMs>,
  trackingSince: UtcMs | null,
  dayOf: (at: UtcMs) => IsoDate,
): Set<IsoDate> {
  const days = new Set<IsoDate>();
  for (const at of statementTimes) if (trackingSince === null || at < trackingSince) days.add(dayOf(at));
  return days;
}

interface Walk {
  byDay: Map<IsoDate, StreakDay>;
  current: number;
  longest: number;
  frozenInRun: IsoDate[];
  freezeWeeks: Set<string>;
  goalDays: number;
}

function walk(input: StreakInput): Walk {
  const goal = clampGoal(input.goalMinutes);
  const tracked = new Map(input.days.map((day) => [day.day, day]));
  const byDay = new Map<IsoDate, StreakDay>();
  const freezeWeeks = new Set<string>();
  let current = 0;
  let longest = 0;
  let goalDays = 0;
  let frozenInRun: IsoDate[] = [];

  let start: IsoDate | null = null;
  for (const day of [...tracked.keys(), ...input.legacy])
    if (day <= input.today && (start === null || day < start)) start = day;
  if (start === null) return { byDay, current, longest, frozenInRun, freezeWeeks, goalDays };

  for (const day of daysFrom(start, input.today)) {
    const record = tracked.get(day);
    const minutes = (record?.activeMs ?? 0) / MINUTE_MS;
    const dayGoal = day === input.today ? goal : clampGoal(record?.goalMinutes ?? goal);
    let status: DayStatus;
    if (record && minutes >= dayGoal) status = 'met';
    else if (input.legacy.has(day)) status = 'logged';
    else if (day === input.today) status = 'today';
    else status = minutes > 0 ? 'partial' : 'missed';

    if (status === 'met' || status === 'logged') {
      current++;
      goalDays++;
      longest = Math.max(longest, current);
    } else if (status === 'partial' || status === 'missed') {
      const week = isoWeekOf(day);
      if (current > 0 && !freezeWeeks.has(week)) {
        freezeWeeks.add(week);
        frozenInRun.push(day);
        status = 'frozen';
      } else {
        current = 0;
        frozenInRun = [];
      }
    }
    byDay.set(day, { day, minutes, status });
  }
  return { byDay, current, longest, frozenInRun, freezeWeeks, goalDays };
}

export function streakSummary(input: StreakInput): StreakSummary {
  const result = walk(input);
  const today = input.days.find((day) => day.day === input.today);
  const todayMinutes = (today?.activeMs ?? 0) / MINUTE_MS;
  const goalMinutes = clampGoal(input.goalMinutes);
  let totalMs = 0;
  for (const day of input.days) totalMs += day.activeMs;
  return {
    goalMinutes,
    current: result.current,
    longest: result.longest,
    todayMinutes,
    todayMet: todayMinutes >= goalMinutes,
    freezeAvailable: !result.freezeWeeks.has(isoWeekOf(input.today)),
    frozenDays: result.frozenInRun,
    goalDays: result.goalDays,
    totalMinutes: totalMs / MINUTE_MS,
  };
}

/** Each day from `from` to `to` with its status (days after today are `future`; days before any data, `missed`). */
export function streakCalendar(input: StreakInput, from: IsoDate, to: IsoDate): StreakDay[] {
  const { byDay } = walk(input);
  const tracked = new Map(input.days.map((day) => [day.day, day]));
  return daysFrom(from, to).map((day) => {
    if (day > input.today) return { day, minutes: 0, status: 'future' as const };
    return byDay.get(day) ?? { day, minutes: (tracked.get(day)?.activeMs ?? 0) / MINUTE_MS, status: 'missed' as const };
  });
}
