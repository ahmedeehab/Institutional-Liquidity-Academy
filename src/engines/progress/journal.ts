/**
 * Journal statistics for the progress pages: how much is logged and reviewed, the result in R of closed trades, the
 * checklist kept, the commonest mistakes and the net R by month. The journal's own analytics go deeper; this is the
 * summary that sits beside the other sources.
 */

import type { JournalEntryLike } from '../journal/types';
import { checklistCompliance, samplesOf } from '../journal/samples';
import { summarize } from '../statistics/summary';
import { dayOf, monthOf } from './dates';
import type { ReviewNoteInput } from './inputs';
import type { JournalStats } from './types';

const MONTHS_SHOWN = 12;
const MISTAKES_SHOWN = 5;

export function journalStats(
  entries: readonly JournalEntryLike[],
  reviewNotes: readonly ReviewNoteInput[],
  zone: string,
): JournalStats {
  const samples = samplesOf(entries, zone);
  const summary = summarize(samples);
  const byKind: Record<string, number> = {};
  const days = new Set<string>();
  let reviewed = 0;
  let flagged = 0;
  let unreviewed = 0;
  let checklistSum = 0;
  let checklistCount = 0;
  let withPlaybook = 0;
  for (const entry of entries) {
    byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1;
    days.add(dayOf(entry.openedAt, zone));
    if (entry.review.status === 'reviewed') reviewed++;
    else if (entry.review.status === 'flagged') flagged++;
    else if (entry.status === 'closed') unreviewed++;
    const compliance = checklistCompliance(entry.plan.checklist);
    if (compliance !== null) {
      checklistSum += compliance;
      checklistCount++;
    }
    if (entry.plan.playbookVersionId) withPlaybook++;
  }
  const mistakes = new Map<string, { count: number; netR: number }>();
  const months = new Map<string, { netR: number; trades: number }>();
  let netR = 0;
  for (const sample of samples) {
    netR += sample.rMultiple;
    for (const tag of sample.mistakes) {
      const cell = mistakes.get(tag) ?? { count: 0, netR: 0 };
      cell.count++;
      cell.netR += sample.rMultiple;
      mistakes.set(tag, cell);
    }
    const month = monthOf(dayOf(sample.closedAt, zone));
    const cell = months.get(month) ?? { netR: 0, trades: 0 };
    cell.netR += sample.rMultiple;
    cell.trades++;
    months.set(month, cell);
  }
  return {
    entries: entries.length,
    byKind,
    closed: samples.length,
    wins: summary.wins,
    winRate: samples.length > 0 ? summary.winRate : null,
    expectancyR: samples.length > 0 ? summary.expectancyR : null,
    netR,
    reviewed,
    flagged,
    unreviewed,
    checklist: checklistCount > 0 ? Math.round(checklistSum / checklistCount) : null,
    withPlaybook,
    reviewsWritten: reviewNotes.length,
    topMistakes: [...mistakes.entries()]
      .map(([tag, cell]) => ({ tag, ...cell }))
      .sort((a, b) => b.count - a.count || a.netR - b.netR)
      .slice(0, MISTAKES_SHOWN),
    journalDays: days.size,
    rByMonth: [...months.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-MONTHS_SHOWN)
      .map(([month, cell]) => ({ month, ...cell })),
  };
}
