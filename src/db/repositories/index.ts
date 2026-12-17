/**
 * Repository implementations. Features use these interfaces and never touch Dexie tables directly,
 * so storage can change, or gain sync, without touching feature code.
 */

import type { AnalysisCacheRecord, ScenarioCacheRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { createAttachmentRepository } from './attachments';
import { createCacheRepository } from './caches';
import { createJournalRepository } from './journal';
import { createLabRunRepository } from './lab';
import { createArtifactRepository } from './artifacts';
import {
  createAchievementRepository,
  createActivityRepository,
  createLessonProgressRepository,
  createMasteryRepository,
  createProgressRepository,
  createQuizRepository,
} from './learning';
import { createDatasetRepository, type DatasetRepositoryWithChunks } from './market-data';
import { createBookmarkRepository, createNoteRepository } from './personal';
import { createPlaybookRepository } from './playbooks';
import { createCardRepository } from './practice';
import { createProfileRepository, createSettingsRepository } from './profile-settings';
import type { Clock } from './shared';
import { createSimulatorRepository } from './simulator';
import type {
  AchievementRepository,
  ActivityRepository,
  AttachmentRepository,
  BookmarkRepository,
  CacheRepository,
  CardRepository,
  JournalRepository,
  LabRunRepository,
  ArtifactRepository,
  LessonProgressRepository,
  MasteryRepository,
  NoteRepository,
  PlaybookRepository,
  ProfileRepository,
  ProgressRepository,
  QuizRepository,
  SettingsRepository,
  SimulatorRepository,
} from './types';

export * from './types';
export { EMPTY_TRADE_FILTER, JOURNAL_CONFLICT, matchesTradeFilter } from './journal';
export { PLAYBOOK_CONFLICT } from './playbooks';
export { evictCaches } from './caches';
export { sliceChunks, type DatasetRepositoryWithChunks } from './market-data';

export interface Repositories {
  profiles: ProfileRepository;
  settings: SettingsRepository;
  progress: ProgressRepository;
  mastery: MasteryRepository;
  lessonProgress: LessonProgressRepository;
  quizzes: QuizRepository;
  labRuns: LabRunRepository;
  cards: CardRepository;
  journal: JournalRepository;
  attachments: AttachmentRepository;
  playbooks: PlaybookRepository;
  simulator: SimulatorRepository;
  datasets: DatasetRepositoryWithChunks;
  scenarioCache: CacheRepository<ScenarioCacheRecord>;
  analysisCache: CacheRepository<AnalysisCacheRecord>;
  notes: NoteRepository;
  bookmarks: BookmarkRepository;
  achievements: AchievementRepository;
  activity: ActivityRepository;
  artifacts: ArtifactRepository;
}

export function createRepositories(db: IlaDatabase, clock: Clock = Date.now): Repositories {
  return {
    profiles: createProfileRepository(db, clock),
    settings: createSettingsRepository(db, clock),
    progress: createProgressRepository(db),
    mastery: createMasteryRepository(db),
    lessonProgress: createLessonProgressRepository(db),
    quizzes: createQuizRepository(db),
    labRuns: createLabRunRepository(db),
    cards: createCardRepository(db, clock),
    journal: createJournalRepository(db, clock),
    attachments: createAttachmentRepository(db),
    playbooks: createPlaybookRepository(db, clock),
    simulator: createSimulatorRepository(db, clock),
    datasets: createDatasetRepository(db, clock),
    scenarioCache: createCacheRepository(db.scenarioCache, clock),
    analysisCache: createCacheRepository(db.analysisCache, clock),
    notes: createNoteRepository(db, clock),
    bookmarks: createBookmarkRepository(db),
    achievements: createAchievementRepository(db),
    activity: createActivityRepository(db),
    artifacts: createArtifactRepository(db, clock),
  };
}
