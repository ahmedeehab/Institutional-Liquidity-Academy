/**
 * Adding an example to a playbook (Blueprint §5 contextual jumps, "Add to playbook"): an example chart or a journal
 * trade goes into a playbook's draft, which the builder shows with the rest of its unsaved changes. Shared because the
 * concept pages, the journal and the playbook pages all add examples, and features cannot import one another.
 */

import { getRepositories } from '@/db/client';
import type { PlaybookRecord } from '@/db/records';
import type { ProfileId } from '@/engines/core';
import type { PlaybookExampleRef } from '@/engines/playbook/types';

/** The playbooks an example can go into: the profile's live ones that are not archived, most recent first. */
export async function playbooksForExamples(profileId: ProfileId): Promise<PlaybookRecord[]> {
  return (await getRepositories().playbooks.list(profileId)).filter((playbook) => playbook.status !== 'archived');
}

const sameExample = (a: PlaybookExampleRef, b: PlaybookExampleRef) =>
  a.type === b.type &&
  (a.type === 'journal-entry'
    ? a.entryId === b.entryId
    : a.scenario?.recipeId === b.scenario?.recipeId &&
      a.scenario?.seed === b.scenario?.seed &&
      a.scenario?.condition === b.scenario?.condition &&
      a.scenario?.archetype === b.scenario?.archetype);

/**
 * Adds an example to a playbook's draft (a draft is started from the current version when there is none). Returns
 * false when the playbook already holds it.
 */
export async function addPlaybookExample(playbookId: string, example: PlaybookExampleRef): Promise<boolean> {
  const repositories = getRepositories();
  const playbook = await repositories.playbooks.get(playbookId);
  if (playbook?.deletedAt !== null) throw new Error('The playbook is no longer there.');
  const base =
    playbook.draft ??
    (playbook.currentVersionId ? (await repositories.playbooks.version(playbook.currentVersionId))?.definition : null);
  if (!base) throw new Error('The playbook has nothing to add the example to.');
  if (base.examples.some((item) => sameExample(item, example))) return false;
  await repositories.playbooks.saveDraft(playbook.id, { ...base, examples: [...base.examples, example] }, playbook.rev);
  return true;
}
