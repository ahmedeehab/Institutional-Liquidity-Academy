/**
 * IndexedDB schema (Blueprint §7), declared with Dexie 4.
 *
 * Declares the typed tables and applies every schema version from ./migrations. Nothing here
 * touches IndexedDB at import time; src/db/client.ts opens the database on demand.
 */

import { Dexie, type EntityTable } from 'dexie';
import { LATEST_SCHEMA_VERSION, SCHEMA_VERSIONS } from './migrations';
import type {
  AchievementRecord,
  ActivityDayRecord,
  AnalysisCacheRecord,
  ArtifactExportRecord,
  ArtifactRecord,
  ArtifactRevisionRecord,
  AttachmentRecord,
  BookmarkRecord,
  CardStateRecord,
  DatasetChunkRecord,
  DatasetRecord,
  DeckRecord,
  DrawingRecord,
  JournalEntryRecord,
  KvRecord,
  LabRunRecord,
  LessonProgressRecord,
  MasteryRecord,
  MetaRecord,
  NoteRecord,
  PlaybookRecord,
  PlaybookVersionRecord,
  ProfileRecord,
  ProgressEventRecord,
  QuestionStatsRecord,
  QuizAttemptRecord,
  ReviewLogRecord,
  ScenarioCacheRecord,
  SearchHistoryRecord,
  SimEventRecord,
  SimSessionRecord,
  UserCardRecord,
  WorkspaceRecord,
} from './records';

export const DB_NAME = 'ila';
export const SCHEMA_VERSION = LATEST_SCHEMA_VERSION;
export { STORES_V1, STORES_V2, STORES_V3, STORES_V4 } from './stores';

export class IlaDatabase extends Dexie {
  declare profiles: EntityTable<ProfileRecord, 'id'>;
  declare kv: EntityTable<KvRecord, 'key'>;
  declare meta: EntityTable<MetaRecord, 'key'>;
  declare progressEvents: EntityTable<ProgressEventRecord, 'id'>;
  declare mastery: EntityTable<MasteryRecord, 'id'>;
  declare lessonProgress: EntityTable<LessonProgressRecord, 'id'>;
  declare quizAttempts: EntityTable<QuizAttemptRecord, 'id'>;
  declare questionStats: EntityTable<QuestionStatsRecord, 'id'>;
  declare decks: EntityTable<DeckRecord, 'id'>;
  declare userCards: EntityTable<UserCardRecord, 'id'>;
  declare cardStates: EntityTable<CardStateRecord, 'id'>;
  declare reviewLogs: EntityTable<ReviewLogRecord, 'id'>;
  declare journalEntries: EntityTable<JournalEntryRecord, 'id'>;
  declare attachments: EntityTable<AttachmentRecord, 'id'>;
  declare playbooks: EntityTable<PlaybookRecord, 'id'>;
  declare playbookVersions: EntityTable<PlaybookVersionRecord, 'id'>;
  declare simSessions: EntityTable<SimSessionRecord, 'id'>;
  declare simEvents: EntityTable<SimEventRecord, 'id'>;
  declare drawings: EntityTable<DrawingRecord, 'id'>;
  declare workspaces: EntityTable<WorkspaceRecord, 'id'>;
  declare datasets: EntityTable<DatasetRecord, 'id'>;
  declare datasetChunks: EntityTable<DatasetChunkRecord, 'id'>;
  declare scenarioCache: EntityTable<ScenarioCacheRecord, 'key'>;
  declare analysisCache: EntityTable<AnalysisCacheRecord, 'key'>;
  declare notes: EntityTable<NoteRecord, 'id'>;
  declare bookmarks: EntityTable<BookmarkRecord, 'id'>;
  declare achievements: EntityTable<AchievementRecord, 'id'>;
  declare searchHistory: EntityTable<SearchHistoryRecord, 'id'>;
  declare labRuns: EntityTable<LabRunRecord, 'id'>;
  declare activity: EntityTable<ActivityDayRecord, 'id'>;
  declare artifacts: EntityTable<ArtifactRecord, 'id'>;
  declare artifactRevisions: EntityTable<ArtifactRevisionRecord, 'id'>;
  declare artifactExports: EntityTable<ArtifactExportRecord, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);
    for (const entry of SCHEMA_VERSIONS) {
      const version = this.version(entry.version).stores(entry.stores);
      if (entry.upgrade) version.upgrade(entry.upgrade);
    }
  }
}
