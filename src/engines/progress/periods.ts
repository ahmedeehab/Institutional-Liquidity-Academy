/**
 * Weekly and monthly progress: every source summed per calendar day in the profile's zone, then over an ISO week or
 * a calendar month, so a period can be set beside the one before it.
 */

import type { ConceptId, IsoDate } from '../core';
import type { LevelReached, MasteryLevel } from '../mastery/types';
import { legacyDays, streakCalendar } from './activity';
import {
  addDays,
  addMonths,
  dayOf,
  daysFrom,
  isMonthKey,
  isoWeekOf,
  isoWeekStart,
  monthEnd,
  monthOf,
  monthStart,
  weekStartOf,
} from './dates';
import type { ProgressClock, ProgressSources } from './inputs';
import type { DayTotals, PeriodKind, PeriodRange, PeriodSummary } from './types';

/** A lab round at or above this score counts as passed (the lab's own pass mark). */
export const LAB_PASS_SCORE = 70;
/** A simulator trade at or above this process score was taken well. */
export const GOOD_PROCESS = 70;

export function periodRange(kind: PeriodKind, day: IsoDate): PeriodRange {
  if (kind === 'week') {
    const start = weekStartOf(day);
    return { kind, key: isoWeekOf(day), start, end: addDays(start, 6) };
  }
  const month = monthOf(day);
  return { kind, key: month, start: monthStart(month), end: monthEnd(month) };
}

/** The period `by` periods away (−1: the one before). */
export function shiftPeriod(range: PeriodRange, by: number): PeriodRange {
  return range.kind === 'week'
    ? periodRange('week', addDays(range.start, by * 7))
    : periodRange('month', monthStart(addMonths(range.key, by)));
}

/** A period from its key ("2026-W51" or "2026-12"); null when the key is malformed. */
export function periodFromKey(kind: PeriodKind, key: string): PeriodRange | null {
  if (kind === 'week') {
    const start = isoWeekStart(key);
    return start ? periodRange('week', start) : null;
  }
  return isMonthKey(key) ? periodRange('month', monthStart(key)) : null;
}

function emptyDay(day: IsoDate): DayTotals {
  return {
    day,
    minutes: 0,
    byArea: {},
    goalMet: false,
    questions: 0,
    questionsCorrect: 0,
    labRounds: 0,
    labPassed: 0,
    labScoreSum: 0,
    simTrades: 0,
    simR: 0,
    simProcessSum: 0,
    simProcessCount: 0,
    journalEntries: 0,
    journalR: 0,
    journalClosed: 0,
    reviews: 0,
    conceptsViewed: [],
    conceptsPractised: [],
    achievements: [],
    levelsReached: [],
  };
}

const SCORED_VERBS = new Set(['answered', 'scored', 'traded']);
/** The levels counted as milestones (practising is counted as concepts practised instead). */
const MILESTONE_LEVELS = new Set<MasteryLevel>(['proficient', 'mastered', 'institutional']);

function rOf(response: unknown): number | null {
  if (typeof response !== 'object' || response === null || !('rMultiple' in response)) return null;
  return typeof response.rMultiple === 'number' && Number.isFinite(response.rMultiple) ? response.rMultiple : null;
}

