/**
 * Repository contracts. Features talk to these interfaces, never to Dexie tables directly,
 * so storage can change (or gain sync) without touching feature code.
 */

import type {
  AttachmentId,
  AttemptId,
  CardId,
  ConceptId,
  DatasetId,
  DeckId,
  EntryId,
  IsoDate,
  LessonId,
  NoteId,
  PlaybookId,
  PlaybookVersionId,
  ProfileId,
  SimSessionId,
  TimeRange,
  TimeframeId,
  UtcMs,
} from '@/engines/core';
import type { BarColumns, Uuid } from '@/engines/core';
import type { LabId } from '@/engines/lab';
import type { SimEventEnvelope } from '@/engines/execution';
import type { PlaybookDefinition } from '@/engines/playbook';
import type { TradeFilter } from '@/engines/statistics';
import type { ActivityArea } from '@/engines/progress/types';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import type {
  AchievementRecord,
  ActivityDayRecord,
  AttachmentOwnerType,
  AttachmentRecord,
  BookmarkRecord,
  CardStateRecord,
  DatasetRecord,
  DeckRecord,
  JournalEntryRecord,
  LabRunRecord,
  ArtifactExportRecord,
  ArtifactId,
  ArtifactRecord,
  ArtifactRevisionRecord,
  LessonProgressRecord,
  MasteryRecord,
  NoteOwnerType,
  NoteRecord,
  PlaybookRecord,
  PlaybookVersionRecord,
  ProfileRecord,
  ProgressEventRecord,
  QuestionStatsRecord,
  QuizAttemptRecord,
  ReviewLogRecord,
  SimSessionRecord,
  UserCardRecord,
} from '../records';

export interface PageRequest {
  limit: number;
  /** Opaque keyset cursor from the previous page. */
  cursor: string | null;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
  total: number | null;
}

export interface CrudRepository<T, K> {
  get(id: K): Promise<T | undefined>;
  put(record: T): Promise<K>;
  bulkPut(records: T[]): Promise<void>;
  /** Soft delete (tombstone) where the record supports it. */
  remove(id: K): Promise<void>;
}

export interface ProfileRepository extends CrudRepository<ProfileRecord, ProfileId> {
  list(): Promise<ProfileRecord[]>;
  touch(id: ProfileId, at: UtcMs): Promise<void>;
}

export interface SettingsRepository {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  /** How many keys start with the prefix (a profile's stored playbook scans, say). */
  countPrefix(prefix: string): Promise<number>;
}

export interface ProgressRepository {
  append(event: ProgressEventRecord): Promise<void>;
  /** Oldest first. */
  listSince(profileId: ProfileId, since: UtcMs): Promise<ProgressEventRecord[]>;
  byConcept(profileId: ProfileId, conceptId: ConceptId): Promise<ProgressEventRecord[]>;
  /** The latest statement about one object, if any. */
  lastOf(profileId: ProfileId, objectType: string, objectId: string): Promise<ProgressEventRecord | undefined>;
}

export interface MasteryRepository {
  get(profileId: ProfileId, conceptId: ConceptId): Promise<MasteryRecord | undefined>;
  all(profileId: ProfileId): Promise<MasteryRecord[]>;
  putMany(records: MasteryRecord[]): Promise<void>;
}

export interface LessonProgressRepository {
  get(profileId: ProfileId, lessonId: LessonId): Promise<LessonProgressRecord | undefined>;
  put(record: LessonProgressRecord): Promise<void>;
  byTrack(profileId: ProfileId, trackId: string): Promise<LessonProgressRecord[]>;
}

export interface QuizRepository extends CrudRepository<QuizAttemptRecord, AttemptId> {
  recent(profileId: ProfileId, page: PageRequest): Promise<Page<QuizAttemptRecord>>;
  /** Every attempt of the profile, unfinished ones included, oldest first. */
  all(profileId: ProfileId): Promise<QuizAttemptRecord[]>;
  stats(profileId: ProfileId, questionKeys: string[]): Promise<QuestionStatsRecord[]>;
  putStats(records: QuestionStatsRecord[]): Promise<void>;
}

