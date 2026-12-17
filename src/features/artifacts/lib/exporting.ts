/**
 * Export, download and share. Files are built in the browser from the stored document, saved through a download
 * link or handed to the system share sheet (phones and tablets that support sharing files), and logged with their
 * SHA-256 so the export manager can rebuild any of them later and say whether the file is identical.
 */

import { APP_CONFIG } from '@/config/app-config';
import { getRepositories } from '@/db/client';
import type { ArtifactExportRecord, ArtifactRecord, ExportMethod } from '@/db/records';
import { bundleFiles, exportFile, sha256, type ExportFile } from '@/engines/artifacts/export';
import { renderHtml } from '@/engines/artifacts/render/html';
import { renderMarkdown } from '@/engines/artifacts/render/markdown';
import type { ArtifactRender } from '@/engines/artifacts/settings';
import type { ArtifactDocument, ExportFormat } from '@/engines/artifacts/types';
import { newId } from '@/lib/ids';

export const FORMAT_LABELS: Record<ExportFormat, string> = {
  pdf: 'PDF',
  html: 'Web page (HTML)',
  markdown: 'Markdown',
  csv: 'Spreadsheet (CSV)',
  json: 'Artifact package (JSON)',
  zip: 'Everything (ZIP)',
};

export const FORMAT_DESCRIPTIONS: Record<ExportFormat, string> = {
  pdf: 'Print-ready pages with charts, contents and bookmarks.',
  html: 'One file that opens in any browser; keeps every script, and prints to PDF from the browser.',
  markdown: 'Plain text with headings and tables, for Obsidian, Notion or any notes app.',
  csv: 'The data tables (cards, trades, quizzes) for a spreadsheet or Anki.',
  json: 'Imports into another installation of the academy with its settings.',
  zip: 'PDF, HTML, Markdown, the package and every data table in one archive.',
};

export function renderOf(settings: ArtifactRender) {
  return { ...settings, compress: true };
}

/** Builds one export file from a stored document (synchronous work: call it after the UI shows progress). */
export function buildExport(
  record: ArtifactRecord,
  document: ArtifactDocument,
  settings: ArtifactRender,
  format: ExportFormat,
  datasetId?: string,
): ExportFile {
  return exportFile(
    {
      document,
      render: renderOf(settings),
      title: record.title,
      tags: record.tags,
      settings: record.settings,
      appVersion: APP_CONFIG.appVersion,
      now: Date.now(),
    },
    format,
    datasetId,
  );
}

function fileOf(file: { name: string; mime: string; bytes: Uint8Array }): File {
  return new File([file.bytes as BlobPart], file.name, { type: file.mime });
}

/** True when this browser can hand files to the system share sheet. */
export function canShareFiles(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.canShare !== 'function' ||
    typeof navigator.share !== 'function'
  )
    return false;
  try {
    return navigator.canShare({
      files: [new File([new Uint8Array([37, 80, 68, 70])], 'test.pdf', { type: 'application/pdf' })],
    });
  } catch {
    return false;
  }
}

/** Saves bytes as a file through a temporary link (works on desktop browsers, Android and iOS 13+). */
export function downloadFile(file: { name: string; mime: string; bytes: Uint8Array }): void {
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before the URL goes.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export class ShareCancelled extends Error {}

/** Shares the file, or downloads it when sharing is not available; returns how it left. */
export async function deliver(
  file: { name: string; mime: string; bytes: Uint8Array },
  prefer: ExportMethod,
  title: string,
): Promise<ExportMethod> {
  if (prefer === 'share' && canShareFiles()) {
    const shared = fileOf(file);
    if (navigator.canShare({ files: [shared] })) {
      try {
        await navigator.share({ files: [shared], title, text: title });
        return 'share';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError')
          throw new ShareCancelled('Sharing was cancelled.');
        // Some browsers refuse a file type or size they claimed to accept: fall back to a download.
      }
    }
  }
  downloadFile(file);
  return 'download';
}

/** Logs an export on the artifact (and its PDF page count). */
export async function logExport(
  record: ArtifactRecord,
  revision: number,
  file: ExportFile,
  format: ExportFormat,
  method: ExportMethod,
): Promise<ArtifactExportRecord> {
  const entry: ArtifactExportRecord = {
    id: newId(),
    artifactId: record.id,
    profileId: record.profileId,
    revision,
    title: record.title,
    format,
    fileName: file.name,
    bytes: file.bytes.length,
    sha256: await sha256(file.bytes),
    method,
    pages: file.pages ?? null,
    createdAt: Date.now(),
  };
  await getRepositories().artifacts.logExport(
    entry,
    format === 'pdf' ? { pages: file.pages ?? null, missingCharacters: file.missingCharacters ?? null } : null,
  );
  return entry;
}

export async function copyMarkdown(document: ArtifactDocument): Promise<void> {
  await navigator.clipboard.writeText(renderMarkdown(document));
}

/** Opens the HTML in a new tab, to read full screen or print to PDF from the browser. */
export function openHtml(document_: ArtifactDocument, settings: ArtifactRender): void {
  const url = URL.createObjectURL(new Blob([renderHtml(document_, settings)], { type: 'text/html' }));
  const opened = window.open(url, '_blank', 'noopener');
  if (!opened) {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

/** Several artifacts in one ZIP. */
export function bundle(files: readonly ExportFile[]): { name: string; mime: string; bytes: Uint8Array } {
  const now = Date.now();
  const stamp = new Date(now).toISOString().slice(0, 10);
  return { name: `artifacts-${stamp}.zip`, mime: 'application/zip', bytes: bundleFiles(files, now) };
}
