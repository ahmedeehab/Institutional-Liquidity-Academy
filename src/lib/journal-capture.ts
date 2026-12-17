/**
 * Writing a captured journal entry (Blueprint §15.1 capture): the simulator's debrief and the example charts both
 * hand over an entry the journal engine built and, when they have one, a chart snapshot. The entry and its picture are
 * written as one transaction and `journal.saved` is announced; the journal shows it like any other entry.
 */

import { getRepositories } from '@/db/client';
import type { AttachmentRecord, JournalEntryRecord } from '@/db/records';
import type { ProfileId } from '@/engines/core';
import type { JournalEntryData } from '@/engines/journal/types';
import { appEvents } from './event-bus';
import { newId } from './ids';

/** A picture before it belongs to an entry. */
export type CapturedPicture = Omit<AttachmentRecord, 'ownerId' | 'ownerType' | 'profileId'>;

/** Saves a captured entry with its picture; returns the new entry's id. */
export async function saveCapturedEntry(
  profileId: ProfileId,
  data: JournalEntryData,
  picture: CapturedPicture | null,
): Promise<string> {
  const id = newId();
  const now = Date.now();
  const record: JournalEntryRecord = {
    ...data,
    attachmentIds: picture
      ? [picture.id, ...data.attachmentIds.filter((item) => item !== picture.id)]
      : data.attachmentIds,
    id,
    profileId,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
  const add: AttachmentRecord[] = picture ? [{ ...picture, profileId, ownerType: 'journal-entry', ownerId: id }] : [];
  await getRepositories().journal.saveWithAttachments(record, { add, remove: [], captions: {} }, null);
  appEvents.emit('journal.saved', { entryId: id });
  return id;
}
