/** What the Learning Lab's pages pass to their client components. */

import type { LabChunkIndex } from '@/content-runtime/library-types';
import type { ContentNode } from '@/engines/content';
import type { ConceptId, LibraryId } from '@/engines/core';
import type { GradeFactorId } from '@/engines/grading/types';
import type { LabId, LabLevel } from '@/engines/lab/types';

/** One lab as its pages describe it. */
export interface LabGuide {
  id: LabId;
  title: string;
  /** The imperative on buttons ("Map", "Plan"). */
  verb: string;
  summary: string;
  instructions: ContentNode[];
  scoring: ContentNode[];
  tip: ContentNode[];
  /** Concepts that support the lab. */
  conceptCount: number;
}

export interface LabLevelInfo {
  id: LabLevel;
  title: string;
  summary: string;
}

/** A concept a run can be limited to. */
export interface LabConceptOption {
  id: ConceptId;
  title: string;
  library: LibraryId;
}

/** Everything the player and the review need besides the chunks' own content. */
export interface LabPageData {
  version: string;
  labs: LabGuide[];
  levels: LabLevelInfo[];
  chunks: LabChunkIndex;
  /** Each rubric factor's rule, for the grade lab. */
  factorRules: Partial<Record<GradeFactorId, ContentNode[]>>;
}
