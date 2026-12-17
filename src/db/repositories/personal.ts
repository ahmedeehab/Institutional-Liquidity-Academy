/** Personal notes and bookmarks. */

import type { ProfileId } from '@/engines/core';
import type { NoteOwnerType } from '../records';
import type { IlaDatabase } from '../schema';
import { createStampedCrud, guard, liveOnly, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { BookmarkRepository, NoteRepository } from './types';

export function createNoteRepository(db: IlaDatabase, clock: Clock): NoteRepository {
  return {
    ...createStampedCrud(db.notes, clock),
    forOwner: (profileId: ProfileId, ownerType: NoteOwnerType, ownerId: string) =>
      guard(async () =>
        liveOnly(
          await db.notes.where('[profileId+ownerType+ownerId]').equals([profileId, ownerType, ownerId]).toArray(),
        ),
      ),
    ofType: (profileId: ProfileId, ownerType: NoteOwnerType) =>
      guard(async () =>
        liveOnly(
          await db.notes
            .where('[profileId+ownerType+ownerId]')
            .between([profileId, ownerType, MIN_KEY], [profileId, ownerType, MAX_KEY])
            .toArray(),
        ),
      ),
  };
}

export function createBookmarkRepository(db: IlaDatabase): BookmarkRepository {
  return {
    list: (profileId: ProfileId) =>
      guard(async () => {
        const bookmarks = await db.bookmarks
          .where('[profileId+targetType]')
          .between([profileId, MIN_KEY], [profileId, MAX_KEY])
          .toArray();
        return bookmarks.sort((a, b) => b.createdAt - a.createdAt);
      }),
    /** Adds the bookmark, or removes it if the same target is already bookmarked. Returns true when added. */
    toggle: (record) =>
      guard(() =>
        db.transaction('rw', db.bookmarks, async () => {
          const existing = await db.bookmarks
            .where('[profileId+targetType]')
            .equals([record.profileId, record.targetType])
            .filter((bookmark) => bookmark.targetId === record.targetId)
            .first();
          if (existing) {
            await db.bookmarks.delete(existing.id);
            return false;
          }
          await db.bookmarks.add(record);
          return true;
        }),
      ),
  };
}
