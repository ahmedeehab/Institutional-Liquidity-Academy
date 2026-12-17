'use client';

/**
 * Journal statistics: how much is logged and reviewed, the closed trades' result in R, the checklist kept, the
 * commonest mistakes and the net R by month. The journal's analytics page breaks the trades down further.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import { TRADE_KIND_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { SYSTEM_TAGS } from '@/engines/journal/taxonomy';
import { journalStats } from '@/engines/progress/journal';
import type { TradeKind } from '@/engines/statistics/types';
import { formatProbability, formatR } from '@/lib/format';
import type { ProgressModel } from '../types';
import { BarList } from './charts';
import { EmptyNote, Figure, Section } from './parts';

const MISTAKE_LABELS = new Map(SYSTEM_TAGS.mistake.map((tag) => [tag.id, tag.label]));
/** A mistake's label: the shipped tags by name, the trader's own by their id in words. */
const words = (tag: string) => MISTAKE_LABELS.get(tag) ?? tag.replace(/[-_]+/g, ' ');

export function JournalView({ model }: { model: ProgressModel }) {
  const stats = useMemo(
    () => journalStats(model.loaded.sources.journal, model.loaded.sources.reviewNotes, model.zone),
    [model],
  );
  if (stats.entries === 0)
    return (
      <EmptyNote>
        The journal is empty.{' '}
        <Link
          href={href('journalEntry', undefined, { id: 'new' })}
          className="text-primary underline-offset-2 hover:underline"
        >
          Log a trade
        </Link>{' '}
        or journal your simulator trades from a session’s debrief.
      </EmptyNote>
    );
  const maxMonth = Math.max(...stats.rByMonth.map((month) => Math.abs(month.netR)), 1);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="Entries"
          value={String(stats.entries)}
          caption={Object.entries(stats.byKind)
            .map(([kind, count]) => `${count} ${(TRADE_KIND_LABELS[kind as TradeKind] ?? kind).toLowerCase()}`)
            .join(' · ')}
        />
        <Figure
          label="Closed trades"
          value={String(stats.closed)}
          caption={
            stats.winRate ? `${formatProbability(stats.winRate.rate)} won · ${stats.wins} of ${stats.closed}` : null
          }
        />
        <Figure
          label="Expectancy"
          value={stats.expectancyR === null ? '–' : formatR(stats.expectancyR)}
          caption={`Net ${formatR(stats.netR)}`}
        />
        <Figure
          label="Reviewed"
          value={String(stats.reviewed)}
          caption={`${stats.flagged} flagged · ${stats.unreviewed} closed and not reviewed`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Figure
          label="Checklist kept"
          value={stats.checklist === null ? '–' : `${stats.checklist}%`}
          caption="Mean share ticked, where a checklist was filled in"
        />
        <Figure label="With a playbook" value={String(stats.withPlaybook)} caption="Entries planned by a playbook" />
        <Figure
          label="Reviews written"
          value={String(stats.reviewsWritten)}
          caption={`Daily and weekly · ${stats.journalDays} days journaled`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          id="mistakes-heading"
          title="Commonest mistakes"
          description="Tagged on closed trades, with what they cost."
        >
          {stats.topMistakes.length === 0 ? (
            <EmptyNote>No mistakes tagged yet.</EmptyNote>
          ) : (
            <BarList
              label="Mistakes by count"
              rows={stats.topMistakes.map((mistake) => ({
                key: mistake.tag,
                label: words(mistake.tag),
                share: mistake.count / stats.topMistakes[0]!.count,
                value: String(mistake.count),
                caption: formatR(mistake.netR),
                tone: 'bg-bear/70',
              }))}
            />
          )}
        </Section>
        <Section
          id="months-heading"
          title="Net R by month"
          action={{ label: 'Journal analytics', href: href('journalAnalytics') }}
        >
          {stats.rByMonth.length === 0 ? (
            <EmptyNote>No closed trades with a result in R yet.</EmptyNote>
          ) : (
            <BarList
              label="Net R by month"
              rows={stats.rByMonth.map((month) => ({
                key: month.month,
                label: month.month,
                share: Math.abs(month.netR) / maxMonth,
                value: formatR(month.netR),
                caption: `${month.trades} ${month.trades === 1 ? 'trade' : 'trades'}`,
                tone: month.netR >= 0 ? 'bg-bull' : 'bg-bear',
              }))}
            />
          )}
        </Section>
      </div>
    </div>
  );
}
