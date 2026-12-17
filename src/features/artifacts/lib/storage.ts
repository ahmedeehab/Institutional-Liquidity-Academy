/** Saving, loading, duplicating, importing and restoring artifacts in IndexedDB. */

import { getRepositories } from '@/db/client';
import type { ArtifactRecord, ArtifactRevisionRecord } from '@/db/records';
import type { ArtifactTemplateId } from '@/engines/artifacts/catalog';
import { TEMPLATE_TEXT } from '@/engines/artifacts/catalog-text';
import { normalizeSettings, type ArtifactSettings } from '@/engines/artifacts/settings';
import { wordCount } from '@/engines/artifacts/text';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import { newId } from '@/lib/ids';
import { ArtifactPackageSchema } from '@/schemas/artifact';

export const MAX_TAGS = 12;

function recordOf(
  profileId: string,
  existing: ArtifactRecord | null,
  templateId: ArtifactTemplateId,
  settings: ArtifactSettings,
  document: ArtifactDocument,
  origin: ArtifactRecord['origin'],
  now: number,
): ArtifactRecord {
  return {
    id: existing?.id ?? newId(),
    profileId,
    templateId,
    title: document.title,
    summary: document.summary,
    tags: existing?.tags ?? [],
    favorite: existing?.favorite ?? false,
    settings,
    revision: existing?.revision ?? 0,
    history: existing?.history ?? [],
    stats: { words: wordCount(document), sections: document.sections.length, pages: null, missingCharacters: null },
    origin: existing?.origin ?? origin,
    lastExportedAt: existing?.lastExportedAt ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    rev: existing?.rev ?? 1,
    deletedAt: null,
  };
}

/** Saves a generated document as a new artifact, or as the next revision of an existing one. */
export async function saveGenerated(input: {
  profileId: string;
  existing: ArtifactRecord | null;
  templateId: ArtifactTemplateId;
  settings: ArtifactSettings;
  document: ArtifactDocument;
  note: string;
  now: number;
}): Promise<ArtifactRecord> {
  const record = recordOf(
    input.profileId,
    input.existing,
    input.templateId,
    input.settings,
    input.document,
    'generated',
    input.now,
  );
  return getRepositories().artifacts.save(record, input.document, input.note, record.stats.words);
}

/** An artifact with the document of its current revision (or of the revision asked for). */
export async function loadArtifact(
  id: string,
  revision?: number,
): Promise<{ record: ArtifactRecord; revision: ArtifactRevisionRecord } | null> {
  const repos = getRepositories();
  const record = await repos.artifacts.get(id);
  if (!record) return null;
  const stored = await repos.artifacts.document(id, revision ?? record.revision);
  return stored ? { record, revision: stored } : null;
}

export async function duplicateArtifact(
  record: ArtifactRecord,
  document: ArtifactDocument,
  now = Date.now(),
): Promise<ArtifactRecord> {
  const copy: ArtifactRecord = {
    ...record,
    id: newId(),
    title: `${record.title} (copy)`,
    revision: 0,
    history: [],
    origin: 'duplicated',
    lastExportedAt: null,
    createdAt: now,
    updatedAt: now,
    rev: 1,
    favorite: false,
  };
  return getRepositories().artifacts.save(
    copy,
    { ...document, title: copy.title },
    `Copied from “${record.title}”`,
    record.stats.words,
  );
}

/** Makes an older revision the current one, as a new revision (nothing is lost). */
export async function restoreRevision(
  record: ArtifactRecord,
  revision: ArtifactRevisionRecord,
): Promise<ArtifactRecord> {
  const restored: ArtifactRecord = {
    ...record,
    title: revision.title,
    settings: revision.settings,
    summary: revision.document.summary,
  };
  return getRepositories().artifacts.save(
    restored,
    revision.document,
    `Restored revision ${revision.revision}`,
    wordCount(revision.document),
  );
}

export async function updateArtifactMeta(
  record: ArtifactRecord,
  patch: Partial<Pick<ArtifactRecord, 'title' | 'tags' | 'favorite'>>,
): Promise<ArtifactRecord> {
  return getRepositories().artifacts.update({
    ...record,
    ...patch,
    title: (patch.title ?? record.title).trim().slice(0, 160) || record.title,
    tags: (patch.tags ?? record.tags)
      .map((tag) => tag.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, MAX_TAGS),
  });
}

export async function deleteArtifact(id: string): Promise<void> {
  await getRepositories().artifacts.remove(id);
}

export class ArtifactImportError extends Error {}

/** Reads an artifact package (.ila-artifact.json) and saves it as a new artifact. */
export async function importPackage(
  file: Blob,
  profileId: string,
  defaults: (templateId: ArtifactTemplateId) => ArtifactSettings,
  now: number,
): Promise<ArtifactRecord> {
  if (file.size > 40 * 1024 * 1024)
    throw new ArtifactImportError('This file is larger than 40 MB, too large for an artifact package.');
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new ArtifactImportError(
      'This file is not JSON. Choose a file exported as “Artifact package (.ila-artifact.json)”.',
    );
  }
  const parsed = ArtifactPackageSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ArtifactImportError(
      `This is not an artifact package this version can read${issue ? ` (${issue.path.join('.') || 'file'}: ${issue.message})` : ''}.`,
    );
  }
  const { artifact } = parsed.data;
  const templateId = artifact.templateId;
  const settings = normalizeSettings(templateId, artifact.settings, defaults(templateId));
  const { compress: _compress, ...render } = artifact.render;
  const document = artifact.document as ArtifactDocument;
  const record = recordOf(profileId, null, templateId, { ...settings, render }, document, 'imported', now);
  record.title = artifact.title.trim().slice(0, 160) || document.title || TEMPLATE_TEXT[templateId].title;
  record.tags = artifact.tags.slice(0, MAX_TAGS);
  return getRepositories().artifacts.save(record, document, 'Imported', record.stats.words);
}
