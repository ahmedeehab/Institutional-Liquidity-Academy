/**
 * The trader's own tags, kept per profile in the key-value table (they go with the profile into backups and are
 * deleted with it). Values are checked on the way in and out, so a damaged or foreign value reads as empty; the check
 * is written out by hand to keep Zod off the journal's pages.
 */

import { getRepositories } from '@/db/client';
import type { ProfileId } from '@/engines/core';
import { MAX_CUSTOM_TAGS, TAG_CATEGORIES, type CustomTag, type TagCategory } from '@/engines/journal/taxonomy';
import { compositeId } from '@/lib/ids';

export const tagsKey = (profileId: ProfileId) => compositeId(profileId, 'journal.tags');

const isTag = (value: unknown): value is CustomTag => {
  if (typeof value !== 'object' || value === null) return false;
  const { id, category, label } = value as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    id.trim().length > 0 &&
    id.length <= 60 &&
    typeof label === 'string' &&
    label.trim().length > 0 &&
    label.length <= 60 &&
    TAG_CATEGORIES.includes(category as TagCategory) &&
    Object.keys(value).length === 3
  );
};

/** A stored list of custom tags; anything unreadable is an empty list. */
export function readCustomTags(value: unknown): CustomTag[] {
  if (!Array.isArray(value) || value.length > MAX_CUSTOM_TAGS * TAG_CATEGORIES.length) return [];
  return value.every(isTag) ? value.map(({ id, category, label }) => ({ id, category, label })) : [];
}

export async function loadCustomTags(profileId: ProfileId): Promise<CustomTag[]> {
  return readCustomTags(await getRepositories().settings.get(tagsKey(profileId)));
}

export async function addCustomTag(profileId: ProfileId, tag: CustomTag): Promise<void> {
  if (!isTag(tag)) throw new Error('The tag is not valid.');
  const current = await loadCustomTags(profileId);
  if (current.some((item) => item.id === tag.id)) return;
  await getRepositories().settings.set(tagsKey(profileId), [...current, tag]);
}

/** Removes a custom tag from the list (entries keep the id, shown as its raw text, until edited). */
export async function removeCustomTag(profileId: ProfileId, id: string): Promise<void> {
  const current = await loadCustomTags(profileId);
  await getRepositories().settings.set(
    tagsKey(profileId),
    current.filter((item) => item.id !== id),
  );
}