/** Generated artifacts (Phase 14). */
export interface ArtifactRepository extends CrudRepository<ArtifactRecord, ArtifactId> {
  /** Live artifacts of the profile, last updated first. */
  list(profileId: ProfileId): Promise<ArtifactRecord[]>;
  /** Writes the artifact with a new revision holding the document; returns the stored record. */
  save(record: ArtifactRecord, document: ArtifactDocument, note: string, words: number): Promise<ArtifactRecord>;
  /** Title, summary, tags and favourite; no new revision. */
  update(record: ArtifactRecord): Promise<ArtifactRecord>;
  /** One stored revision (the document of the artifact at that revision). */
  document(artifactId: ArtifactId, revision: number): Promise<ArtifactRevisionRecord | undefined>;
  /** Every stored revision, newest first. */
  revisions(artifactId: ArtifactId): Promise<ArtifactRevisionRecord[]>;
  /** Records an export and the PDF's page count on the artifact. */
  logExport(
    entry: ArtifactExportRecord,
    stats: { pages: number | null; missingCharacters: number | null } | null,
  ): Promise<void>;
  /** The newest exports of the profile. */
  exports(profileId: ProfileId, limit: number): Promise<ArtifactExportRecord[]>;
  exportsOf(artifactId: ArtifactId): Promise<ArtifactExportRecord[]>;
}

export interface LabRunRepository extends CrudRepository<LabRunRecord, Uuid> {
  /** Finished runs, newest first. */
  recent(profileId: ProfileId, page: PageRequest): Promise<Page<LabRunRecord>>;
  /** Runs left part-way, newest first. */
  unfinished(profileId: ProfileId): Promise<LabRunRecord[]>;
  /** Every run of the profile, finished or not, oldest first. */
  all(profileId: ProfileId): Promise<LabRunRecord[]>;
  /** Finished runs of one lab, newest first. */
  byLab(profileId: ProfileId, lab: LabId): Promise<LabRunRecord[]>;
  /**
   * Saves a run that had `roundsBefore` rounds when this answer was given. Refused (`constraint`) when the stored run
   * has a different number of rounds: it was played on in another tab or window, and writing would drop its rounds.
   */
  saveRound(run: LabRunRecord, roundsBefore: number): Promise<void>;
}

export interface CardRepository {
  decks(profileId: ProfileId): Promise<DeckRecord[]>;
  putDeck(deck: DeckRecord): Promise<void>;
  userCards(profileId: ProfileId, deckId: DeckId): Promise<UserCardRecord[]>;
  putUserCard(card: UserCardRecord): Promise<void>;
  states(profileId: ProfileId, cardIds: CardId[]): Promise<CardStateRecord[]>;
  due(profileId: ProfileId, before: UtcMs, deckId: DeckId | null, limit: number): Promise<CardStateRecord[]>;
  /** Writes the new state and its log in one transaction. */
  recordReview(state: CardStateRecord, log: ReviewLogRecord): Promise<void>;
}

export interface JournalRepository extends CrudRepository<JournalEntryRecord, EntryId> {
  list(profileId: ProfileId, filter: TradeFilter, page: PageRequest): Promise<Page<JournalEntryRecord>>;
  count(profileId: ProfileId, filter: TradeFilter): Promise<number>;
  /** Every live entry of the profile, newest first (the page filters, sorts and analyses them in memory). */
  listAll(profileId: ProfileId): Promise<JournalEntryRecord[]>;
  /** The entry a simulator trade was captured as, if it was. */
  findBySimTrade(
    profileId: ProfileId,
    sessionId: SimSessionId,
    tradeId: string,
  ): Promise<JournalEntryRecord | undefined>;
  /** The entries captured from one simulator session. */
  bySimSession(profileId: ProfileId, sessionId: SimSessionId): Promise<JournalEntryRecord[]>;
  /** Tombstones the entry and deletes its attachments, in one transaction. */
  removeWithAttachments(id: EntryId): Promise<void>;
  /**
   * Writes the entry and its picture changes as one transaction: new attachments added, removed ones deleted,
   * captions updated. The entry's `attachmentIds` say which pictures it keeps and in what order. `expectedRev` is the
   * revision the editor loaded (null for a new entry): when the stored entry has moved on (saved or deleted in another
   * tab), nothing is written and the call rejects with a `constraint` error.
   */
  saveWithAttachments(
    entry: JournalEntryRecord,
    changes: AttachmentChanges,
    expectedRev: number | null,
  ): Promise<EntryId>;
}

