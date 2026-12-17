/**
 * Learning records: the learning record store, mastery, lesson progress, quiz attempts, achievements, active time.
 */

import type {
  AchievementId,
  AttemptId,
  Fraction,
  IsoDate,
  LessonId,
  ModuleId,
  ProfileId,
  QuestionId,
  QuizId,
  SectionId,
  TrackId,
  Uuid,
  UtcMs,
} from '@/engines/core';
import type { QuizMode } from '@/engines/content';
import type { ConceptMastery, MasteryLevel } from '@/engines/mastery';
import type { LessonStatus } from '@/engines/paths';
import type { LearningStatement } from '@/engines/progress/statements';
import type { ActivityArea } from '@/engines/progress/types';
import type { AssembledQuiz, QuizResult, ScoredResponse } from '@/engines/quiz';

export { LEARNING_OBJECT_TYPES, LEARNING_SOURCES, LEARNING_VERBS } from '@/engines/progress/statements';
export type {
  LearningContext,
  LearningObjectType,
  LearningResult,
  LearningSource,
  LearningVerb,
} from '@/engines/progress/statements';

/**
 * xAPI-style statement: actor (profile) – verb – object – result – context. Append-only; `conceptIds` is top level
 * for the multi-entry index.
 */
export interface ProgressEventRecord extends LearningStatement {
  id: Uuid;
  profileId: ProfileId;
}

/** Derived from progressEvents; id = "profileId:conceptId". */
export interface MasteryRecord extends ConceptMastery {
  id: string;
  profileId: ProfileId;
  level: MasteryLevel;
}

/** id = "profileId:lessonId". */
export interface LessonProgressRecord {
  id: string;
  profileId: ProfileId;
  lessonId: LessonId;
  moduleId: ModuleId;
  trackId: TrackId;
  status: LessonStatus;
  sectionsDone: SectionId[];
  percent: Fraction;
  lastSectionId: SectionId | null;
  timeSpentMs: number;
  checkpointResults: Record<QuestionId, boolean>;
  startedAt: UtcMs;
  completedAt: UtcMs | null;
  updatedAt: UtcMs;
}

export interface QuizAttemptRecord {
  id: AttemptId;
  profileId: ProfileId;
  quizId: QuizId | null;
  mode: QuizMode;
  status: 'in-progress' | 'finished' | 'abandoned';
  /** The exact items shown, including scenario refs, so the attempt can be reviewed later. */
  assembled: AssembledQuiz;
  responses: ScoredResponse[];
  result: QuizResult | null;
  startedAt: UtcMs;
  finishedAt: UtcMs | null;
  updatedAt: UtcMs;
}

/** Per question or template; id = "profileId:questionKey". */
export interface QuestionStatsRecord {
  id: string;
  profileId: ProfileId;
  questionKey: string;
  attempts: number;
  correct: number;
  averageTimeMs: number;
  lastSeen: UtcMs;
}

/** id = "profileId:achievementId". */
export interface AchievementRecord {
  id: string;
  profileId: ProfileId;
  achievementId: AchievementId;
  unlockedAt: UtcMs;
}

/**
 * Active time on one calendar day in the profile's time zone; id = "profileId:day". Written by the activity clock,
 * which counts time only while the app is visible and in use (Blueprint §16.3).
 */
export interface ActivityDayRecord {
  id: string;
  profileId: ProfileId;
  day: IsoDate;
  activeMs: number;
  byArea: Partial<Record<ActivityArea, number>>;
  /** The daily goal when the day was last written: a later change of goal does not rewrite past days. */
  goalMinutes: number;
  firstAt: UtcMs;
  lastAt: UtcMs;
  updatedAt: UtcMs;
}
