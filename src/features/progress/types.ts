/** Progress pages (Blueprint §16.3): views, build-time data and the model the views share. */

import type { ConceptId, IsoDate, LiquidityClass, LibraryId } from '@/engines/core';
import type { ConceptMastery, DomainMastery, LevelReached } from '@/engines/mastery/types';
import type { LoadedProgress } from '@/lib/progress-sources';
import type {
  AchievementStatus,
  DayTotals,
  ProgressConcept,
  ProgressFacts,
  StreakSummary,
} from '@/engines/progress/types';

export const PROGRESS_VIEWS = [
  'overview',
  'mastery',
  'practice',
  'recognition',
  'simulator',
  'journal',
  'activity',
  'achievements',
] as const;
export type ProgressView = (typeof PROGRESS_VIEWS)[number];

/**
 * A concept as the page receives it: compact, since the titles come from the navigation manifest every page already
 * carries. Domains are indexes into DOMAIN_IDS, prerequisites indexes into the same list.
 */
export interface ProgressConceptRow {
  id: ConceptId;
  library: LibraryId;
  domains: number[];
  prerequisites: number[];
  classification: LiquidityClass;
}

export interface ProgressPageData {
  concepts: ProgressConceptRow[];
}

/** The active profile's settings the pages compute with. */
export interface ProgressProfile {
  status: 'loading' | 'ready' | 'no-profile' | 'error';
  profileId: string | null;
  zone: string;
  goalMinutes: number;
}

/** Everything the views share, computed once from the loaded sources. */
export interface ProgressModel {
  loaded: LoadedProgress;
  now: number;
  today: IsoDate;
  zone: string;
  goalMinutes: number;
  concepts: ProgressConcept[];
  conceptById: ReadonlyMap<ConceptId, ProgressConcept>;
  mastery: ReadonlyMap<ConceptId, ConceptMastery>;
  reached: LevelReached[];
  domains: DomainMastery[];
  streak: StreakSummary;
  /** The days with a statement before time tracking began. */
  legacy: ReadonlySet<IsoDate>;
  totals: ReadonlyMap<IsoDate, DayTotals>;
  facts: ProgressFacts;
  achievements: AchievementStatus[];
}
