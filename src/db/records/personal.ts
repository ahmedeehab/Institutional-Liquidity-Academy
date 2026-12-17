/**
 * Personal notes, bookmarks and search history.
 */

import type { BookmarkId, Markdown, NoteId, ProfileId, Uuid, UtcMs } from '@/engines/core';
import type { ProfileScoped } from './base';

/** What a note is about; `journal-review` notes are the journal's daily and weekly reviews ("day:2026-12-16"). */
export const NOTE_OWNER_TYPES = [
  'concept',
  'lesson',
  'scenario',
  'term',
  'comparison',
  'condition',
  'journal-review',
] as const;
export type NoteOwnerType = (typeof NOTE_OWNER_TYPES)[number];

export interface NoteRecord extends ProfileScoped {
  id: NoteId;
  ownerType: NoteOwnerType;
  ownerId: string;
  body: Markdown;
}

export const BOOKMARK_TARGET_TYPES = [
  'concept',
  'lesson',
  'term',
  'scenario',
  'journal-entry',
  'playbook',
  'comparison',
  'condition',
] as const;
export type BookmarkTargetType = (typeof BOOKMARK_TARGET_TYPES)[number];

export interface BookmarkRecord {
  id: BookmarkId;
  profileId: ProfileId;
  targetType: BookmarkTargetType;
  targetId: string;
  label: string;
  href: string;
  createdAt: UtcMs;
}

export interface SearchHistoryRecord {
  id: Uuid;
  profileId: ProfileId;
  query: string;
  at: UtcMs;
}
