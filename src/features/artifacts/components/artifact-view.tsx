'use client';

/**
 * One artifact: its preview, exports and sharing, its revisions (view or restore any of them), its export log, and
 * rename, tags, favourite, duplicate and delete.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import { Copy, History, Pencil, Star, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { ArtifactExportRecord, ArtifactRecord, ArtifactRevisionRecord } from '@/db/records';
import { TEMPLATES } from '@/engines/artifacts/catalog';
import { formatDateTime } from '@/engines/artifacts/dates';
import { cn } from '@/lib/cn';
import { useArtifactProfile } from '../hooks/use-artifact-profile';
import { useArtifact } from '../hooks/use-artifacts';
import { ArtifactPreview } from './artifact-preview';
import { ExportPanel } from './export-panel';

const FORMAT_NAMES: Record<string, string> = {
  pdf: 'PDF',
  html: 'HTML',
  markdown: 'Markdown',
  csv: 'CSV',
  json: 'Package',
  zip: 'ZIP',
};
const METHOD_NAMES: Record<string, string> = { download: 'Downloaded', share: 'Shared', copy: 'Copied' };

export function ArtifactView() {
  const params = useSearchParams();
  const id = params.get('id');
  const revisionParam = Number(params.get('revision'));
  const profile = useArtifactProfile();
  const record = useArtifact(id);
  const revision = record
    ? Number.isInteger(revisionParam) && revisionParam > 0
      ? revisionParam
      : record.revision
    : null;
  const stored = useLiveQuery(
    async () => (id && revision ? ((await getRepositories().artifacts.document(id, revision)) ?? null) : null),
    [id, revision],
  );
  const exports = useLiveQuery(() => (id ? getRepositories().artifacts.exportsOf(id) : Promise.resolve([])), [id]);

  if (record === undefined || (record && stored === undefined))
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!record)
    return (
      <EmptyState
        icon="artifacts"
        title="Artifact not found"
        description="It may have been deleted, or it belongs to another profile."
        action={{ label: 'Open the library', href: href('artifactLibrary') }}
      />
    );
  if (!stored)
    return (
      <EmptyState
        icon="history"
        title={`Revision ${revision ?? ''} is not stored`}
        description="The newest 25 revisions of each artifact are kept."
        action={{ label: 'Open the current revision', href: href('artifactView', undefined, { id: record.id }) }}
      />
    );
  return (
    <ViewBody
      key={`${record.id}:${stored.revision}`}
      record={record}
      storedRevision={stored}
      exports={exports ?? []}
      zone={profile.zone}
    />
  );
}

function ViewBody({
  record,
  storedRevision,
  exports,
  zone,
}: {
  record: ArtifactRecord;
  storedRevision: ArtifactRevisionRecord;
  exports: ArtifactExportRecord[];
  zone: string;
}) {
  const router = useRouter();
  const template = TEMPLATES[record.templateId];
  const [title, setTitle] = useState(record.title);
  const [tags, setTags] = useState(record.tags.join(', '));
  const older = storedRevision.revision !== record.revision;
  const document = storedRevision.document;
  const render = storedRevision.settings.render;

  async function saveMeta() {
    const { updateArtifactMeta } = await import('../lib/storage');
    await updateArtifactMeta(record, { title, tags: tags.split(',') });
    toast.success('Saved');
  }

  async function toggleFavorite() {
    const { updateArtifactMeta } = await import('../lib/storage');
    await updateArtifactMeta(record, { favorite: !record.favorite });
  }

  async function duplicate() {
    const { duplicateArtifact } = await import('../lib/storage');
    const copy = await duplicateArtifact(record, document);
    toast.success(`Copied as “${copy.title}”`);
    router.push(href('artifactView', undefined, { id: copy.id }));
  }

  async function restore() {
    const { restoreRevision } = await import('../lib/storage');
    const restored = await restoreRevision(record, storedRevision);
    toast.success(`Revision ${storedRevision.revision} restored as revision ${restored.revision}`);
    router.push(href('artifactView', undefined, { id: record.id }));
  }

  async function remove() {
    const { deleteArtifact } = await import('../lib/storage');
    await deleteArtifact(record.id);
    toast.success(`Deleted “${record.title}”`);
    router.push(href('artifactLibrary'));
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="muted">{template.label}</Badge>
            <Badge variant="outline">Revision {storedRevision.revision}</Badge>
            {record.origin !== 'generated' ? (
              <Badge variant="outline">{record.origin === 'imported' ? 'Imported' : 'Copy'}</Badge>
            ) : null}
          </div>
          <CardTitle className="text-lg" data-testid="artifact-title">
            {record.title}
          </CardTitle>
          <CardDescription>
            {document.subtitle} · {record.stats.words.toLocaleString('en-US')} words · {record.stats.sections} sections
            {record.stats.pages ? ` · ${record.stats.pages} pages` : ''} · updated{' '}
            {formatDateTime(record.updatedAt, zone)}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {older ? (
            <Alert>
              <History className="size-4" aria-hidden />
              <AlertTitle>An older revision</AlertTitle>
              <AlertDescription>
                <p>
                  This is revision {storedRevision.revision} of {record.revision}, saved{' '}
                  {formatDateTime(storedRevision.createdAt, zone)} ({storedRevision.note}).
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void restore()}>
                    Restore this revision
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={href('artifactView', undefined, { id: record.id })}>Open the current revision</Link>
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}
          <ExportPanel record={record} document={document} revision={storedRevision.revision} render={render} />
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button variant="outline" size="sm" asChild>
              <Link href={href('artifactBuilder', undefined, { id: record.id })}>
                <Pencil className="size-4" aria-hidden /> Change settings and regenerate
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void toggleFavorite()} aria-pressed={record.favorite}>
              <Star className={cn('size-4', record.favorite && 'fill-current text-amber-500')} aria-hidden />
              {record.favorite ? 'Favourite' : 'Add to favourites'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void duplicate()}>
              <Copy className="size-4" aria-hidden /> Duplicate
            </Button>
            <ConfirmDialog
              title={`Delete “${record.title}”?`}
              description="It leaves the library now and is erased for good after 30 days, with its revisions and export log. Files you exported are not affected."
              confirmLabel="Delete"
              destructive
              requireTyping={null}
              onConfirm={remove}
              trigger={
                <Button variant="outline" size="sm">
                  <Trash2 className="size-4" aria-hidden /> Delete
                </Button>
              }
            />
          </div>
          <form
            className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void saveMeta();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="artifact-title">Name in the library</Label>
              <Input
                id="artifact-title"
                value={title}
                maxLength={160}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="artifact-tags">Tags, separated by commas</Label>
              <Input
                id="artifact-tags"
                value={tags}
                maxLength={400}
                onChange={(event) => setTags(event.target.value)}
                placeholder="revision, london"
              />
            </div>
            <Button type="submit" variant="secondary">
              Save
            </Button>
          </form>
        </CardContent>
      </Card>

      <ArtifactPreview document={document} render={render} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revisions</CardTitle>
            <CardDescription>
              Every generation is kept (the newest 25). Open one to read or export it, or restore it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-2" aria-label="Revisions, newest first">
              {[...record.history].reverse().map((entry) => (
                <li
                  key={entry.revision}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      Revision {entry.revision}{' '}
                      {entry.revision === record.revision ? <Badge variant="muted">Current</Badge> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {entry.note} · {formatDateTime(entry.createdAt, zone)} · {entry.words.toLocaleString('en-US')}{' '}
                      words
                    </p>
                  </div>
                  {entry.revision !== storedRevision.revision ? (
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={href('artifactView', undefined, { id: record.id, revision: String(entry.revision) })}>
                        Open
                      </Link>
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Shown</span>
                  )}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Exports</CardTitle>
            <CardDescription>
              Every file made from this artifact.{' '}
              <Link className="text-primary hover:underline" href={href('artifactExports')}>
                Export manager
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {exports.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing exported yet.</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Exports, newest first">
                {exports.slice(0, 20).map((entry) => (
                  <li key={entry.id} className="rounded-md border px-3 py-2 text-sm">
                    <p className="truncate font-medium">{entry.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {METHOD_NAMES[entry.method] ?? entry.method} · {FORMAT_NAMES[entry.format] ?? entry.format} ·
                      revision {entry.revision} · {formatDateTime(entry.createdAt, zone)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
