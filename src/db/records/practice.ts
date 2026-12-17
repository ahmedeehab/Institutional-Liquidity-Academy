/**
 * Flashcard decks, user cards, FSRS card states and review logs.
 */

import type { AttemptId, CardId, ConceptId, DeckId, EntryId, ProfileId, Uuid, UtcMs } from '@/engines/core';
import type { CardFace, FlashcardType } from '@/engines/content';
import type { CardStateName, DeckSettings, FsrsMemoryState, Rating } from '@/engines/srs';
import type { ProfileScoped } from './base';

export interface CardQuery {
  conceptIds: ConceptId[] | null;
  tags: string[] | null;
  states: CardStateName[] | null;
  dueBefore: UtcMs | null;
}

export interface DeckRecord extends ProfileScoped {
  id: DeckId;
  name: string;
  source: 'system' | 'user' | 'filtered';
  /** For system decks: the compiled deck definition this record tracks settings for. */
  systemDeckId: DeckId | null;
  /** For filtered decks: the query that selects cards. */
  query: CardQuery | null;
  settings: DeckSettings;
}

export type UserCardSource =
  | { type: 'manual' }
  | { type: 'quiz-miss'; attemptId: AttemptId; instanceId: string }
  | { type: 'journal-mistake'; entryId: EntryId };

export interface UserCardRecord extends ProfileScoped {
  id: CardId;
  deckId: DeckId;
  type: FlashcardType;
  front: CardFace;
  back: CardFace;
  conceptIds: ConceptId[];
  tags: string[];
  source: UserCardSource;
}

/** id = "profileId:cardId"; `due` and `state` are mirrored from `memory` for indexing. */
export interface CardStateRecord {
  id: string;
  profileId: ProfileId;
  cardId: CardId;
  deckId: DeckId;
  memory: FsrsMemoryState;
  due: UtcMs;
  state: CardStateName;
  suspended: boolean;
  buriedUntil: UtcMs | null;
  updatedAt: UtcMs;
}

export interface ReviewLogRecord {
  id: Uuid;
  profileId: ProfileId;
  cardId: CardId;
  rating: Rating;
  reviewedAt: UtcMs;
  elapsedMs: number;
  before: FsrsMemoryState | null;
  after: FsrsMemoryState;
}
