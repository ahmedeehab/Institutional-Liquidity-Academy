'use client';

/**
 * The print view (Blueprint §15.1 export): the filtered entries laid out for paper or a PDF, one after another, each
 * kept on a page where it fits, with the period's figures first. The browser's print dialog does the rest.
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { EMPTY_JOURNAL_FILTER, matchesJournalFilter, sortEntries } from '@/engines/journal/filter';
import { samplesOf } from '@/engines/journal/samples';
import { tagLabel } from '@/engines/journal/taxonomy';
import { summarize } from '@/engines/statistics/summary';
import { MIN_SAMPLE } from '@/engines/statistics/analytics';
import { formatPercent, formatR } from '@/lib/format';
import { useNow } from '@/lib/hooks/use-now';
import { useQuerySync } from '@/lib/hooks/use-query-sync';
import { formatInZone } from '@/lib/time';
import { useJournalEntries, useJournalProfile, usePlaybookVersions, useTaxonomy } from '../hooks/use-journal';
import { compactQuery, journalQuery, readJournalQuery, type JournalQueryState } from '../lib/url';
import type { JournalPageData } from '../types';
import { EntrySummary } from './entry-summary';

/** Entries per print; a larger journal is printed in parts by date. */
export const MAX_PRINT = 200;

export function JournalPrint({ data }: { data: JournalPageData }) {
  const profile = useJournalProfile();
  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="journal"
        title="Create a profile to keep a journal"
        description="There is nothing to print yet."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (profile.status !== 'ready' || !profile.profileId) return <Skeleton className="h-96 w-full" />;
  return <PrintContent data={data} profileId={profile.profileId} timeZone={profile.timeZone} />;
}

function PrintContent({ data, profileId, timeZone }: { data: JournalPageData; profileId: string; timeZone: string }) {
  const entries = useJournalEntries(profileId);
  const taxonomy = useTaxonomy(data, profileId);
  const versions = usePlaybookVersions(profileId);
  const [query, setQuery] = useState<JournalQueryState>({ filter: EMPTY_JOURNAL_FILTER, sort: 'oldest' });
  const [pictures, setPictures] = useState(true);
  const now = useNow();
  useQuerySync(journalQuery(query, timeZone), (params) => {
    const read = readJournalQuery(params, timeZone);
    setQuery({ ...read, sort: params.get('sort') ? read.sort : 'oldest' });
  });
  const filtered = useMemo(
    () =>
      sortEntries(
        (entries ?? []).filter((entry) => matchesJournalFilter(entry, query.filter, (id) => tagLabel(taxonomy, id))),
        query.sort,
      ),
    [entries, query, taxonomy],
  );
  const shown = filtered.slice(0, MAX_PRINT);
  const samples = useMemo(() => samplesOf(filtered, timeZone), [filtered, timeZone]);
  const summary = summarize(samples);
  const versionLabel = (id: string) => versions.find((version) => version.id === id)?.label ?? 'Playbook version';
  const conceptTitle = (id: string) => data.concepts.find((concept) => concept.id === id)?.title ?? id;
  const first = filtered.reduce((min, entry) => Math.min(min, entry.openedAt), Infinity);
  const last = filtered.reduce((max, entry) => Math.max(max, entry.openedAt), -Infinity);

  if (entries === undefined) return <Skeleton className="h-96 w-full" />;
  return (
    <div className="flex flex-col gap-6 print:gap-4 print:text-black">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Button type="button" onClick={() => window.print()} disabled={shown.length === 0}>
          <Printer aria-hidden />
          Print or save as PDF
        </Button>
        <Button asChild variant="outline">
          <Link href={href('journal', undefined, compactQuery(journalQuery(query, timeZone)))}>
            Back to the journal
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <Checkbox id="print-pictures" checked={pictures} onCheckedChange={(value) => setPictures(value === true)} />
          <Label htmlFor="print-pictures" className="text-sm font-normal">
            Include screenshots
          </Label>
        </div>
      </div>

      <header className="flex flex-col gap-1 border-b pb-4">
        <h2 className="text-2xl font-semibold">Trading journal</h2>
        <p className="text-sm text-muted-foreground">
          {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
          {filtered.length > 0 &&
            `, ${formatInZone(first, timeZone, 'd MMM yyyy')} to ${formatInZone(last, timeZone, 'd MMM yyyy')}`}
          {' · '}printed {formatInZone(now, timeZone, 'd MMM yyyy HH:mm')} ({timeZone})
        </p>
        {summary.n > 0 && (
          <p className="text-sm">
            {summary.n} closed {summary.n === 1 ? 'trade' : 'trades'} · net{' '}
            {formatR(samples.reduce((sum, sample) => sum + sample.rMultiple, 0))} · expectancy{' '}
            {formatR(summary.expectancyR)}
            {summary.n >= MIN_SAMPLE && ` · win rate ${formatPercent(summary.winRate.rate * 100, 0)}`}
          </p>
        )}
        {filtered.length > MAX_PRINT && (
          <p className="text-sm text-warning print:hidden">
            The first {MAX_PRINT} entries are shown. Narrow the dates in the journal’s filters to print the rest.
          </p>
        )}
      </header>

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">No entries match the filter.</p>
      ) : (
        <ol className="flex flex-col gap-8 print:gap-6">
          {shown.map((entry) => (
            <li key={entry.id} className="break-inside-avoid border-b pb-6 last:border-b-0">
              <EntrySummary
                entry={pictures ? entry : { ...entry, attachmentIds: [] }}
                taxonomy={taxonomy}
                timeZone={timeZone}
                versionLabel={versionLabel}
                conceptTitle={conceptTitle}
                print
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
