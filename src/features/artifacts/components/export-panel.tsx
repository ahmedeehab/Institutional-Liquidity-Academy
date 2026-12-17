'use client';

/**
 * Export, share and print one artifact: PDF first, then HTML, Markdown, CSV, the package and the ZIP of everything.
 * On phones and tablets that can share files, Share hands the PDF to the system share sheet (Mail, WhatsApp, Files,
 * Drive…); elsewhere the file downloads. Every export is logged for the export manager.
 */

import { useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Copy, Download, Printer, Share2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ArtifactRecord, ExportMethod } from '@/db/records';
import type { ArtifactRender } from '@/engines/artifacts/settings';
import type { ArtifactDocument, ExportFormat } from '@/engines/artifacts/types';

const FORMAT_LABELS: Record<ExportFormat, string> = {
  pdf: 'PDF',
  html: 'HTML',
  markdown: 'Markdown',
  csv: 'CSV',
  json: 'Package',
  zip: 'ZIP',
};

const FORMAT_HINTS: Record<ExportFormat, string> = {
  pdf: 'Print-ready pages with charts, contents and bookmarks',
  html: 'Opens in any browser; keeps every script',
  markdown: 'For Obsidian, Notion or any notes app',
  csv: 'Data tables for a spreadsheet or Anki',
  json: 'Imports into another academy install',
  zip: 'Every format in one archive',
};

const noop = () => () => undefined;

function useCanShare(): boolean {
  return useSyncExternalStore(
    noop,
    () =>
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      (() => {
        try {
          return navigator.canShare({
            files: [new File([new Uint8Array([37, 80, 68, 70])], 'test.pdf', { type: 'application/pdf' })],
          });
        } catch {
          return false;
        }
      })(),
    () => false,
  );
}

const sizeLabel = (bytes: number) =>
  bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function ExportPanel({
  record,
  document,
  revision,
  render,
}: {
  record: ArtifactRecord;
  document: ArtifactDocument;
  revision: number;
  render: ArtifactRender;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [datasetId, setDatasetId] = useState<string>(document.datasets[0]?.id ?? '');
  const canShare = useCanShare();
  const formats: ExportFormat[] =
    document.datasets.length > 0
      ? ['pdf', 'html', 'markdown', 'csv', 'json', 'zip']
      : ['pdf', 'html', 'markdown', 'json', 'zip'];

  async function run(format: ExportFormat, prefer: ExportMethod) {
    setBusy(`${format}:${prefer}`);
    // Let the busy state paint: the PDF is built on this thread.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const { buildExport, deliver, logExport, ShareCancelled } = await import('../lib/exporting');
      const file = buildExport(record, document, render, format, format === 'csv' ? datasetId || undefined : undefined);
      let method: ExportMethod;
      try {
        method = await deliver(file, prefer, record.title);
      } catch (error) {
        if (error instanceof ShareCancelled) return;
        throw error;
      }
      await logExport(record, revision, file, format, method);
      toast.success(method === 'share' ? `Shared ${file.name}` : `Saved ${file.name}`, {
        description: `${sizeLabel(file.bytes.length)}${file.pages ? `, ${file.pages} pages` : ''}`,
      });
      if (format === 'pdf' && file.missingCharacters)
        toast.warning(`${file.missingCharacters} characters could not be drawn by the PDF fonts`, {
          description: 'They show as “?”. The HTML export, or printing the preview to PDF, keeps every script.',
        });
    } catch (error) {
      toast.error('The export failed', { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    setBusy('copy');
    try {
      const { copyMarkdown, logExport } = await import('../lib/exporting');
      await copyMarkdown(document);
      const { renderMarkdown } = await import('@/engines/artifacts/render/markdown');
      const bytes = new TextEncoder().encode(renderMarkdown(document));
      await logExport(record, revision, { name: 'clipboard.md', mime: 'text/markdown', bytes }, 'markdown', 'copy');
      toast.success('Markdown copied to the clipboard');
    } catch (error) {
      toast.error('Could not copy', { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  }

  async function print() {
    const { openHtml } = await import('../lib/exporting');
    openHtml(document, render);
  }

  return (
    <section aria-label="Export and share" className="flex flex-col gap-3" data-testid="export-panel">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void run('pdf', 'download')} disabled={busy !== null} data-testid="export-pdf">
          <Download className="size-4" aria-hidden />
          {busy === 'pdf:download' ? 'Building the PDF…' : 'Download PDF'}
        </Button>
        {canShare ? (
          <Button
            variant="secondary"
            onClick={() => void run('pdf', 'share')}
            disabled={busy !== null}
            data-testid="share-pdf"
          >
            <Share2 className="size-4" aria-hidden />
            {busy === 'pdf:share' ? 'Preparing…' : 'Share PDF'}
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => void print()} disabled={busy !== null}>
          <Printer className="size-4" aria-hidden />
          Open to print
        </Button>
        <Button variant="outline" onClick={() => void copy()} disabled={busy !== null}>
          <Copy className="size-4" aria-hidden />
          Copy Markdown
        </Button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Other formats">
        {formats
          .filter((format) => format !== 'pdf')
          .map((format) => (
            <li key={format} className="flex items-center justify-between gap-2 rounded-md border p-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{FORMAT_LABELS[format]}</p>
                <p className="truncate text-xs text-muted-foreground">{FORMAT_HINTS[format]}</p>
                {format === 'csv' && document.datasets.length > 1 ? (
                  <Select value={datasetId} onValueChange={setDatasetId}>
                    <SelectTrigger className="mt-1 h-7 text-xs" aria-label="Data table">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {document.datasets.map((dataset) => (
                        <SelectItem key={dataset.id} value={dataset.id}>
                          {dataset.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void run(format, 'download')}
                  disabled={busy !== null}
                  aria-label={`Download ${FORMAT_LABELS[format]}`}
                  data-testid={`export-${format}`}
                >
                  <Download className="size-4" aria-hidden />
                </Button>
                {canShare ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void run(format, 'share')}
                    disabled={busy !== null}
                    aria-label={`Share ${FORMAT_LABELS[format]}`}
                  >
                    <Share2 className="size-4" aria-hidden />
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Files are built on this device; nothing is uploaded. {canShare ? 'Share opens your device’s share sheet. ' : ''}
        {record.stats.pages ? (
          <Badge variant="muted" className="ml-1">
            Last PDF: {record.stats.pages} pages
          </Badge>
        ) : null}
      </p>
    </section>
  );
}
