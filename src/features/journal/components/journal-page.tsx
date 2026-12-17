'use client';

/**
 * The journal (Blueprint §5 JournalPage → JournalToolbar → JournalTable | JournalCalendar; §21 layouts): every entry
 * of the profile, filtered and sorted in memory, with the filter in the URL so a link (an insight's, say) opens the
 * same entries. Phones get cards, tablets a table, desktops a table with a detail drawer.
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BarChart3, ClipboardList, Download, ListFilter, Plus, Printer, Tags, Upload } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchField } from '@/components/common/search-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { href } from '@/config/route-utils';
import { dbErrorMessage, toDbError } from '@/db/errors';
import {
  activeFilterCount,
  EMPTY_JOURNAL_FILTER,
  JOURNAL_SORTS,
  matchesJournalFilter,
  sortEntries,
  type JournalSort,
} from '@/engines/journal/filter';
import { tagLabel } from '@/engines/journal/taxonomy';
import { useBreakpoint } from '@/lib/hooks/use-breakpoint';
import { useQuerySync } from '@/lib/hooks/use-query-sync';
import { useJournalEntries, useJournalProfile, usePlaybookVersions, useTaxonomy } from '../hooks/use-journal';
import { compactQuery, journalQuery, readJournalQuery, type JournalQueryState } from '../lib/url';
import { JOURNAL_VIEWS, type JournalPageData, type JournalView } from '../types';
import { JournalList } from './journal-list';

// What the first view does not show loads when it is first wanted: the filters, the drawer, the other tabs.
const loading = () => <Skeleton className="h-64 w-full rounded-xl" />;
const JournalFilters = dynamic(() => import('./journal-filters').then((module) => module.JournalFilters), {
  ssr: false,
});
const CustomTagsDialog = dynamic(() => import('./custom-tags-dialog').then((module) => module.CustomTagsDialog), {
  ssr: false,
});
const EntryDrawer = dynamic(() => import('./entry-drawer').then((module) => module.EntryDrawer), { ssr: false });
const JournalCalendar = dynamic(() => import('./journal-calendar').then((module) => module.JournalCalendar), {
  ssr: false,
  loading,
});
const JournalReviews = dynamic(() => import('./journal-reviews').then((module) => module.JournalReviews), {
  ssr: false,
  loading,
});

const SORT_LABELS: Record<JournalSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  'best-r': 'Best result',
  'worst-r': 'Worst result',
};

export function JournalPage({ data }: { data: JournalPageData }) {
  const profile = useJournalProfile();
  if (profile.status === 'no-profile')
    return (
      <div className="flex flex-col gap-6">
        <PageHeader icon="journal" title="Journal" />
        <EmptyState
          icon="journal"
          title="Create a profile to keep a journal"
          description="Your entries, screenshots and reviews are saved in your profile on this device."
          action={{ label: 'Create a profile', href: href('onboarding') }}
        />
      </div>
    );
  if (profile.status !== 'ready' || !profile.profileId)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <PageHeader icon="journal" title="Journal" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  return (
    <JournalContent key={profile.profileId} data={data} profileId={profile.profileId} timeZone={profile.timeZone} />
  );
}

function JournalContent({ data, profileId, timeZone }: { data: JournalPageData; profileId: string; timeZone: string }) {
  const breakpoint = useBreakpoint();
  const entries = useJournalEntries(profileId);
  const taxonomy = useTaxonomy(data, profileId);
  const versions = usePlaybookVersions(profileId);
  const [view, setView] = useState<JournalView>('entries');
  const [query, setQuery] = useState<JournalQueryState>({ filter: EMPTY_JOURNAL_FILTER, sort: 'newest' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The filter sheet stays mounted once opened, so it can animate closed.
  const [filtersMounted, setFiltersMounted] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);

  useQuerySync(
    {
      ...journalQuery(query, timeZone),
      view: view === 'entries' ? '' : view,
      entry: selectedId ?? '',
      month: month ?? '',
    },
    (params) => {
      setQuery(readJournalQuery(params, timeZone));
      const requested = params.get('view');
      if (JOURNAL_VIEWS.includes(requested as JournalView)) setView(requested as JournalView);
      const entry = params.get('entry');
      if (entry && /^[\w-]{1,80}$/.test(entry)) setSelectedId(entry);
      const wanted = params.get('month');
      if (wanted && /^\d{4}-\d{2}$/.test(wanted)) setMonth(wanted);
    },
  );

  const deferred = useDeferredValue(query);
  const filtered = useMemo(
    () =>
      sortEntries(
        (entries ?? []).filter((entry) => matchesJournalFilter(entry, deferred.filter, (id) => tagLabel(taxonomy, id))),
        deferred.sort,
      ),
    [entries, deferred, taxonomy],
  );
  const tagUsage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries ?? [])
      for (const id of new Set([...entry.tags, ...entry.mistakes, ...entry.psychology.emotions]))
        counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  }, [entries]);
  const instruments = useMemo(() => [...new Set((entries ?? []).map((entry) => entry.instrument))].sort(), [entries]);
  const active = activeFilterCount(query.filter);
  const selected = selectedId ? ((entries ?? []).find((entry) => entry.id === selectedId) ?? null) : null;
  const versionLabel = (id: string) => versions.find((version) => version.id === id)?.label ?? 'Playbook version';
  const conceptTitle = (id: string) => data.concepts.find((concept) => concept.id === id)?.title ?? id;
  const linkQuery = compactQuery(journalQuery(query, timeZone));

  const exportAs = async (format: 'csv' | 'json' | 'json-screenshots') => {
    try {
      const { downloadCsv, downloadJson } = await import('../lib/export');
      if (format === 'csv') downloadCsv(filtered, { timeZone, taxonomy, versionLabel });
      else await downloadJson(filtered, { timeZone, screenshots: format === 'json-screenshots' });
      toast.success(
        `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} exported as ${format === 'csv' ? 'CSV' : 'JSON'}`,
      );
    } catch (cause) {
      toast.error(dbErrorMessage(toDbError(cause).code));
    }
  };

  const header = (
    <PageHeader
      icon="journal"
      title="Journal"
      description="Every trade and idea with its liquidity context, plan, psychology and review."
      actions={
        <>
          <Button asChild>
            <Link href={href('journalEntry', undefined, { id: 'new' })}>
              <Plus aria-hidden />
              New entry
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={href('journalImport')}>
              <Upload aria-hidden />
              Import
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={href('journalAnalytics', undefined, linkQuery)}>
              <BarChart3 aria-hidden />
              Analytics
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={href('playbooks')}>
              <ClipboardList aria-hidden />
              Playbooks
            </Link>
          </Button>
        </>
      }
    />
  );

  if (entries === undefined)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {header}
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );

  if (entries.length === 0)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState
          icon="journal"
          title="Your journal is empty"
          description="Log a trade or an idea, import your platform’s trade history, or journal the trades you take in the simulator from its debrief."
          action={{ label: 'Log your first trade', href: href('journalEntry', undefined, { id: 'new' }) }}
        >
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={href('journalImport')}>Import a trade history</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={href('simulator')}>Trade in the simulator</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={href('journalReview')}>Review today</Link>
            </Button>
          </div>
        </EmptyState>
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="flex flex-col gap-3" role="search" aria-label="Find entries">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            value={query.filter.text ?? ''}
            onChange={(text) =>
              setQuery((current) => ({ ...current, filter: { ...current.filter, text: text || null } }))
            }
            placeholder="Search notes, reviews, tags…"
            label="Search the journal"
            className="min-w-48"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFiltersMounted(true);
              setFiltersOpen(true);
            }}
            aria-haspopup="dialog"
          >
            <ListFilter aria-hidden />
            Filters
            {active > 0 && (
              <Badge variant="default" className="ml-1 h-5 px-1.5">
                {active}
              </Badge>
            )}
          </Button>
          <Select
            value={query.sort}
            onValueChange={(sort) => setQuery((current) => ({ ...current, sort: sort as JournalSort }))}
          >
            <SelectTrigger className="w-40" aria-label="Sort entries">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JOURNAL_SORTS.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {SORT_LABELS[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" onClick={() => setTagsOpen(true)} aria-haspopup="dialog">
            <Tags aria-hidden />
            Tags
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline">
                <Download aria-hidden />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} shown
              </DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => void exportAs('csv')}>CSV for spreadsheets</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void exportAs('json')}>JSON</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void exportAs('json-screenshots')}>
                JSON with screenshots
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={href('journalPrint', undefined, linkQuery)}>
                  <Printer aria-hidden />
                  Print view
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {filtered.length === entries.length
            ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`
            : `${filtered.length} of ${entries.length} entries`}
          {active > 0 && (
            <>
              {' · '}
              <button
                type="button"
                className="text-primary underline-offset-2 hover:underline"
                onClick={() =>
                  setQuery((current) => ({
                    ...current,
                    filter: { ...EMPTY_JOURNAL_FILTER, text: current.filter.text },
                  }))
                }
              >
                Clear filters
              </button>
            </>
          )}
        </p>
      </div>

      <Tabs value={view} onValueChange={(value) => setView(value as JournalView)}>
        <TabsList>
          <TabsTrigger value="entries">Entries</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="reviews">Reviews</TabsTrigger>
        </TabsList>
        <TabsContent value="entries" className="mt-4">
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              No entry matches. Change the search or clear the filters.
            </p>
          ) : (
            <JournalList
              entries={filtered}
              taxonomy={taxonomy}
              timeZone={timeZone}
              layout={breakpoint === 'mobile' ? 'cards' : 'table'}
              selectedId={selectedId}
              onSelect={breakpoint === 'desktop' ? (entry) => setSelectedId(entry.id) : undefined}
            />
          )}
        </TabsContent>
        <TabsContent value="calendar" className="mt-4">
          <JournalCalendar entries={filtered} timeZone={timeZone} month={month} onMonthChange={setMonth} />
        </TabsContent>
        <TabsContent value="reviews" className="mt-4">
          <JournalReviews profileId={profileId} entries={entries} timeZone={timeZone} />
        </TabsContent>
      </Tabs>

      {filtersMounted && (
        <JournalFilters
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          filter={query.filter}
          onChange={(filter) => setQuery((current) => ({ ...current, filter }))}
          matching={filtered.length}
          instruments={instruments}
          taxonomy={taxonomy}
          versions={versions}
          timeZone={timeZone}
        />
      )}

      {tagsOpen && (
        <CustomTagsDialog
          open={tagsOpen}
          onOpenChange={setTagsOpen}
          profileId={profileId}
          taxonomy={taxonomy}
          usage={tagUsage}
        />
      )}

      {breakpoint === 'desktop' && selected !== null && (
        <EntryDrawer
          entry={selected}
          profileId={profileId}
          taxonomy={taxonomy}
          timeZone={timeZone}
          versionLabel={versionLabel}
          conceptTitle={conceptTitle}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
