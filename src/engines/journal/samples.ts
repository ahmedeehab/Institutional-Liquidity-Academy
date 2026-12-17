/**
 * Journal entries as statistics samples: closed trades with a result in R, each with the dimensions the breakdowns
 * group by and the facts the insights compare. Weekday, hour and calendar day are read in the trader's display time
 * zone; sessions by the New York clock.
 */

import type { UtcMs } from '../core';
import { zoneOffsetAt } from '../core/zones';
import type { BreakdownDimension, TradeFacts, TradeSample } from '../statistics/types';
import { outcomeOf } from '../statistics/summary';
import { inWindowOf, sessionOf } from './derive';
import type { JournalEntryLike } from './types';

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Local calendar fields of an instant in a zone. */
export function zonedParts(time: UtcMs, timeZone: string): { date: string; weekday: number; hour: number } {
  const local = time + zoneOffsetAt(time, timeZone);
  const day = Math.floor(local / DAY);
  const date = new Date(day * DAY).toISOString().slice(0, 10);
  // 1 January 1970 was a Thursday; ISO weekdays run Monday 1 to Sunday 7.
  const weekday = ((((day + 3) % 7) + 7) % 7) + 1;
  const hour = Math.floor((local - day * DAY) / HOUR);
  return { date, weekday, hour };
}

/** The share of a checklist met, 0–100; null for an empty checklist. */
export function checklistCompliance(checklist: Record<string, boolean>): number | null {
  const values = Object.values(checklist);
  if (values.length === 0) return null;
  return Math.round((values.filter(Boolean).length / values.length) * 100);
}

export function factsOf(entry: JournalEntryLike): TradeFacts {
  const r = entry.outcome.rMultiple;
  const reason = entry.outcome.exitReason;
  const processScore = entry.source.type === 'simulator' ? entry.source.processScore : null;
  return {
    inWindow: inWindowOf(entry),
    entryTiming: entry.context.entryTiming,
    stopPlacement: entry.context.stopPlacement,
    stoppedOut: reason !== null ? reason === 'stop-loss' : r !== null && r <= -0.9,
    compliance: checklistCompliance(entry.plan.checklist) ?? processScore,
    playbookVersionId: entry.plan.playbookVersionId,
  };
}

/** Whether an entry has a result to count: closed, with R. */
export function isCountable(entry: JournalEntryLike): boolean {
  return entry.status === 'closed' && entry.outcome.rMultiple !== null && entry.closedAt !== null;
}

/** A closed entry with R as a statistics sample; null for any other. */
export function sampleOf(entry: JournalEntryLike, timeZone: string): TradeSample | null {
  if (!isCountable(entry)) return null;
  const r = entry.outcome.rMultiple!;
  const opened = zonedParts(entry.openedAt, timeZone);
  const dimensions: TradeSample['dimensions'] = {
    session: sessionOf(entry),
    instrument: entry.instrument,
    direction: entry.direction,
    weekday: String(opened.weekday),
    hour: String(opened.hour).padStart(2, '0'),
  };
  const set = (dimension: BreakdownDimension, value: string | readonly string[] | null | undefined) => {
    if (value !== null && value !== undefined && value.length > 0) dimensions[dimension] = value;
  };
  set('playbook-version', entry.plan.playbookVersionId);
  set('classification', entry.classification ?? entry.context.triggerClassification);
  set('condition', entry.context.conditions);
  set('archetype', entry.scenario?.archetype);
  const facts = factsOf(entry);
  return {
    id: entry.id,
    kind: entry.kind,
    openedAt: entry.openedAt,
    closedAt: entry.closedAt!,
    direction: entry.direction,
    rMultiple: r,
    netPnl: entry.outcome.netPnl ?? 0,
    win: outcomeOf(r) === 'win',
    dimensions,
    mistakes: entry.mistakes,
    processScore: facts.compliance,
    facts,
  };
}

/** The countable entries as samples, in closing order. */
export function samplesOf(entries: readonly JournalEntryLike[], timeZone: string): TradeSample[] {
  const samples: TradeSample[] = [];
  for (const entry of entries) {
    const sample = sampleOf(entry, timeZone);
    if (sample) samples.push(sample);
  }
  return samples.sort((a, b) => a.closedAt - b.closedAt);
}
