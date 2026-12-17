/** Downloads of the journal (Blueprint §15.1 export): the filtered entries as CSV or JSON. */

import { getRepositories } from '@/db/client';
import type { JournalEntryRecord } from '@/db/records';
import { entriesToCsv, entriesToJson, exportFileName, type ExportedAttachment } from '@/engines/journal/export';
import { tagLabel, type Taxonomy } from '@/engines/journal/taxonomy';
import { downloadBlob } from '@/lib/download';
import { blobToDataUrl } from '@/lib/images';

export interface ExportOptions {
  timeZone: string;
  taxonomy: Taxonomy;
  versionLabel: (id: string) => string;
}

export function downloadCsv(entries: readonly JournalEntryRecord[], options: ExportOptions): void {
  const csv = entriesToCsv(entries, {
    timeZone: options.timeZone,
    labelOf: (id) => tagLabel(options.taxonomy, id),
    playbookVersionName: options.versionLabel,
  });
  // A byte-order mark tells spreadsheet apps the file is UTF-8 (names with accents, the minus sign).
  downloadBlob(
    new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }),
    exportFileName('csv', Date.now(), options.timeZone),
  );
}

/** The entries as JSON, without the profile id; with their screenshots as data URLs when asked. */
export async function downloadJson(
  entries: readonly JournalEntryRecord[],
  options: { timeZone: string; screenshots: boolean },
): Promise<void> {
  const attachments: ExportedAttachment[] = [];
  if (options.screenshots) {
    const ids = entries.flatMap((entry) => entry.attachmentIds);
    const records = await getRepositories().attachments.many(ids);
    for (const record of records)
      attachments.push({
        id: record.id,
        ownerId: record.ownerId,
        mime: record.mime,
        caption: record.caption ?? '',
        width: record.width,
        height: record.height,
        data: await blobToDataUrl(record.blob),
      });
  }
  const portable = entries.map(({ profileId: _profileId, ...entry }) => entry);
  const json = entriesToJson(portable as unknown as JournalEntryRecord[], {
    timeZone: options.timeZone,
    exportedAt: Date.now(),
    attachments,
  });
  downloadBlob(new Blob([json], { type: 'application/json' }), exportFileName('json', Date.now(), options.timeZone));
}
