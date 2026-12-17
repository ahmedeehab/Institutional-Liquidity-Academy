/**
 * Curriculum model: Domain → Track → Module → Lesson → Section (Blueprint §9).
 */

import type {
  AchievementId,
  ConceptId,
  ContentStatus,
  DeckId,
  DomainId,
  DrillId,
  ExampleArchetype,
  LessonId,
  Markdown,
  ModuleId,
  Percent,
  QuizId,
  SectionId,
  TrackId,
} from '../core';
import type { UnlockRule } from '../paths';
import type { QuizBlueprint } from './questions';

/** domains/<id>.yaml */
export interface Domain {
  id: DomainId;
  title: string;
  description: Markdown;
  order: number;
  icon: string;
}

export const TRACK_LEVELS = ['foundation', 'intermediate', 'advanced', 'professional'] as const;
export type TrackLevel = (typeof TRACK_LEVELS)[number];

/** tracks/<track>/track.yaml */
export interface Track {
  id: TrackId;
  slug: string;
  title: string;
  level: TrackLevel;
  description: Markdown;
  outcomes: string[];
  moduleIds: ModuleId[];
  prerequisites: TrackId[];
  estimatedHours: number;
  badge: { id: AchievementId; title: string; icon: string };
  order: number;
  status: ContentStatus;
}

export interface ModuleAssessmentSpec {
  quizId: QuizId | null;
  blueprint: QuizBlueprint | null;
  passScore: Percent;
  /** Failed and trap are required by default (Blueprint §9.4). */
  requiredArchetypes: ExampleArchetype[];
  minConditions: number;
}

/** tracks/<track>/<module>/module.yaml */
export interface Module {
  id: ModuleId;
  trackId: TrackId;
  slug: string;
  title: string;
  objectives: string[];
  conceptIds: ConceptId[];
  lessonIds: LessonId[];
  assessment: ModuleAssessmentSpec;
  unlock: UnlockRule | null;
  estimatedMinutes: number;
  order: number;
  status: ContentStatus;
}

export const LESSON_TYPES = ['concept', 'walkthrough', 'case-study', 'lab', 'drill', 'review'] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

export const SECTION_KINDS = ['explain', 'visualize', 'compare', 'conditions', 'mtf', 'practice', 'summary'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export interface PracticeLinks {
  quizIds: QuizId[];
  deckIds: DeckId[];
  drillIds: DrillId[];
}

/** Front matter of tracks/<track>/<module>/<lesson>.md; sections map in order to the body's ## headings. */
export interface LessonFrontMatter {
  id: LessonId;
  slug: string;
  title: string;
  type: LessonType;
  conceptIds: ConceptId[];
  objectives: string[];
  estimatedMinutes: number;
  practice: PracticeLinks;
  archetypesCovered: ExampleArchetype[];
  sections: { id: SectionId; kind: SectionKind }[];
  order: number;
  status: ContentStatus;
}
