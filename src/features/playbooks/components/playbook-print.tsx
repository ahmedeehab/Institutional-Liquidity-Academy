'use client';

/**
 * A playbook laid out for paper or a PDF (Blueprint §18.5 print view): the version's rules, checklist, examples and
 * figures by source, or the draft. The browser's print dialog does the rest.
 */

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { Printer } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { formatInZone } from '@/lib/time';
import {
  useJournalEntries,
  usePlaybookProfile,
  usePlaybookRecord,
  usePlaybookVersions,
  useScans,
  useVersionStats,
} from '../hooks/use-playbooks';
import type { PlaybooksPageData } from '../types';
import { PlaybookChecklist, PlaybookExamples, PlaybookRules } from './playbook-document';
import { StatsBySource } from './stats-table';

export function PlaybookPrint({ data }: { data: PlaybooksPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  const wanted = params.get('version');
  const profile = usePlaybookProfile();
  const record = usePlaybookRecord(id, profile.profileId);
  const versions = usePlaybookVersions(id);
  const entries = useJournalEntries(profile.profileId);
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);
  const conceptTitle = useCallback((conceptId: string) => titles.get(conceptId) ?? conceptId, [titles]);
  const version =
    wanted === 'draft'
      ? null
      : (versions?.find((item) => String(item.version) === wanted) ??
        versions?.find((item) => item.id === record?.currentVersionId) ??
        null);
  const versionIds = useMemo(() => (version ? [version.id] : []), [version]);
  const scans = useScans(profile.profileId, versionIds);
  const shownVersions = useMemo(() => (version ? [version] : []), [version]);
  const stats = useVersionStats(shownVersions, entries, profile.timeZone);

  if (profile.status === 'no-profile' || !id || record === null)
    return (
      <EmptyState
        icon="playbooks"
        title="Nothing to print"
        description="Open a playbook and choose Print from its page."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  if (record === undefined || versions === undefined || entries === undefined)
    return <Skeleton className="h-96 w-full" />;
  const definition = version?.definition ?? record.draft;
  if (!definition)
    return (
      <EmptyState
        icon="playbooks"
        title="Nothing to print"
        description="This playbook has no saved version and no draft."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  const rows = version ? (stats?.[version.id] ?? []) : [];
  const scan = version ? (scans[version.id] ?? null) : null;

  return (
    <article
      className="flex flex-col gap-6 print:gap-4 print:text-black"
      aria-label={`${definition.meta.name}, for printing`}
    >
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Button type="button" onClick={() => window.print()}>
          <Printer aria-hidden />
          Print or save as PDF
        </Button>
        <p className="text-sm text-muted-foreground">Your browser’s print dialog can also save the page as a PDF.</p>
      </div>
      <header className="flex flex-col gap-1 border-b pb-4">
        <h1 className="text-2xl font-semibold">{definition.meta.name || record.name}</h1>
        <p className="text-sm text-muted-foreground">
          {version
            ? `Version ${version.version} of ${versions.length}, saved ${formatInZone(version.createdAt, profile.timeZone, 'd MMM yyyy')}`
            : 'Draft, not saved as a version'}
          {definition.meta.instruments.length > 0 ? ` · ${definition.meta.instruments.join(', ')}` : ''}
          {definition.meta.timeframes.length > 0 ? ` · ${definition.meta.timeframes.join(', ')}` : ''}
        </p>
        {definition.meta.conceptIds.length > 0 && (
          <p className="text-sm">Setups: {definition.meta.conceptIds.map(conceptTitle).join(', ')}</p>
        )}
        {definition.meta.description && (
          <p className="mt-2 text-sm whitespace-pre-line">{definition.meta.description}</p>
        )}
      </header>
      <section aria-label="Rules" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Rules</h2>
        <PlaybookRules definition={definition} conceptTitle={conceptTitle} />
      </section>
      <section aria-label="Checklist" className="flex break-before-page flex-col gap-3">
        <h2 className="text-lg font-semibold">Checklist</h2>
        <PlaybookChecklist definition={definition} />
      </section>
      <section aria-label="Examples" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Examples</h2>
        <PlaybookExamples
          definition={definition}
          conceptTitle={conceptTitle}
          entries={entries}
          timeZone={profile.timeZone}
        />
      </section>
      {version && (
        <section aria-label="Statistics" className="flex break-inside-avoid flex-col gap-3">
          <h2 className="text-lg font-semibold">Statistics</h2>
          <p className="text-xs text-muted-foreground">
            By source; scans are generated markets built around their setups, not live results.
          </p>
          <StatsBySource
            rows={rows}
            scan={scan}
            empty="No journal trade is linked to this version and it has not been scanned."
          />
        </section>
      )}
      {version?.changelog && (
        <section aria-label="Changes in this version" className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Changes in this version</h2>
          <p className="text-sm whitespace-pre-line">{version.changelog}</p>
        </section>
      )}
    </article>
  );
}
