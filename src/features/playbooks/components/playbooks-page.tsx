'use client';

/**
 * The playbooks list (Blueprint §18.5): your playbooks with their version and journal figures, the starter
 * templates from the library, a blank start, and the import of a playbook file.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FilePlus2, Upload } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ContentBlocks } from '@/components/content/content-blocks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/misc';
import { href } from '@/config/route-utils';
import { dbErrorMessage, toDbError } from '@/db/errors';
import type { JournalEntryRecord, PlaybookRecord } from '@/db/records';
import { ENTRY_MODEL_LABELS } from '@/engines/playbook/describe';
import { formatR } from '@/lib/format';
import { formatInZone } from '@/lib/time';
import { useJournalEntries, usePlaybookList, usePlaybookProfile } from '../hooks/use-playbooks';
import { importPlaybookFile, PlaybookFileError } from '../lib/exchange';
import type { PlaybooksPageData } from '../types';

const STATUS_LABELS: Record<PlaybookRecord['status'], string> = {
  draft: 'Draft',
  active: 'Active',
  archived: 'Archived',
};

export function PlaybooksPage({ data }: { data: PlaybooksPageData }) {
  const profile = usePlaybookProfile();
  const router = useRouter();
  const playbooks = usePlaybookList(profile.profileId);
  const entries = useJournalEntries(profile.profileId);
  const [archived, setArchived] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titles = useMemo(() => new Map(data.concepts.map((concept) => [concept.id, concept.title])), [data.concepts]);

  const shown = (playbooks ?? []).filter((playbook) => archived || playbook.status !== 'archived');
  const archivedCount = (playbooks ?? []).filter((playbook) => playbook.status === 'archived').length;

  const onFile = async (file: File | undefined) => {
    if (!file || !profile.profileId) return;
    setImporting(true);
    try {
      const record = await importPlaybookFile(profile.profileId, file);
      toast.success(`${record.name} was imported`);
      router.push(
        record.currentVersion > 0
          ? href('playbookView', undefined, { id: record.id })
          : href('playbookEdit', undefined, { id: record.id }),
      );
    } catch (cause) {
      toast.error(
        cause instanceof PlaybookFileError
          ? cause.message
          : `The file was not imported: ${dbErrorMessage(toDbError(cause).code)}`,
      );
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="playbooks"
        title="Playbooks"
        description="Your setups written as rules: checked as you build them, versioned when saved, scanned on generated markets and measured by the trades you link to them."
        actions={
          profile.status === 'ready' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(event) => void onFile(event.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload aria-hidden />
                {importing ? 'Importing…' : 'Import'}
              </Button>
              <Button asChild size="sm">
                <Link href={href('playbookEdit', undefined, { id: 'new' })}>
                  <FilePlus2 aria-hidden />
                  New playbook
                </Link>
              </Button>
            </>
          )
        }
      />

      {profile.status === 'no-profile' ? (
        <EmptyState
          icon="playbooks"
          title="Create a profile to build playbooks"
          description="Playbooks are saved in your profile on this device."
          action={{ label: 'Create a profile', href: href('onboarding') }}
        />
      ) : (
        <section aria-labelledby="yours-title" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="yours-title" className="text-lg font-semibold">
              Your playbooks
            </h2>
            {archivedCount > 0 && (
              <div className="flex items-center gap-2">
                <Switch id="show-archived" checked={archived} onCheckedChange={setArchived} />
                <Label htmlFor="show-archived" className="text-sm font-normal">
                  Show archived ({archivedCount})
                </Label>
              </div>
            )}
          </div>
          {playbooks === undefined ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
              <Skeleton className="h-40 rounded-xl" />
              <Skeleton className="h-40 rounded-xl" />
            </div>
          ) : shown.length === 0 ? (
            <EmptyState
              icon="playbooks"
              title={playbooks.length === 0 ? 'No playbook yet' : 'Every playbook is archived'}
              description={
                playbooks.length === 0
                  ? 'Start from one of the templates below, or from a blank playbook.'
                  : 'Show the archived playbooks to open them.'
              }
              action={
                playbooks.length === 0
                  ? { label: 'New playbook', href: href('playbookEdit', undefined, { id: 'new' }) }
                  : null
              }
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((playbook) => (
                <li key={playbook.id}>
                  <PlaybookCard playbook={playbook} entries={entries ?? []} timeZone={profile.timeZone} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section id="templates" aria-labelledby="templates-title" className="flex scroll-mt-24 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="templates-title" className="text-lg font-semibold">
            Templates
          </h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            Playbooks written from the library’s entry and A+ models. A template is copied into a new playbook for you
            to change; it is never changed itself.
          </p>
        </div>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.templates.map((template) => (
            <li key={template.id}>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{template.title}</CardTitle>
                  <CardDescription>{template.summary}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {template.conceptIds.map((conceptId) => (
                      <Badge key={conceptId} variant="secondary">
                        {titles.get(conceptId) ?? conceptId}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {ENTRY_MODEL_LABELS[template.definition.entry.model]} · {template.definition.checklist.length}{' '}
                    checklist items · risk {template.definition.risk.riskPercent}%
                  </p>
                  {(data.descriptions[template.id]?.length ?? 0) > 0 && (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-muted-foreground">How it trades</summary>
                      <ContentBlocks nodes={data.descriptions[template.id]} className="mt-2" />
                    </details>
                  )}
                </CardContent>
                <CardFooter className="mt-auto">
                  <Button asChild variant="outline" size="sm" disabled={profile.status !== 'ready'}>
                    <Link href={href('playbookEdit', undefined, { id: 'new', template: template.id })}>
                      Use this template
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function PlaybookCard({
  playbook,
  entries,
  timeZone,
}: {
  playbook: PlaybookRecord;
  entries: readonly JournalEntryRecord[];
  timeZone: string;
}) {
  const linked = entries.filter((entry) => entry.playbookId === playbook.id);
  const closed = linked.filter((entry) => entry.outcome.rMultiple !== null && entry.kind !== 'idea');
  const total = closed.reduce((sum, entry) => sum + (entry.outcome.rMultiple ?? 0), 0);
  const main =
    playbook.currentVersion > 0
      ? href('playbookView', undefined, { id: playbook.id })
      : href('playbookEdit', undefined, { id: playbook.id });
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>
          <Link href={main} className="underline-offset-4 hover:underline">
            {playbook.name}
          </Link>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-1.5">
          <Badge variant={playbook.status === 'active' ? 'default' : 'muted'}>{STATUS_LABELS[playbook.status]}</Badge>
          {playbook.currentVersion > 0 ? `Version ${playbook.currentVersion}` : 'No version yet'}
          {playbook.draft && playbook.currentVersion > 0 && <Badge variant="outline">Unsaved changes</Badge>}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        <p className="text-muted-foreground">
          {closed.length === 0
            ? linked.length === 0
              ? 'No journal entry linked yet.'
              : `${linked.length} linked ${linked.length === 1 ? 'entry' : 'entries'}, none closed.`
            : `${closed.length} closed ${closed.length === 1 ? 'trade' : 'trades'} · ${formatR(total / closed.length)} a trade`}
        </p>
        {playbook.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {playbook.tags.map((tag) => (
              <Badge key={tag} variant="muted">
                #{tag}
              </Badge>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Changed {formatInZone(playbook.updatedAt, timeZone, 'd MMM yyyy')}
        </p>
      </CardContent>
      <CardFooter className="mt-auto gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={href('playbookEdit', undefined, { id: playbook.id })}>Edit</Link>
        </Button>
        {playbook.currentVersion > 0 && (
          <Button asChild variant="ghost" size="sm">
            <Link href={href('playbookView', undefined, { id: playbook.id })}>Open</Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
