/**
 * Saved CSV mapping profiles (Blueprint §15.1 import), kept per profile in the key-value table: how each platform's
 * trade report reads. Checked with Zod on the way in and out, so a damaged or foreign value reads as empty rather than
 * breaking the page; Zod loads with the first read, after the page has opened.
 */

import { getRepositories } from '@/db/client';
import type { ProfileId } from '@/engines/core';
import type { JournalCsvMapping } from '@/engines/importers/types';
import { compositeId } from '@/lib/ids';

export const MAX_MAPPINGS = 30;

export const mappingsKey = (profileId: ProfileId) => compositeId(profileId, 'journal.mappings');

const schemas = async () => {
  const [z, { JournalCsvMappingSchema }] = await Promise.all([
    import('@/schemas/zod'),
    import('@/schemas/csv-mapping'),
  ]);
  return { mapping: JournalCsvMappingSchema, list: z.array(JournalCsvMappingSchema).max(MAX_MAPPINGS) };
};

/** A stored list of mappings; anything unreadable is an empty list. */
export async function readMappings(value: unknown): Promise<JournalCsvMapping[]> {
  if (value === undefined || value === null) return [];
  const parsed = (await schemas()).list.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export async function loadMappings(profileId: ProfileId): Promise<JournalCsvMapping[]> {
  return readMappings(await getRepositories().settings.get(mappingsKey(profileId)));
}

/** Saves a mapping profile, replacing the one with its id (the newest first). */
export async function saveMapping(profileId: ProfileId, mapping: JournalCsvMapping): Promise<void> {
  const checked = (await schemas()).mapping.parse(mapping);
  const current = await loadMappings(profileId);
  const next = [checked, ...current.filter((item) => item.id !== checked.id)].slice(0, MAX_MAPPINGS);
  await getRepositories().settings.set(mappingsKey(profileId), next);
}

export async function deleteMapping(profileId: ProfileId, id: string): Promise<void> {
  const current = await loadMappings(profileId);
  await getRepositories().settings.set(
    mappingsKey(profileId),
    current.filter((item) => item.id !== id),
  );
}

/** The mapping profile whose columns a file has the most of (all its required columns at least). */
export function bestMapping(
  mappings: readonly JournalCsvMapping[],
  header: readonly string[],
): JournalCsvMapping | null {
  let best: JournalCsvMapping | null = null;
  let bestScore = 0;
  for (const mapping of mappings) {
    const columns = Object.values(mapping.columns);
    if (columns.length === 0 || !columns.every((column) => header.includes(column))) continue;
    if (columns.length > bestScore) {
      best = mapping;
      bestScore = columns.length;
    }
  }
  return best;
}
