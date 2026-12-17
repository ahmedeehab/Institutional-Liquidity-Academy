/**
 * CSV (RFC 4180, UTF-8 with a byte order mark so spreadsheet apps read accents and Arabic correctly). Cells that a
 * spreadsheet would run as a formula are prefixed with an apostrophe.
 */

import type { ArtifactDataset } from '../types';

function field(value: string): string {
  const safe = /^[=+@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(columns: readonly string[], rows: readonly (readonly string[])[], bom = true): string {
  const lines = [columns, ...rows].map((row) => columns.map((_, index) => field(row[index] ?? '')).join(','));
  return `${bom ? '﻿' : ''}${lines.join('\r\n')}\r\n`;
}

export function datasetCsv(dataset: ArtifactDataset): string {
  return toCsv(dataset.columns, dataset.rows);
}

/** Anki's import: tab-separated front and back with the tags column, one card per line, no header. */
export function ankiText(rows: readonly { front: string; back: string; tags: string }[]): string {
  const clean = (value: string) => value.replace(/[\t\r\n]+/g, ' ').trim();
  return `#separator:tab\n#html:false\n#tags column:3\n${rows.map((row) => `${clean(row.front)}\t${clean(row.back)}\t${clean(row.tags)}`).join('\n')}\n`;
}