export interface AttachmentChanges {
  add: AttachmentRecord[];
  remove: AttachmentId[];
  captions: Record<AttachmentId, string>;
}

export interface AttachmentRepository {
  get(id: AttachmentId): Promise<AttachmentRecord | undefined>;
  forOwner(ownerType: AttachmentOwnerType, ownerId: Uuid): Promise<AttachmentRecord[]>;
  /** Attachments by id, in the order asked (missing ones left out). */
  many(ids: readonly AttachmentId[]): Promise<AttachmentRecord[]>;
  /** Every attachment of a profile's entries (for the JSON export). */
  forProfile(profileId: ProfileId, ownerType: AttachmentOwnerType): Promise<AttachmentRecord[]>;
  add(record: AttachmentRecord): Promise<AttachmentId>;
  bulkAdd(records: AttachmentRecord[]): Promise<void>;
  setCaption(id: AttachmentId, caption: string): Promise<void>;
  remove(id: AttachmentId): Promise<void>;
}

/** What a new playbook starts with. */
export interface NewPlaybook {
  profileId: ProfileId;
  name: string;
  templateId: string | null;
  tags: string[];
  draft: PlaybookDefinition;
}

/** A playbook file's content, ready to store under new ids (see `engines/playbook/exchange.ts`). */
export interface ImportedPlaybook {
  name: string;
  tags: string[];
  templateId: string | null;
  versions: { version: number; changelog: string; createdAt: number; definition: PlaybookDefinition }[];
  draft: PlaybookDefinition | null;
}

export interface PlaybookRepository extends CrudRepository<PlaybookRecord, PlaybookId> {
  /** The profile's live playbooks, most recently changed first. */
  list(profileId: ProfileId): Promise<PlaybookRecord[]>;
  /** Every playbook of the profile, deleted ones too (their versions still name journal entries). */
  listAll(profileId: ProfileId): Promise<PlaybookRecord[]>;
  create(input: NewPlaybook): Promise<PlaybookRecord>;
  /**
   * Autosaves the draft. Refused with `PLAYBOOK_CONFLICT` when the stored playbook is no longer at `expectedRev`
   * (another tab saved it); returns the stored record with its new revision.
   */
  saveDraft(id: PlaybookId, draft: PlaybookDefinition, expectedRev?: number): Promise<PlaybookRecord>;
  /** Drops the unsaved changes (the current version stays). */
  discardDraft(id: PlaybookId, expectedRev?: number): Promise<PlaybookRecord>;
  /** Creates an immutable version from the draft and points the playbook at it. */
  saveVersion(
    id: PlaybookId,
    changelog: string,
    expectedRev?: number,
  ): Promise<{ playbook: PlaybookRecord; version: PlaybookVersionRecord }>;
  setStatus(id: PlaybookId, status: PlaybookRecord['status']): Promise<void>;
  /** A new playbook from this one's draft, else its current version. */
  duplicate(id: PlaybookId, name: string): Promise<PlaybookRecord>;
  /** Stores an imported playbook with its versions under new ids. */
  importPlaybook(profileId: ProfileId, imported: ImportedPlaybook): Promise<PlaybookRecord>;
  version(id: PlaybookVersionId): Promise<PlaybookVersionRecord | undefined>;
  /** A playbook's versions, oldest first. */
  versions(id: PlaybookId): Promise<PlaybookVersionRecord[]>;
}

