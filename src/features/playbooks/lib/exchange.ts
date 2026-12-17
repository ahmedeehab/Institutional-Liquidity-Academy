/**
 * Playbook files (Blueprint §18.5): a playbook with every version and its draft as JSON, and the import of such a
 * file under new ids. Zod loads only when a file is read.
 */

import { getRepositories } from '@/db/client';
import type { PlaybookRecord, PlaybookVersionRecord } from '@/db/records';
import type { ProfileId } from '@/engines/core';
import { exportFileName, playbookToExport, tidyDefinition } from '@/engines/playbook/exchange';
import { downloadBlob } from '@/lib/download';

/** The largest playbook file read (a playbook with 200 versions is well under it). */
export const MAX_PLAYBOOK_FILE_BYTES = 5 * 1024 * 1024;

export function exportPlaybook(playbook: PlaybookRecord, versions: readonly PlaybookVersionRecord[]): void {
  const document = playbookToExport(
    {
      name: playbook.name,
      status: playbook.status,
      tags: playbook.tags,
      templateId: playbook.templateId,
      versions: versions.map((version) => ({
        version: version.version,
        changelog: version.changelog,
        createdAt: version.createdAt,
        definition: version.definition,
      })),
      draft: playbook.draft,
    },
    Date.now(),
  );
  downloadBlob(
    new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }),
    exportFileName(playbook.name, playbook.currentVersion > 0 ? playbook.currentVersion : null),
  );
}

export class PlaybookFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlaybookFileError';
  }
}

/** Reads, checks and stores a playbook file; returns the new playbook. */
export async function importPlaybookFile(profileId: ProfileId, file: File): Promise<PlaybookRecord> {
  if (file.size > MAX_PLAYBOOK_FILE_BYTES) throw new PlaybookFileError('The file is too large to be a playbook.');
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new PlaybookFileError('The file is not JSON. Choose a file exported from the academy’s playbooks.');
  }
  const { PlaybookExportSchema } = await import('@/schemas/playbook');
  const parsed = PlaybookExportSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new PlaybookFileError(
      `The file is not a playbook this version can read${issue ? ` (${issue.path.join('.') || 'file'}: ${issue.message})` : ''}.`,
    );
  }
  const document = parsed.data;
  return getRepositories().playbooks.importPlaybook(profileId, {
    name: document.playbook.name,
    tags: document.playbook.tags,
    templateId: document.playbook.templateId,
    versions: document.versions.map((version) => ({
      version: version.version,
      changelog: version.changelog,
      createdAt: Number.isFinite(Date.parse(version.createdAt)) ? Date.parse(version.createdAt) : Date.now(),
      definition: tidyDefinition(version.definition),
    })),
    draft: document.draft ? tidyDefinition(document.draft) : null,
  });
}
