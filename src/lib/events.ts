/**
 * Typed in-app event bus (Blueprint §6.5). Features never import each other; they emit events,
 * and listeners (mainly the progress tracker) react with their own writes.
 */

import type {
  AttemptId,
  CardId,
  ConceptId,
  DrillId,
  EntryId,
  ExampleArchetype,
  LessonId,
  MarketCondition,
  Percent,
  PlaybookVersionId,
  ProfileId,
  QuestionId,
  QuizId,
  RMultiple,
  SimSessionId,
  TradeId,
  UtcMs,
} from '@/engines/core';
import type { LearningSource } from '@/engines/progress/types';
import type { Rating } from '@/engines/srs';

export interface AppEventMap {
  'lesson.completed': { lessonId: LessonId; conceptIds: ConceptId[]; durationMs: number };
  /** A lesson was opened or completed: lesson lists update their ticks. */
  'lesson.progress': { lessonId: string; status: 'not-started' | 'in-progress' | 'completed' };
  'checkpoint.answered': { lessonId: LessonId; questionId: QuestionId; correct: boolean; conceptIds: ConceptId[] };
  'quiz.finished': {
    attemptId: AttemptId;
    quizId: QuizId | null;
    score: Percent;
    passed: boolean | null;
    conceptBreakdown: Record<ConceptId, { correct: number; total: number }>;
  };
  'card.reviewed': { cardId: CardId; rating: Rating; conceptIds: ConceptId[] };
  'drill.scored': {
    drillId: DrillId;
    score: Percent;
    archetype: ExampleArchetype | null;
    condition: MarketCondition | null;
    conceptIds: ConceptId[];
  };
  'trade.closed': {
    sessionId: SimSessionId;
    tradeId: TradeId;
    processScore: Percent | null;
    rMultiple: RMultiple;
    conceptIds: ConceptId[];
    playbookVersionId: PlaybookVersionId | null;
  };
  'journal.saved': { entryId: EntryId };
  /** A statement was added to the learning record: the progress tracker updates mastery and achievements. */
  'progress.recorded': { source: LearningSource; conceptIds: ConceptId[] };
  /** Something achievements count changed outside the learning record: a session ended, a playbook was scanned. */
  'progress.dirty': { reason: 'simulator' | 'playbook-scan' | 'journal-review' };
  /** The day's active time was written (the activity clock flushes about once a minute). */
  'activity.flushed': { day: string; activeMs: number; previousMs: number; goalMinutes: number };
  /** A playbook version was saved (the search index will list it). */
  'playbook.saved': { playbookId: string; versionId: PlaybookVersionId; version: number };
  'profile.switched': { profileId: ProfileId };
  'content.updated': { contentVersion: string };
  'sw.update-ready': { version: string };
}

export type AppEventName = keyof AppEventMap;

export interface AppEvent<K extends AppEventName = AppEventName> {
  name: K;
  payload: AppEventMap[K];
  at: UtcMs;
}

export interface EventBus {
  emit<K extends AppEventName>(name: K, payload: AppEventMap[K]): void;
  on<K extends AppEventName>(name: K, handler: (event: AppEvent<K>) => void): () => void;
}