/** The header fields a running session updates (its event count is the log's to advance). */
export type SimSessionPatch = Partial<Pick<SimSessionRecord, 'status' | 'snapshot' | 'result' | 'endedAt' | 'name'>>;

export interface SimulatorRepository extends CrudRepository<SimSessionRecord, SimSessionId> {
  list(profileId: ProfileId, page: PageRequest): Promise<Page<SimSessionRecord>>;
  /** Every live session of the profile, oldest first. */
  all(profileId: ProfileId): Promise<SimSessionRecord[]>;
  /**
   * Appends events and advances each session's `lastSeq` in one transaction; a sequence that does not follow the
   * stored one is refused (`constraint`), which is how a session played on in another tab is noticed. A header patch
   * (one session's events only) is written in the same transaction, so a save is one header write.
   */
  appendEvents(events: SimEventEnvelope[], patch?: SimSessionPatch): Promise<void>;
  eventsAfter(sessionId: SimSessionId, seq: number): Promise<SimEventEnvelope[]>;
  /** Merges header fields into the stored session, leaving `lastSeq` to the log. */
  update(sessionId: SimSessionId, patch: SimSessionPatch): Promise<void>;
  /** Tombstones the session and deletes its events. */
  remove(sessionId: SimSessionId): Promise<void>;
}

export interface DatasetRepository extends CrudRepository<DatasetRecord, DatasetId> {
  list(profileId: ProfileId): Promise<DatasetRecord[]>;
  readRange(datasetId: DatasetId, range: TimeRange, timeframe: TimeframeId): Promise<BarColumns>;
}

export interface CacheRepository<T> {
  get(key: string): Promise<T | undefined>;
  put(key: string, value: T, sizeBytes: number): Promise<void>;
  /** Evicts least-recently-used entries until the total is under the cap. */
  evict(maxBytes: number): Promise<number>;
}

export interface NoteRepository extends CrudRepository<NoteRecord, NoteId> {
  forOwner(profileId: ProfileId, ownerType: NoteOwnerType, ownerId: string): Promise<NoteRecord[]>;
  /** Every live note of one owner type (the journal's reviews), by owner id. */
  ofType(profileId: ProfileId, ownerType: NoteOwnerType): Promise<NoteRecord[]>;
}

export interface BookmarkRepository {
  list(profileId: ProfileId): Promise<BookmarkRecord[]>;
  toggle(record: BookmarkRecord): Promise<boolean>;
}

export interface AchievementRepository {
  list(profileId: ProfileId): Promise<AchievementRecord[]>;
  unlock(record: AchievementRecord): Promise<void>;
  /** Unlocks several in one transaction; returns those that were new (already unlocked ones keep their time). */
  unlockMany(records: AchievementRecord[]): Promise<AchievementRecord[]>;
}

/** Active time added to a day: milliseconds by area. */
export interface ActivityIncrement {
  profileId: ProfileId;
  day: IsoDate;
  byArea: Partial<Record<ActivityArea, number>>;
  /** The daily goal in force when the time was spent. */
  goalMinutes: number;
  at: UtcMs;
  /** When the earliest of the added time began (the day's `firstAt`); `at` when not given. */
  since?: UtcMs;
}

export interface ActivityRepository {
  get(profileId: ProfileId, day: IsoDate): Promise<ActivityDayRecord | undefined>;
  /** Days from `from` to `to` inclusive, oldest first. */
  range(profileId: ProfileId, from: IsoDate, to: IsoDate): Promise<ActivityDayRecord[]>;
  all(profileId: ProfileId): Promise<ActivityDayRecord[]>;
  /** Adds time to the day in one transaction (two tabs flushing at once both count); returns the day as stored. */
  add(increment: ActivityIncrement): Promise<ActivityDayRecord>;
}
