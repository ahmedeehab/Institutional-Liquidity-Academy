/**
 * Daily and weekly reviews (Blueprint §15.1 review workflow): one note per day or ISO week, owned by
 * `journal-review` with the period as its owner id ("day:2026-12-16", "week:2026-W51").
 */

import { getRepositories } from '@/db/client';
import type { NoteRecord } from '@/db/records';
import type { ProfileId } from '@/engines/core';
import { reviewOwnerId, type ReviewKey } from '@/engines/journal/review';
import { appEvents } from '@/lib/event-bus';
import { newId } from '@/lib/ids';

export const MAX_REVIEW = 40_000;

export async function loadReview(profileId: ProfileId, key: ReviewKey): Promise<NoteRecord | null> {
  const notes = await getRepositories().notes.forOwner(profileId, 'journal-review', reviewOwnerId(key));
  return notes.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
}

/** Saves a review's text; an emptied review is deleted. */
export async function saveReview(
  profileId: ProfileId,
  key: ReviewKey,
  body: string,
  existing: NoteRecord | null,
): Promise<NoteRecord | null> {
  const repositories = getRepositories();
  if (!body.trim()) {
    if (existing) await repositories.notes.remove(existing.id);
    return null;
  }
  const now = Date.now();
  const record: NoteRecord = existing
    ? { ...existing, body: body.slice(0, MAX_REVIEW) }
    : {
        id: newId(),
        profileId,
        ownerType: 'journal-review',
        ownerId: reviewOwnerId(key),
        body: body.slice(0, MAX_REVIEW),
        createdAt: now,
        updatedAt: now,
        rev: 0,
        deletedAt: null,
      };
  await repositories.notes.put(record);
  if (!existing) appEvents.emit('progress.dirty', { reason: 'journal-review' });
  return (await repositories.notes.get(record.id)) ?? record;
}
