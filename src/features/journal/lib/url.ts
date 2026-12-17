/**
 * The journal's filter in the URL (Blueprint §6.2): short names, comma-separated lists, dates as local days. The
 * same query opens the list, the calendar, the analytics and the print view on the same entries, and an insight links
 * to the entries behind it with one.
 */

import { LIQUIDITY_CLASSES, MARKET_CONDITIONS, type LiquidityClass, type MarketCondition } from '@/engines/core';
import { zonedWallToUtc } from '@/engines/core/zones';
import { JOURNAL_SESSIONS } from '@/engines/journal/derive';
import {
  EMPTY_JOURNAL_FILTER,
  JOURNAL_SORTS,
  OUTCOMES,
  type JournalFilter,
  type JournalSort,
} from '@/engines/journal/filter';
import { ENTRY_TIMINGS, JOURNAL_ENTRY_STATUSES, REVIEW_STATUSES, STOP_PLACEMENTS } from '@/engines/journal/types';
import { TRADE_KINDS, WINDOW_SIDES } from '@/engines/statistics/types';
import { queryList } from '@/lib/hooks/use-query-sync';
import { addDaysInZone, dayKey } from '@/lib/time';

export interface JournalQueryState {
  filter: JournalFilter;
  sort: JournalSort;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[\w.:-]{1,80}$/;

/** Midnight of a local day in a zone. */
export function startOfDay(date: string, timeZone: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return zonedWallToUtc(Date.UTC(year, month - 1, day), timeZone);
}

function freeList(params: URLSearchParams, name: string): string[] {
  const raw = params.get(name);
  if (!raw) return [];
  return [...new Set(raw.split(',').map((value) => value.trim()))].filter((value) => ID.test(value)).slice(0, 50);
}

/** The filter and sort a journal URL asks for; anything it cannot read is left unset. */
export function readJournalQuery(params: URLSearchParams, timeZone: string): JournalQueryState {
  const from = params.get('from');
  const to = params.get('to');
  const sort = params.get('sort');
  const text = params.get('q')?.slice(0, 200) ?? null;
  const filter: JournalFilter = {
    ...EMPTY_JOURNAL_FILTER,
    from: from && DATE.test(from) ? startOfDay(from, timeZone) : null,
    to: to && DATE.test(to) ? addDaysInZone(startOfDay(to, timeZone), 1, timeZone) - 1 : null,
    text: text?.trim() ? text : null,
    kinds: queryList(params, 'kind', TRADE_KINDS),
    instruments: freeList(params, 'instrument').map((value) => value.toUpperCase()),
    playbookIds: freeList(params, 'playbook'),
    sessions: queryList(params, 'session', JOURNAL_SESSIONS),
    classifications: queryList<LiquidityClass>(params, 'class', LIQUIDITY_CLASSES),
    conditions: queryList<MarketCondition>(params, 'condition', MARKET_CONDITIONS),
    directions: queryList(params, 'dir', ['long', 'short'] as const),
    tags: freeList(params, 'tag'),
    mistakes: freeList(params, 'mistake'),
    statuses: queryList(params, 'status', JOURNAL_ENTRY_STATUSES),
    reviewStatuses: queryList(params, 'review', REVIEW_STATUSES),
    outcomes: queryList(params, 'outcome', OUTCOMES),
    windows: queryList(params, 'window', WINDOW_SIDES),
    entryTimings: queryList(params, 'timing', ENTRY_TIMINGS),
    stopPlacements: queryList(params, 'stop', STOP_PLACEMENTS),
    playbookVersionIds: freeList(params, 'version'),
  };
  return {
    filter,
    sort: JOURNAL_SORTS.includes(sort as JournalSort) ? (sort as JournalSort) : 'newest',
  };
}

const list = (values: readonly string[]) => values.join(',');

/** The URL query of a filter and sort (empty values left out, so the default view has a clean URL). */
export function journalQuery(state: Partial<JournalQueryState>, timeZone: string): Record<string, string> {
  const filter = { ...EMPTY_JOURNAL_FILTER, ...state.filter };
  return {
    q: filter.text ?? '',
    from: filter.from === null ? '' : dayKey(filter.from, timeZone),
    to: filter.to === null ? '' : dayKey(filter.to, timeZone),
    kind: list(filter.kinds),
    instrument: list(filter.instruments),
    playbook: list(filter.playbookIds),
    session: list(filter.sessions),
    class: list(filter.classifications),
    condition: list(filter.conditions),
    dir: list(filter.directions),
    tag: list(filter.tags),
    mistake: list(filter.mistakes),
    status: list(filter.statuses),
    review: list(filter.reviewStatuses),
    outcome: list(filter.outcomes),
    window: list(filter.windows),
    timing: list(filter.entryTimings),
    stop: list(filter.stopPlacements),
    version: list(filter.playbookVersionIds),
    sort: state.sort && state.sort !== 'newest' ? state.sort : '',
  };
}

/** The query without empty values, for links. */
export function compactQuery(query: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(query).filter(([, value]) => value !== ''));
}
