/**
 * Playbook writes from the pages: new playbooks (blank or from a template), autosaved drafts, versions, and the
 * lifecycle (archive, duplicate, delete). A version is saved only when the definition has no errors (R62).
 */

import { getRepositories } from '@/db/client';
import type { PlaybookRecord, PlaybookVersionRecord } from '@/db/records';
import type { PlaybookTemplate } from '@/engines/content';
import type { ProfileId } from '@/engines/core';
import { blankDefinition } from '@/engines/playbook/definition';
import type { ConceptTitle } from '@/engines/playbook/describe';
import { tidyDefinition } from '@/engines/playbook/exchange';
import type { PlaybookDefinition } from '@/engines/playbook/types';
import { hasErrors, validatePlaybook } from '@/engines/playbook/validate';
import { appEvents } from '@/lib/event-bus';

/** A template's definition, ready to edit: tidied, with its checklist written from its rules. */
export function templateDefinition(template: PlaybookTemplate, conceptTitle?: ConceptTitle): PlaybookDefinition {
  return tidyDefinition(
    {
      ...template.definition,
      meta: { ...template.definition.meta, name: template.definition.meta.name || template.title },
    },
    conceptTitle,
  );
}

export async function createPlaybook(
  profileId: ProfileId,
  from: { template: PlaybookTemplate; conceptTitle?: ConceptTitle } | { name: string },
): Promise<PlaybookRecord> {
  const draft = 'template' in from ? templateDefinition(from.template, from.conceptTitle) : blankDefinition(from.name);
  return getRepositories().playbooks.create({
    profileId,
    name: draft.meta.name,
    templateId: 'template' in from ? from.template.id : null,
    tags: draft.meta.tags,
    draft,
  });
}

/** Autosaves a draft against the revision the builder holds; the conflict error stops the builder. */
export function saveDraft(playbook: PlaybookRecord, draft: PlaybookDefinition): Promise<PlaybookRecord> {
  return getRepositories().playbooks.saveDraft(playbook.id, draft, playbook.rev);
}

export class VersionBlocked extends Error {
  constructor(count: number) {
    super(`Fix ${count} ${count === 1 ? 'error' : 'errors'} before saving a version.`);
    this.name = 'VersionBlocked';
  }
}

/** Saves the draft as the next version. */
export async function saveVersion(
  playbook: PlaybookRecord,
  changelog: string,
): Promise<{ playbook: PlaybookRecord; version: PlaybookVersionRecord }> {
  if (!playbook.draft) throw new Error('There are no unsaved changes.');
  const issues = validatePlaybook(playbook.draft);
  if (hasErrors(issues)) throw new VersionBlocked(issues.filter((issue) => issue.severity === 'error').length);
  const saved = await getRepositories().playbooks.saveVersion(playbook.id, changelog.trim(), playbook.rev);
  appEvents.emit('playbook.saved', {
    playbookId: playbook.id,
    versionId: saved.version.id,
    version: saved.version.version,
  });
  return saved;
}

export const discardDraft = (playbook: PlaybookRecord) =>
  getRepositories().playbooks.discardDraft(playbook.id, playbook.rev);

export const setArchived = (playbook: PlaybookRecord, archived: boolean) =>
  getRepositories().playbooks.setStatus(
    playbook.id,
    archived ? 'archived' : playbook.currentVersion > 0 ? 'active' : 'draft',
  );

export const duplicatePlaybook = (playbook: PlaybookRecord) =>
  getRepositories().playbooks.duplicate(playbook.id, `${playbook.name} (copy)`.slice(0, 80));

/** Deletes a playbook; its versions stay so journal entries linked to them keep their labels. */
export const deletePlaybook = (playbook: PlaybookRecord) => getRepositories().playbooks.remove(playbook.id);
