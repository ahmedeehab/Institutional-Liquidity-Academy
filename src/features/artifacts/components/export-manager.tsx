'use client';

/**
 * The export manager: export several artifacts in one ZIP, download any past export again (rebuilt from its stored
 * revision and checked against the SHA-256 of the original), and import artifact packages.
 */

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Download, FolderDown } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/controls';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { href } from '@/config/route-utils';
import type { ArtifactExportRecord } from '@/db/records';
import { TEMPLATES } from '@/engines/artifacts/catalog';
import { formatDateTime } from '@/engines/artifacts/dates';
import { fileStem } from '@/engines/artifacts/text';
import type { ExportFormat } from '@/engines/artifacts/types';
import { useArtifactProfile } from '../hooks/use-artifact-profile';
import { useArtifacts, useExports } from '../hooks/use-artifacts';
import { ImportPackage } from './import-package';

const BATCH_FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'pdf', label: 'PDF' },
  { id: 'html', label: 'HTML' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'json', label: 'Artifact packages (JSON)' },
];

const FORMAT_NAMES: Record<string, string> = {
  pdf: 'PDF',
  html: 'HTML',
  markdown: 'Markdown',
  csv: 'CSV',
  json: 'Package',
  zip: 'ZIP',
};
const sizeLabel = (bytes: number) =>
  bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function ExportManager() {
  const profile = useArtifactProfile();
  const artifacts = useArtifacts(profile.profileId);
  const exports = useExports(profile.profileId, 300);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [busy, setBusy] = useState<string | null>(null);

  if (profile.status === 'loading' || artifacts === undefined || exports === undefined)
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!profile.profileId)
    return (
      <EmptyState
        icon="profile"
        title="Create a profile first"
        description="Artifacts and their exports belong to a profile."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );

  const live = new Set(artifacts.map((record) => record.id));
  const allSelected = artifacts.length > 0 && artifacts.every((record) => selected.has(record.id));
  const toggle = (id: string) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function exportSelected() {
    const chosen = artifacts!.filter((record) => selected.has(record.id));
    if (chosen.length === 0) return;
    setBusy('batch');
    try {
      const [{ buildExport, bundle, deliver, logExport }, { loadArtifact }] = await Promise.all([
        import('../lib/exporting'),
        import('../lib/storage'),
      ]);
      const files = [];
      const made = [];
      for (const [index, record] of chosen.entries()) {
        setBusy(`Building ${index + 1} of ${chosen.length}`);
        await new Promise((resolve) => setTimeout(resolve, 20));
        const loaded = await loadArtifact(record.id);
        if (!loaded) continue;
        const file = buildExport(loaded.record, loaded.revision.document, loaded.revision.settings.render, format);
        files.push(file);
        made.push({ record: loaded.record, revision: loaded.revision.revision, file });
      }
      const archive = bundle(files);
      const method = await deliver(archive, 'download', archive.name);
      for (const item of made) await logExport(item.record, item.revision, item.file, format, method);
      toast.success(`Saved ${archive.name}`, {
        description: `${files.length} files, ${sizeLabel(archive.bytes.length)}`,
      });
    } catch (error) {
      toast.error('The export failed', { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  }

  async function again(entry: ArtifactExportRecord) {
    setBusy(entry.id);
    try {
      const [{ buildExport, deliver, logExport }, { loadArtifact }] = await Promise.all([
        import('../lib/exporting'),
        import('../lib/storage'),
      ]);
      const { sha256 } = await import('@/engines/artifacts/export');
      const loaded = await loadArtifact(entry.artifactId, entry.revision);
      if (!loaded) {
        toast.error('That revision is no longer stored', {
          description: 'The newest 25 revisions of each artifact are kept.',
        });
        return;
      }
      const document = loaded.revision.document;
      const dataset =
        entry.format === 'csv'
          ? document.datasets.find((item) => entry.fileName.endsWith(`-${fileStem(item.fileName)}.csv`))?.id
          : undefined;
      const file = buildExport(loaded.record, document, loaded.revision.settings.render, entry.format, dataset);
      const identical =
        entry.format !== 'json' && entry.format !== 'zip' && (await sha256(file.bytes)) === entry.sha256;
      const method = await deliver(file, 'download', loaded.record.title);
      await logExport(loaded.record, entry.revision, file, entry.format, method);
      toast.success(`Saved ${file.name}`, {
        description: identical
          ? 'Identical, byte for byte, to the file exported before.'
          : entry.format === 'json' || entry.format === 'zip'
            ? 'Rebuilt from the same revision (packages carry the export time, so their bytes differ).'
            : 'Rebuilt from the same revision; it differs from the original file because the app has been updated since.',
      });
    } catch (error) {
      toast.error('Could not export again', { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Export several at once</CardTitle>
          <CardDescription>Choose artifacts and a format; they download as one ZIP.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {artifacts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No artifacts yet.{' '}
              <Link className="text-primary hover:underline" href={href('artifactTemplates')}>
                Generate one from a template.
              </Link>
            </p>
          ) : (
            <>
              <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={() =>
                    setSelected(allSelected ? new Set() : new Set(artifacts.map((record) => record.id)))
                  }
                />
                Select all ({artifacts.length})
              </label>
              <ul className="max-h-72 overflow-y-auto rounded-md border p-1" aria-label="Artifacts to export">
                {artifacts.map((record) => (
                  <li key={record.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted/60">
                      <Checkbox checked={selected.has(record.id)} onCheckedChange={() => toggle(record.id)} />
                      <span className="min-w-0 flex-1 truncate">{record.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {TEMPLATES[record.templateId].label}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={format} onValueChange={(value) => setFormat(value as ExportFormat)}>
                  <SelectTrigger className="w-56" aria-label="Format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BATCH_FORMATS.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  onClick={() => void exportSelected()}
                  disabled={busy !== null || selected.size === 0}
                  data-testid="export-selected"
                >
                  <FolderDown className="size-4" aria-hidden />
                  {busy?.startsWith('Building') ? busy : `Download ${selected.size || ''} as ZIP`.replace('  ', ' ')}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Import</CardTitle>
          <CardDescription>
            Artifact packages (.ila-artifact.json) open here with their settings and look, from this device or another
            installation of the academy.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ImportPackage profile={profile} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Export log</CardTitle>
          <CardDescription>
            Files are not stored twice: each export is rebuilt from the revision it came from, and checked against the
            original file’s SHA-256.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {exports.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing exported yet.</p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Exports, newest first">
              {exports.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{entry.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {FORMAT_NAMES[entry.format] ?? entry.format} · {sizeLabel(entry.bytes)}
                      {entry.pages ? ` · ${entry.pages} pages` : ''} ·{' '}
                      {entry.method === 'share' ? 'shared' : entry.method === 'copy' ? 'copied' : 'downloaded'}{' '}
                      {formatDateTime(entry.createdAt, profile.zone)} · revision {entry.revision}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground" title={entry.sha256}>
                      SHA-256 {entry.sha256.slice(0, 16)}…
                    </p>
                  </div>
                  {live.has(entry.artifactId) && entry.method !== 'copy' ? (
                    <Button size="sm" variant="outline" onClick={() => void again(entry)} disabled={busy !== null}>
                      <Download className="size-4" aria-hidden />
                      {busy === entry.id ? 'Building…' : 'Download again'}
                    </Button>
                  ) : (
                    <Badge variant="muted">{live.has(entry.artifactId) ? 'Clipboard' : 'Artifact deleted'}</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