/** Every source summed per day, for the days that have anything. */
export function dailyTotals(
  sources: ProgressSources,
  clock: ProgressClock,
  levels: readonly LevelReached[] = [],
): Map<IsoDate, DayTotals> {
  const { zone } = clock;
  const days = new Map<IsoDate, DayTotals>();
  const viewed = new Map<IsoDate, Set<ConceptId>>();
  const practised = new Map<IsoDate, Set<ConceptId>>();
  const at = (day: IsoDate) => {
    let totals = days.get(day);
    if (!totals) {
      totals = emptyDay(day);
      days.set(day, totals);
    }
    return totals;
  };
  const add = (map: Map<IsoDate, Set<ConceptId>>, day: IsoDate, ids: readonly ConceptId[]) => {
    let set = map.get(day);
    if (!set) {
      set = new Set();
      map.set(day, set);
    }
    for (const id of ids) set.add(id);
  };

  for (const record of sources.activity) {
    const totals = at(record.day);
    totals.minutes += record.activeMs / 60_000;
    for (const [area, ms] of Object.entries(record.byArea))
      totals.byArea[area as keyof typeof totals.byArea] =
        (totals.byArea[area as keyof typeof totals.byArea] ?? 0) + (ms ?? 0) / 60_000;
  }

  for (const statement of sources.statements) {
    const day = dayOf(statement.at, zone);
    const { verb, objectType, result } = statement;
    if (verb === 'viewed' && objectType === 'concept') add(viewed, day, statement.conceptIds);
    if (SCORED_VERBS.has(verb) || (verb === 'reviewed' && objectType === 'card'))
      add(practised, day, statement.conceptIds);
    if (verb === 'answered' && objectType === 'question') {
      const totals = at(day);
      totals.questions++;
      if (result.success) totals.questionsCorrect++;
    } else if (verb === 'traded' && objectType === 'trade') {
      const totals = at(day);
      totals.simTrades++;
      totals.simR += rOf(result.response) ?? 0;
      if (result.score !== null) {
        totals.simProcessSum += result.score * 100;
        totals.simProcessCount++;
      }
    } else if (verb === 'reviewed' && objectType === 'trade') {
      at(day).reviews++;
    }
  }

  for (const run of sources.labRuns)
    for (const round of run.rounds) {
      const totals = at(dayOf(round.answeredAt, zone));
      totals.labRounds++;
      totals.labScoreSum += round.score;
      if (round.score >= LAB_PASS_SCORE) totals.labPassed++;
    }

  for (const entry of sources.journal) {
    at(dayOf(entry.openedAt, zone)).journalEntries++;
    if (entry.status === 'closed' && entry.closedAt !== null && entry.outcome.rMultiple !== null) {
      const totals = at(dayOf(entry.closedAt, zone));
      totals.journalClosed++;
      totals.journalR += entry.outcome.rMultiple;
    }
  }

  for (const unlocked of sources.achievements)
    at(dayOf(unlocked.unlockedAt, zone)).achievements.push(unlocked.achievementId);
  for (const reached of levels)
    if (MILESTONE_LEVELS.has(reached.level))
      at(dayOf(reached.at, zone)).levelsReached.push({ conceptId: reached.conceptId, level: reached.level });

  for (const [day, set] of viewed) at(day).conceptsViewed = [...set];
  for (const [day, set] of practised) at(day).conceptsPractised = [...set];

  // Goal days, from the same walk as the streak (frozen days kept the streak but did not meet the goal).
  if (days.size > 0) {
    const today = dayOf(clock.now, zone);
    const legacy = legacyDays(
      sources.statements.map((statement) => statement.at),
      sources.trackingSince,
      (time) => dayOf(time, zone),
    );
    let first = today;
    for (const day of days.keys()) if (day < first) first = day;
    for (const status of streakCalendar(
      { days: sources.activity, legacy, goalMinutes: clock.goalMinutes, today },
      first,
      today,
    ))
      if (status.status === 'met' || status.status === 'logged') at(status.day).goalMet = true;
  }
  return days;
}

/** A period's totals from the day totals. */
export function periodSummary(range: PeriodRange, totals: ReadonlyMap<IsoDate, DayTotals>): PeriodSummary {
  const days = daysFrom(range.start, range.end).map((day) => totals.get(day) ?? emptyDay(day));
  const viewed = new Set<ConceptId>();
  const practised = new Set<ConceptId>();
  const summary: PeriodSummary = {
    range,
    days,
    minutes: 0,
    activeDays: 0,
    goalDays: 0,
    questions: 0,
    questionAccuracy: null,
    labRounds: 0,
    labAverage: null,
    labPassRate: null,
    simTrades: 0,
    simR: 0,
    simAverageProcess: null,
    journalEntries: 0,
    journalR: 0,
    reviews: 0,
    conceptsViewed: 0,
    conceptsPractised: 0,
    achievements: 0,
    levelsReached: 0,
    byArea: {},
  };
  let correct = 0;
  let labScore = 0;
  let labPassed = 0;
  let processSum = 0;
  let processCount = 0;
  for (const day of days) {
    summary.minutes += day.minutes;
    const active =
      day.minutes > 0 ||
      day.questions > 0 ||
      day.labRounds > 0 ||
      day.simTrades > 0 ||
      day.journalEntries > 0 ||
      day.conceptsViewed.length > 0;
    if (active) summary.activeDays++;
    if (day.goalMet) summary.goalDays++;
    summary.questions += day.questions;
    correct += day.questionsCorrect;
    summary.labRounds += day.labRounds;
    labScore += day.labScoreSum;
    labPassed += day.labPassed;
    summary.simTrades += day.simTrades;
    summary.simR += day.simR;
    processSum += day.simProcessSum;
    processCount += day.simProcessCount;
    summary.journalEntries += day.journalEntries;
    summary.journalR += day.journalR;
    summary.reviews += day.reviews;
    summary.achievements += day.achievements.length;
    summary.levelsReached += day.levelsReached.length;
    for (const id of day.conceptsViewed) viewed.add(id);
    for (const id of day.conceptsPractised) practised.add(id);
    for (const [area, minutes] of Object.entries(day.byArea))
      summary.byArea[area as keyof typeof summary.byArea] =
        (summary.byArea[area as keyof typeof summary.byArea] ?? 0) + (minutes ?? 0);
  }
  summary.questionAccuracy = summary.questions > 0 ? Math.round((correct / summary.questions) * 100) : null;
  summary.labAverage = summary.labRounds > 0 ? Math.round(labScore / summary.labRounds) : null;
  summary.labPassRate = summary.labRounds > 0 ? Math.round((labPassed / summary.labRounds) * 100) : null;
  summary.simAverageProcess = processCount > 0 ? Math.round(processSum / processCount) : null;
  summary.conceptsViewed = viewed.size;
  summary.conceptsPractised = practised.size;
  return summary;
}

/** The change from the previous period: null when either side has nothing to compare. */
export function change(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return current - previous;
}
