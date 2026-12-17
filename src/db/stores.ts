/**
 * Table and index declarations per schema version (Blueprint §7).
 */

import type { TableName } from './records';

/** The tables added with the artifacts (schema version 4). */
type ArtifactTableName = 'artifacts' | 'artifactRevisions' | 'artifactExports';

/** The tables of schema version 1 (every table but those added later). */
type TableNameV1 = Exclude<TableName, 'labRuns' | 'activity' | ArtifactTableName>;

/** The tables of schema version 2. */
type TableNameV2 = Exclude<TableName, 'activity' | ArtifactTableName>;

/** The tables of schema version 3. */
type TableNameV3 = Exclude<TableName, ArtifactTableName>;

/**
 * Store definitions for schema version 1. Dexie syntax: primary key first, then indexes;
 * `[a+b]` is a compound index and `*field` a multi-entry index.
 */
export const STORES_V1 = {
  profiles: 'id, lastActiveAt',
  kv: 'key',
  meta: 'key',
  progressEvents: 'id, [profileId+at], [profileId+objectType+objectId], *conceptIds, verb',
  mastery: 'id, [profileId+level], [profileId+updatedAt]',
  lessonProgress: 'id, [profileId+status], [profileId+trackId]',
  quizAttempts: 'id, [profileId+quizId], [profileId+finishedAt]',
  questionStats: 'id, [profileId+lastSeen]',
  decks: 'id, [profileId+source]',
  userCards: 'id, [profileId+deckId], *conceptIds, *tags',
  cardStates: 'id, [profileId+due], [profileId+deckId+due], [profileId+state]',
  reviewLogs: 'id, [profileId+reviewedAt], cardId',
  journalEntries:
    'id, [profileId+openedAt], [profileId+status], [profileId+playbookId], [profileId+instrument], [profileId+classification], *conceptIds, *mistakes, *tags',
  attachments: 'id, [ownerType+ownerId], profileId',
  playbooks: 'id, [profileId+status], [profileId+updatedAt]',
  playbookVersions: 'id, [playbookId+version]',
  simSessions: 'id, [profileId+createdAt], [profileId+mode], [profileId+status]',
  simEvents: 'id, [sessionId+seq]',
  drawings: 'id, [profileId+contextKey]',
  workspaces: 'id, [profileId+name]',
  datasets: 'id, [profileId+instrument]',
  datasetChunks: 'id, [datasetId+start]',
  scenarioCache: 'key, lastAccessed',
  analysisCache: 'key, lastAccessed',
  notes: 'id, [profileId+ownerType+ownerId]',
  bookmarks: 'id, [profileId+targetType]',
  achievements: 'id, [profileId+unlockedAt]',
  searchHistory: 'id, [profileId+at]',
} as const satisfies Record<TableNameV1, string>;

/** Schema version 2 (v0.9.0) adds the Learning Lab's runs. */
export const STORES_V2 = {
  ...STORES_V1,
  labRuns: 'id, [profileId+finishedAt], [profileId+lab], [profileId+status]',
} as const satisfies Record<TableNameV2, string>;

/** Schema version 3 (v0.13.0) adds active time per day, for goals and streaks. */
export const STORES_V3 = {
  ...STORES_V2,
  activity: 'id, [profileId+day]',
} as const satisfies Record<TableNameV3, string>;

/**
 * Schema version 4 (v1.0.0, Phase 14) adds the artifacts: the generated documents, their revisions and the export
 * log. Revisions and exports are found by artifact; the library lists by last update and by template.
 */
export const STORES_V4 = {
  ...STORES_V3,
  artifacts: 'id, [profileId+updatedAt], [profileId+templateId], *tags',
  artifactRevisions: 'id, [artifactId+revision], profileId',
  artifactExports: 'id, [profileId+createdAt], artifactId',
} as const satisfies Record<TableName, string>;
