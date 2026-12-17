'use client';

/**
 * A playbook's page (Blueprint §18.5–18.6): one version's rules in words, its checklist and examples, its figures by
 * source (live, backtest and simulator trades from the journal, and scans of generated markets, never mixed), the
 * scanner, every version with its changelog, and the playbook's lifecycle: edit, export, print, duplicate, archive,
 * delete.
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Copy, Download, MoreHorizontal, Pencil, Printer, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { StatTile } from '@/components/common/stat-tile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/feedback';
import { Skeleton } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CONDITION_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { dbErrorMessage, toDbError } from '@/db/errors';
import type { PlaybookRecord, PlaybookVersionRecord } from '@/db/records';
import type { MarketCondition } from '@/engines/core';
import type { PlaybookExampleRef, ScanSummary, StatSource, VersionStats } from '@/engines/playbook/types';
import { formatPercent, formatR } from '@/lib/format';
import { addPlaybookExample } from '@/lib/playbook-examples';
import { formatInZone } from '@/lib/time';
import {
  useJournalEntries,
  usePlaybookProfile,
  usePlaybookRecord,
  usePlaybookVersions,
  useScans,
  useVersionStats,
} from '../hooks/use-playbooks';
import { exportPlaybook } from '../lib/exchange';
import { saveScan } from '../lib/scans';
import { deletePlaybook, duplicatePlaybook, setArchived } from '../lib/storage';
import type { PlaybooksPageData } from '../types';
import { PlaybookChecklist, PlaybookExamples, PlaybookRules } from './playbook-document';
import { rateText, SOURCE_LABELS, StatsBySource } from './stats-table';

const ScanPanel = dynamic(() => import('./scan-panel').then((module) => module.ScanPanel), {
  ssr: false,
  loading: () => <Skeleton className="h-32 w-full rounded-lg" />,
});

export function PlaybookViewRoute({ data }: { data: PlaybooksPageData }) {
  const params = useSearchParams();
  const id = params.get('id');
  if (!id)
    return (
      <EmptyState
        icon="playbooks"
        page
        title="No playbook chosen"
        description="Open a playbook from your list."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  return <ViewLoader key={id} id={id} version={params.get('version')} data={data} />;
}

function ViewLoader({ id, version, data }: { id: string; version: string | null; data: PlaybooksPageData }) {
  const profile = usePlaybookProfile();
  const record = usePlaybookRecord(id, profile.profileId);
  const versions = usePlaybookVersions(id);
  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="playbooks"
        title="Create a profile to build playbooks"
        description="Playbooks are saved in your profile on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (record === null)
    return (
      <EmptyState
        icon="playbooks"
        page
        title="This playbook is not in your list"
        description="It may have been deleted, or it belongs to another profile."
        action={{ label: 'Your playbooks', href: href('playbooks') }}
      />
    );
  if (record === undefined || versions === undefined || !profile.profileId)
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  if (versions.length === 0)
    return (
      <EmptyState
        icon="playbooks"
        title={`${record.name} has no version yet`}
        description="A playbook gets its page once a version is saved: open the builder, fix any errors and save version 1."
        action={{ label: 'Open the builder', href: href('playbookEdit', undefined, { id: record.id }) }}
      />
    );
  const wanted = version ? versions.find((item) => String(item.version) === version) : undefined;
  const shown =
    wanted ?? versions.find((item) => item.id === record.currentVersionId) ?? versions[versions.length - 1]!;
  return (
    <PlaybookView
      record={record}
      versions={versions}
      shown={shown}
      missingVersion={version !== null && !wanted ? version : null}
      data={data}
      profileId={profile.profileId}
      timeZone={profile.timeZone}
    />
  );
}

function PlaybookView({
  record,
  versions,
  shown,
  missingVersion,
  data,
  profileId,
  timeZone,
}: {
  record: PlaybookRecord;
  versions: PlaybookVersionRecord[];
  shown: PlaybookVersionRecord;
  missingVersion: string | null;
  data: PlaybooksPageData;
  profileId: string;
  timeZone: string;
}) {
  const router = useRouter();
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);
  const conceptTitle = useCallback((id: string) => titles.get(id) ?? id, [titles]);
  const entries = useJournalEntries(profileId);
  const versionIds = useMemo(() => versions.map((version) => version.id), [versions]);
  const scans = useScans(profileId, versionIds);
  const definition = shown.definition;
  const isCurrent = shown.id === record.currentVersionId;
  const [deleting, setDeleting] = useState(false);

  const loadedStats = useVersionStats(versions, entries, timeZone);
  const stats = loadedStats ?? {};
  const rows = stats[shown.id] ?? [];
  const scan = scans[shown.id] ?? null;
  const linked = (entries ?? []).filter((entry) => entry.plan.playbookVersionId === shown.id);
  const live = rows.find((row) => row.source === 'live');
  const headline = live ?? rows[0];

  const addExample = (example: PlaybookExampleRef) => addPlaybookExample(record.id, example);

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        icon="playbooks"
        eyebrow={`Playbook · version ${shown.version}${isCurrent ? '' : ` of ${record.currentVersion}`}${record.status === 'archived' ? ' · archived' : ''}`}
        title={definition.meta.name || record.name}
        description={definition.meta.description || 'No description yet.'}
        actions={
          <>
            <Button asChild size="sm">
              <Link href={href('playbookEdit', undefined, { id: record.id })}>
                <Pencil aria-hidden />
                Edit
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={href('playbookPrint', undefined, { id: record.id, version: String(shown.version) })}>
                <Printer aria-hidden />
                Print
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="icon-sm" aria-label="More actions">
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() => {
                    exportPlaybook(record, versions);
                    toast.success('Playbook exported', { description: 'Every version and the draft, as JSON.' });
                  }}
                >
                  <Download aria-hidden />
                  Export as JSON
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={async () => {
                    try {
                      const copy = await duplicatePlaybook(record);
                      toast.success('A copy was added to your playbooks');
                      router.push(href('playbookEdit', undefined, { id: copy.id }));
                    } catch (cause) {
                      toast.error(dbErrorMessage(toDbError(cause).code));
                    }
                  }}
                >
                  <Copy aria-hidden />
                  Duplicate
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={async () => {
                    try {
                      await setArchived(record, record.status !== 'archived');
                      toast.success(record.status === 'archived' ? 'Playbook restored' : 'Playbook archived');
                    } catch (cause) {
                      toast.error(dbErrorMessage(toDbError(cause).code));
                    }
                  }}
                >
                  {record.status === 'archived' ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                  {record.status === 'archived' ? 'Restore from the archive' : 'Archive'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                  <Trash2 aria-hidden />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${record.name}?`}
        description="The playbook leaves your list. Journal entries linked to its versions keep their link and label; backups made before keep it all."
        confirmLabel="Delete playbook"
        destructive
        requireTyping={null}
        onConfirm={async () => {
          await deletePlaybook(record);
          toast.success('Playbook deleted');
          router.push(href('playbooks'));
        }}
      />

      {missingVersion && (
        <Alert>
          <AlertTitle>There is no version {missingVersion}</AlertTitle>
          <AlertDescription>Showing version {shown.version} instead.</AlertDescription>
        </Alert>
      )}
      {!isCurrent && (
        <Alert>
          <AlertTitle>An older version</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            Version {record.currentVersion} is the current one.
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link href={href('playbookView', undefined, { id: record.id })}>Show the current version</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {record.draft && isCurrent && (
        <Alert>
          <AlertTitle>Unsaved changes in the builder</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            The page shows version {shown.version}; the draft is not part of it until it is saved as a version.
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link href={href('playbookEdit', undefined, { id: record.id })}>Open the draft</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {versions.length > 1 && (
          <Select
            value={String(shown.version)}
            onValueChange={(value) =>
              router.replace(
                href('playbookView', undefined, {
                  id: record.id,
                  version: Number(value) === record.currentVersion ? undefined : value,
                }),
                { scroll: false },
              )
            }
          >
            <SelectTrigger className="h-8 w-44" aria-label="Version shown">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...versions].reverse().map((version) => (
                <SelectItem key={version.id} value={String(version.version)}>
                  Version {version.version}
                  {version.id === record.currentVersionId ? ' (current)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {definition.meta.instruments.map((symbol) => (
          <Badge key={symbol} variant="outline">
            {symbol}
          </Badge>
        ))}
        {definition.meta.timeframes.map((timeframe) => (
          <Badge key={timeframe} variant="muted">
            {timeframe}
          </Badge>
        ))}
        {definition.meta.conceptIds.map((conceptId) => (
          <Badge key={conceptId} variant="secondary">
            {conceptTitle(conceptId)}
          </Badge>
        ))}
        {definition.meta.tags.map((tag) => (
          <Badge key={tag} variant="muted">
            #{tag}
          </Badge>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Journal trades"
          value={String(rows.reduce((sum, row) => sum + row.n, 0))}
          caption={`${linked.length} linked ${linked.length === 1 ? 'entry' : 'entries'}`}
          tone="neutral"
        />
        <StatTile
          label={headline ? `${SOURCE_LABELS[headline.source]} expectancy` : 'Expectancy'}
          value={headline ? formatR(headline.expectancyR) : '—'}
          caption={headline ? `n = ${headline.n}` : 'No closed trade yet'}
          tone={
            !headline || headline.expectancyR === null ? 'neutral' : headline.expectancyR >= 0 ? 'positive' : 'negative'
          }
        />
        <StatTile
          label="Checklist followed"
          value={
            headline?.checklist !== null && headline?.checklist !== undefined
              ? formatPercent(headline.checklist, 0)
              : '—'
          }
          caption={headline ? SOURCE_LABELS[headline.source] : null}
          tone="neutral"
        />
        <StatTile
          label="Scan expectancy"
          value={scan ? formatR(scan.stats.expectancyR) : '—'}
          caption={scan ? `${scan.stats.n} trades · baseline ${formatR(scan.baseline.expectancyR)}` : 'Not scanned yet'}
          tone="neutral"
        />
      </div>

      <Section id="rules" title="Rules">
        <PlaybookRules definition={definition} conceptTitle={conceptTitle} />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="checklist" title="Checklist">
          <PlaybookChecklist definition={definition} />
        </Section>
        <Section id="examples" title="Examples">
          <PlaybookExamples
            definition={definition}
            conceptTitle={conceptTitle}
            entries={entries ?? []}
            timeZone={timeZone}
          />
        </Section>
      </div>

      <Section
        id="statistics"
        title="Statistics"
        description="Each source on its own row: trades on generated markets or in the simulator are not live results. Rates show from ten closed trades."
      >
        <StatsBySource rows={rows} scan={scan} />
        <Breakdown rows={rows} />
        {versions.length > 1 && (
          <VersionComparison
            versions={versions}
            stats={stats}
            scans={scans}
            current={record.currentVersionId}
            timeZone={timeZone}
          />
        )}
      </Section>

      <Section
        id="scan"
        title="Scan"
        description="Plays this version on generated markets of its setups, and keeps the latest scan of each version."
      >
        <ScanPanel
          definition={definition}
          versionId={shown.id}
          data={data}
          timeZone={timeZone}
          stored={scan}
          onFinished={async (summary: ScanSummary) => {
            try {
              await saveScan(profileId, summary);
            } catch (cause) {
              toast.error(`The scan was not kept: ${dbErrorMessage(toDbError(cause).code)}`);
            }
          }}
          onAddExample={addExample}
          existingExamples={record.draft?.examples ?? definition.examples}
        />
      </Section>

      <Section id="versions" title="Versions">
        <ol className="flex flex-col gap-2">
          {[...versions].reverse().map((version) => (
            <li key={version.id} className="flex flex-col gap-1 rounded-lg border p-3">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <Link
                  href={href('playbookView', undefined, {
                    id: record.id,
                    version: version.id === record.currentVersionId ? undefined : String(version.version),
                  })}
                  className="underline-offset-4 hover:underline"
                >
                  Version {version.version}
                </Link>
                {version.id === record.currentVersionId && <Badge>Current</Badge>}
                {version.id === shown.id && <Badge variant="outline">Shown</Badge>}
                <span className="text-xs font-normal text-muted-foreground">
                  {formatInZone(version.createdAt, timeZone, 'd MMM yyyy, HH:mm')}
                </span>
              </span>
              {version.changelog && (
                <p className="text-sm whitespace-pre-line text-muted-foreground">{version.changelog}</p>
              )}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-24 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="text-base font-semibold">
          {title}
        </h2>
        {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Breakdown({ rows }: { rows: readonly VersionStats[] }) {
  const [source, setSource] = useState<StatSource | null>(null);
  const chosen = rows.find((row) => row.source === source) ?? rows[0];
  if (!chosen || chosen.n === 0) return null;
  const conditions = Object.entries(chosen.byCondition) as [
    MarketCondition,
    { n: number; winRate: { rate: number } | null },
  ][];
  const sessions = Object.entries(chosen.bySession);
  if (conditions.length === 0 && sessions.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">By condition and session</h3>
        {rows.length > 1 && (
          <Select value={chosen.source} onValueChange={(value) => setSource(value as StatSource)}>
            <SelectTrigger className="h-8 w-40" aria-label="Source of the breakdown">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {rows.map((row) => (
                <SelectItem key={row.source} value={row.source}>
                  {SOURCE_LABELS[row.source]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Group</TableHead>
            <TableHead scope="col" className="text-right">
              Trades
            </TableHead>
            <TableHead scope="col" className="text-right">
              Win rate
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[
            ...conditions.map(([key, row]) => [CONDITION_LABELS[key] ?? key, row] as const),
            ...sessions.map(([key, row]) => [key, row] as const),
          ].map(([label, row]) => (
            <TableRow key={label}>
              <TableHead scope="row" className="font-normal">
                {label}
              </TableHead>
              <TableCell className="numeric text-right">{row.n}</TableCell>
              <TableCell className="numeric text-right">{rateText(row.winRate)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function VersionComparison({
  versions,
  stats,
  scans,
  current,
  timeZone,
}: {
  versions: readonly PlaybookVersionRecord[];
  stats: Record<string, VersionStats[]>;
  scans: Record<string, ScanSummary>;
  current: string | null;
  timeZone: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Version by version</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Version</TableHead>
            <TableHead scope="col">Journal</TableHead>
            <TableHead scope="col" className="text-right">
              Scan
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...versions].reverse().map((version) => {
            const rows = stats[version.id] ?? [];
            const scan = scans[version.id];
            return (
              <TableRow key={version.id}>
                <TableHead scope="row" className="font-normal">
                  {version.version}
                  {version.id === current ? ' (current)' : ''}
                  <span className="block text-xs text-muted-foreground">
                    {formatInZone(version.createdAt, timeZone, 'd MMM yyyy')}
                  </span>
                </TableHead>
                <TableCell className="text-sm">
                  {rows.length === 0
                    ? '—'
                    : rows
                        .map((row) => `${SOURCE_LABELS[row.source]} ${formatR(row.expectancyR)} (${row.n})`)
                        .join(' · ')}
                </TableCell>
                <TableCell className="numeric text-right text-sm">
                  {scan ? `${formatR(scan.stats.expectancyR)} (${scan.stats.n})` : '—'}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
