/**
 * Journal entries and attachments (Blueprint §15).
 */

import type { AttachmentId, EntryId, ProfileId, Uuid, UtcMs } from '@/engines/core';
import type { JournalEntryData } from '@/engines/journal/types';
import type { ProfileScoped } from './base';

export {
  CONFIDENCE_LEVELS,
  ENTRY_TIMINGS,
  JOURNAL_ENTRY_STATUSES,
  REVIEW_STATUSES,
  STOP_PLACEMENTS,
} from '@/engines/journal/types';
export type {
  Confidence,
  EntryTiming,
  JournalContext,
  JournalEntryStatus,
  JournalFill,
  JournalOutcome,
  JournalPlan,
  JournalPsychology,
  JournalReview,
  JournalSource,
  ReviewStatus,
  StopPlacement,
} from '@/engines/journal/types';

/** A journal entry: its domain fields (`engines/journal/types.ts`) with identity and record metadata. */
export interface JournalEntryRecord extends ProfileScoped, JournalEntryData {
  id: EntryId;
}

export const ATTACHMENT_OWNER_TYPES = ['journal-entry', 'note', 'playbook', 'user-card'] as const;
export type AttachmentOwnerType = (typeof ATTACHMENT_OWNER_TYPES)[number];

export interface AttachmentRecord {
  id: AttachmentId;
  profileId: ProfileId;
  ownerType: AttachmentOwnerType;
  ownerId: Uuid;
  mime: string;
  blob: Blob;
  thumbnail: Blob | null;
  width: number;
  height: number;
  bytes: number;
  /** What the picture shows, written by the user. */
  caption?: string;
  createdAt: UtcMs;
}
