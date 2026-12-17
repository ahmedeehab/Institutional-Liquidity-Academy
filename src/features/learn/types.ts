/** The curriculum pages: tracks, modules, lessons and module assessments (v1.0). */

import type { LessonType, TrackLevel } from '@/engines/content';

export interface LessonListItem {
  id: string;
  title: string;
  type: LessonType;
  minutes: number;
  order: number;
}

export interface ModuleView {
  id: string;
  trackId: string;
  title: string;
  summary: string;
  order: number;
  lessons: LessonListItem[];
  minutes: number;
  /** How the module is assessed: a quiz on its concepts, Learning Lab runs in its conditions, or nothing. */
  assessment: 'quiz' | 'lab' | 'none';
}

export interface TrackView {
  id: string;
  title: string;
  summary: string;
  level: TrackLevel;
  order: number;
  hours: number;
  modules: ModuleView[];
}
