/**
 * Export files of an artifact in every format, and the artifact package: a JSON file that another installation of the
 * academy imports with the document, its settings and its look intact.
 */

import { zipSync, type Zippable } from 'fflate';
import { renderPdf } from './pdf/render';
import { ankiText, datasetCsv } from './render/csv';
import { renderHtml } from './render/html';
import { renderMarkdown } from './render/markdown';
import { fileStem } from './text';
import {
  ARTIFACT_PACKAGE_FORMAT,
  ARTIFACT_PACKAGE_VERSION,
  EXPORT_EXTENSIONS,
  EXPORT_MIME,
  type ArtifactDocument,
  type ArtifactPackage,
  type ExportFormat,
  type RenderOptions,
} from './types';

export interface ExportSource {
  document: ArtifactDocument;
  render: RenderOptions;
  title: string;
  tags: string[];
  settings: unknown;
  appVersion: string;
  /** When the export happens (package metadata only; documents keep their own date). */
  now: number;
}

export interface ExportFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
  /** PDF only: pages and characters the standard fonts could not draw. */
  pages?: number;
  missingCharacters?: number;
}

const encoder = new TextEncoder();

export function packageOf(source: ExportSource): ArtifactPackage {
  return {
    format: ARTIFACT_PACKAGE_FORMAT,
    version: ARTIFACT_PACKAGE_VERSION,
    exportedAt: source.now,
    app: `Institutional Liquidity Academy ${source.appVersion}`,
    artifact: {
      title: source.title,
      templateId: source.document.templateId,
      tags: source.tags,
      settings: source.settings,
      render: source.render,
      document: source.document,
    },
  };
}

/** Formats an artifact can be exported in: CSV only when it carries data tables. */
export function availableFormats(document: ArtifactDocument): ExportFormat[] {
  return document.datasets.length > 0
    ? ['pdf', 'html', 'markdown', 'csv', 'json', 'zip']
    : ['pdf', 'html', 'markdown', 'json', 'zip'];
}

/** One export file. CSV takes a dataset id (the first dataset when omitted). */
export function exportFile(source: ExportSource, format: ExportFormat, datasetId?: string): ExportFile {
  const stem = fileStem(source.title);
  const name = (extension: string) => `${stem}.${extension}`;
  switch (format) {
    case 'pdf': {
      const result = renderPdf(source.document, source.render);
      return {
        name: name('pdf'),
        mime: EXPORT_MIME.pdf,
        bytes: result.bytes,
        pages: result.pages,
        missingCharacters: result.missingCharacters,
      };
    }
    case 'html':
      return {
        name: name('html'),
        mime: EXPORT_MIME.html,
        bytes: encoder.encode(renderHtml(source.document, source.render)),
      };
    case 'markdown':
      return { name: name('md'), mime: EXPORT_MIME.markdown, bytes: encoder.encode(renderMarkdown(source.document)) };
    case 'csv': {
      const dataset = source.document.datasets.find((item) => item.id === datasetId) ?? source.document.datasets[0];
      if (!dataset) throw new Error('This artifact has no data table to export as CSV.');
      return {
        name: `${stem}-${fileStem(dataset.fileName)}.csv`,
        mime: EXPORT_MIME.csv,
        bytes: encoder.encode(datasetCsv(dataset)),
      };
    }
    case 'json':
      return {
        name: name(EXPORT_EXTENSIONS.json),
        mime: EXPORT_MIME.json,
        bytes: encoder.encode(JSON.stringify(packageOf(source))),
      };
    case 'zip':
      return {
        name: name('zip'),
        mime: EXPORT_MIME.zip,
        bytes: zipSync(zipEntries(source), { mtime: new Date(source.document.createdAt) }),
      };
  }
}

/** Everything in one archive: PDF, HTML, Markdown, the package, every data table as CSV and flashcards for Anki. */
function zipEntries(source: ExportSource): Zippable {
  const stem = fileStem(source.title);
  const pdf = renderPdf(source.document, source.render);
  const entries: Zippable = {
    [`${stem}/${stem}.pdf`]: [pdf.bytes, { level: 0 }],
    [`${stem}/${stem}.html`]: [encoder.encode(renderHtml(source.document, source.render)), { level: 6 }],
    [`${stem}/${stem}.md`]: [encoder.encode(renderMarkdown(source.document)), { level: 6 }],
    [`${stem}/${stem}.${EXPORT_EXTENSIONS.json}`]: [encoder.encode(JSON.stringify(packageOf(source))), { level: 6 }],
  };
  for (const dataset of source.document.datasets) {
    entries[`${stem}/data/${fileStem(dataset.fileName)}.csv`] = [encoder.encode(datasetCsv(dataset)), { level: 6 }];
    if (dataset.id === 'flashcards') {
      const front = dataset.columns.indexOf('Front');
      const back = dataset.columns.indexOf('Back');
      const tags = dataset.columns.indexOf('Tags');
      entries[`${stem}/data/anki-import.txt`] = [
        encoder.encode(
          ankiText(
            dataset.rows.map((row) => ({ front: row[front] ?? '', back: row[back] ?? '', tags: row[tags] ?? '' })),
          ),
        ),
        { level: 6 },
      ];
    }
  }
  return entries;
}

/** Several files in one archive (the export manager's "download selected"). */
export function bundleFiles(files: readonly { name: string; bytes: Uint8Array }[], time: number): Uint8Array {
  const entries: Zippable = {};
  const used = new Set<string>();
  for (const file of files) {
    let name = file.name;
    let counter = 2;
    while (used.has(name)) {
      name = file.name.replace(/(\.[^.]+(?:\.json)?)$/, `-${counter}$1`);
      counter += 1;
    }
    used.add(name);
    entries[name] = [file.bytes, { level: file.name.endsWith('.pdf') || file.name.endsWith('.zip') ? 0 : 6 }];
  }
  return zipSync(entries, { mtime: new Date(time) });
}

/** SHA-256 of the bytes as hex, to tell later whether a re-export matches the file sent before. */
export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
