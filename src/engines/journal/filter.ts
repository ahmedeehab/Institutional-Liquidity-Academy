/**
 * The journal's filter (Blueprint §6.2: it lives in the URL): the statistics engine's trade filter, with the insights'
 * drill-downs, plus the entry's status, review status and outcome. One matcher serves the list, the calendar, the
 * analytics and the exports, so they always agree on which entries a filter means.
 */

import type { LiquidityClass, MarketCondition } from '../core';
import type { EntryTiming, StopPlacement, TradeFilter, TradeKind, WindowSide } from '../statistics/types';
import { outcomeOf } from '../statistics/summary';
import { inWindowOf, sessionOf } from './derive';
import type { JournalEntryLike, JournalEntryStatus, ReviewStatus } from './types';

export const OUTCOMES = ['win', 'loss', 'breakeven'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface JournalFilter extends TradeFilter {
  statuses: JournalEntryStatus[];
  reviewStatuses: ReviewStatus[];
  outcomes: Outcome[];
  windows: WindowSide[];
  entryTimings: EntryTiming[];
  stopPlacements: StopPlacement[];
  playbookVersionIds: string[];
}

export const EMPTY_JOURNAL_FILTER: JournalFilter = {
  from: null,
  to: null,
  kinds: [],
  instruments: [],
  playbookIds: [],
  sessions: [],
  classifications: [],
  conditions: [],
  directions: [],
  tags: [],
  mistakes: [],
  text: null,
  statuses: [],
  reviewStatuses: [],
  outcomes: [],
  windows: [],
  entryTimings: [],
  stopPlacements: [],
  playbookVersionIds: [],
};

/** A trade filter (an insight's) widened to a journal filter. */
export function journalFilterOf(filter: Partial<TradeFilter> & Partial<JournalFilter>): JournalFilter {
  return { ...EMPTY_JOURNAL_FILTER, ...filter };
}

/** How many fields of the filter are set (the toolbar shows it). */
export function activeFilterCount(filter: JournalFilter): number {
  let count = 0;
  if (filter.from !== null || filter.to !== null) count++;
  for (const key of Object.keys(EMPTY_JOURNAL_FILTER) as (keyof JournalFilter)[]) {
    const value = filter[key];
    if (Array.isArray(value) && value.length > 0) count++;
  }
  return count;
}

const anyOf = <T>(wanted: readonly T[] | undefined, values: readonly T[]) =>
  !wanted || wanted.length === 0 || values.some((value) => wanted.includes(value));
const oneOf = <T>(wanted: readonly T[] | undefined, value: T | null | undefined) =>
  !wanted || wanted.length === 0 || (value !== null && value !== undefined && wanted.includes(value));

/** Words a text search looks in: the instrument, notes, review, lessons, tags, mistakes and emotions. */
export function searchText(entry: JournalEntryLike, labelOf: (id: string) => string = (id) => id): string {
  return [
    entry.instrument,
    entry.notes,
    entry.review.notes,
    entry.review.lessonsLearned,
    entry.context.drawOnLiquidity ?? '',
    entry.psychology.preTradeState ?? '',
    ...entry.psychology.ruleBreaks,
    ...[...entry.tags, ...entry.mistakes, ...entry.psychology.emotions].map(labelOf),
  ]
    .join('\n')
    .toLowerCase();
}

/** Whether an entry passes every set field of the filter (empty lists match everything). */
export function matchesJournalFilter(
  entry: JournalEntryLike,
  filter: Partial<JournalFilter>,
  labelOf?: (id: string) => string,
): boolean {
  if (filter.from !== null && filter.from !== undefined && entry.openedAt < filter.from) return false;
  if (filter.to !== null && filter.to !== undefined && entry.openedAt > filter.to) return false;
  if (!oneOf<TradeKind>(filter.kinds, entry.kind)) return false;
  if (!oneOf(filter.instruments, entry.instrument)) return false;
  if (!oneOf(filter.playbookIds, entry.playbookId)) return false;
  if (!oneOf(filter.directions, entry.direction)) return false;
  if (!oneOf<LiquidityClass>(filter.classifications, entry.classification ?? entry.context.triggerClassification))
    return false;
  if (!anyOf<MarketCondition>(filter.conditions, entry.context.conditions)) return false;
  if (!anyOf(filter.tags, entry.tags)) return false;
  if (!anyOf(filter.mistakes, entry.mistakes)) return false;
  if (!oneOf(filter.statuses, entry.status)) return false;
  if (!oneOf(filter.reviewStatuses, entry.review.status)) return false;
  if (!oneOf(filter.entryTimings, entry.context.entryTiming)) return false;
  if (!oneOf(filter.stopPlacements, entry.context.stopPlacement)) return false;
  if (!oneOf(filter.playbookVersionIds, entry.plan.playbookVersionId)) return false;
  if (filter.sessions && filter.sessions.length > 0 && !filter.sessions.includes(sessionOf(entry))) return false;
  if (filter.windows && filter.windows.length > 0 && !filter.windows.includes(inWindowOf(entry) ? 'inside' : 'outside'))
    return false;
  if (filter.outcomes && filter.outcomes.length > 0) {
    const r = entry.status === 'closed' ? entry.outcome.rMultiple : null;
    if (r === null || !filter.outcomes.includes(outcomeOf(r))) return false;
  }
  const needle = filter.text?.trim().toLowerCase();
  if (needle) {
    const haystack = searchText(entry, labelOf);
    if (!needle.split(/\s+/).every((word) => haystack.includes(word))) return false;
  }
  return true;
}

export const JOURNAL_SORTS = ['newest', 'oldest', 'best-r', 'worst-r'] as const;
export type JournalSort = (typeof JOURNAL_SORTS)[number];

/** Entries in a sort order; ties break by time, newest first, then id. */
export function sortEntries<T extends JournalEntryLike>(entries: readonly T[], sort: JournalSort): T[] {
  const byTime = (a: T, b: T) => b.openedAt - a.openedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
  const r = (entry: T) => entry.outcome.rMultiple;
  const sorted = [...entries];
  switch (sort) {
    case 'oldest':
      return sorted.sort((a, b) => -byTime(a, b));
    case 'best-r':
      return sorted.sort((a, b) => (r(b) ?? -Infinity) - (r(a) ?? -Infinity) || byTime(a, b));
    case 'worst-r':
      return sorted.sort((a, b) => (r(a) ?? Infinity) - (r(b) ?? Infinity) || byTime(a, b));
    default:
      return sorted.sort(byTime);
  }
}
