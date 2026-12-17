/**
 * Record types for all 33 IndexedDB tables, and the table-name → record map.
 */

import type {
  AchievementRecord,
  ActivityDayRecord,
  LessonProgressRecord,
  MasteryRecord,
  ProgressEventRecord,
  QuestionStatsRecord,
  QuizAttemptRecord,
} from './learning';
import type { AnalysisCacheRecord, ScenarioCacheRecord } from './caches';
import type { ArtifactExportRecord, ArtifactRecord, ArtifactRevisionRecord } from './artifacts';
import type { AttachmentRecord, JournalEntryRecord } from './journal';
import type { BookmarkRecord, NoteRecord, SearchHistoryRecord } from './personal';
import type { CardStateRecord, DeckRecord, ReviewLogRecord, UserCardRecord } from './practice';
import type { DatasetChunkRecord, DatasetRecord } from './market-data';
import type { DrawingRecord, WorkspaceRecord } from './charts';
import type { KvRecord, MetaRecord, ProfileRecord } from './profile';
import type { LabRunRecord } from './lab';
import type { PlaybookRecord, PlaybookVersionRecord } from './playbooks';
import type { SimEventRecord, SimSessionRecord } from './simulator';

export * from './base';
export * from './profile';
export * from './learning';
export * from './practice';
export * from './journal';
export * from './playbooks';
export * from './simulator';
export * from './charts';
export * from './market-data';
export * from './caches';
export * from './personal';
export * from './lab';
export * from './artifacts';

export interface TableRecordMap {
  profiles: ProfileRecord;
  kv: KvRecord;
  meta: MetaRecord;
  progressEvents: ProgressEventRecord;
  mastery: MasteryRecord;
  lessonProgress: LessonProgressRecord;
  quizAttempts: QuizAttemptRecord;
  questionStats: QuestionStatsRecord;
  decks: DeckRecord;
  userCards: UserCardRecord;
  cardStates: CardStateRecord;
  reviewLogs: ReviewLogRecord;
  journalEntries: JournalEntryRecord;
  attachments: AttachmentRecord;
  playbooks: PlaybookRecord;
  playbookVersions: PlaybookVersionRecord;
  simSessions: SimSessionRecord;
  simEvents: SimEventRecord;
  drawings: DrawingRecord;
  workspaces: WorkspaceRecord;
  datasets: DatasetRecord;
  datasetChunks: DatasetChunkRecord;
  scenarioCache: ScenarioCacheRecord;
  analysisCache: AnalysisCacheRecord;
  notes: NoteRecord;
  bookmarks: BookmarkRecord;
  achievements: AchievementRecord;
  searchHistory: SearchHistoryRecord;
  labRuns: LabRunRecord;
  activity: ActivityDayRecord;
  artifacts: ArtifactRecord;
  artifactRevisions: ArtifactRevisionRecord;
  artifactExports: ArtifactExportRecord;
}

export type TableName = keyof TableRecordMap;

/** Tables excluded from backups because they can be rebuilt. */
export type CacheTableName = 'scenarioCache' | 'analysisCache';
export type BackupTableName = Exclude<TableName, CacheTableName>;

/** Runtime list of backed-up tables; the check below fails compilation if a table is missing. */
export const BACKUP_TABLE_NAMES = [
  'profiles',
  'kv',
  'meta',
  'progressEvents',
  'mastery',
  'lessonProgress',
  'quizAttempts',
  'questionStats',
  'decks',
  'userCards',
  'cardStates',
  'reviewLogs',
  'journalEntries',
  'attachments',
  'playbooks',
  'playbookVersions',
  'simSessions',
  'simEvents',
  'drawings',
  'workspaces',
  'datasets',
  'datasetChunks',
  'notes',
  'bookmarks',
  'achievements',
  'searchHistory',
  'labRuns',
  'activity',
  'artifacts',
  'artifactRevisions',
  'artifactExports',
] as const satisfies readonly BackupTableName[];

type MissingBackupTables = Exclude<BackupTableName, (typeof BACKUP_TABLE_NAMES)[number]>;
const _allBackupTablesListed: [MissingBackupTables] extends [never] ? true : MissingBackupTables = true;
void _allBackupTablesListed;
