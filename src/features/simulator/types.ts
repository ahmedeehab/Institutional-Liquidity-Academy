/** Simulator pages: the data they read at build time. */

import type { LabChunkIndex } from '@/content-runtime/library-types';
import type { ConceptId, LibraryId } from '@/engines/core';
import type { GradingParams } from '@/engines/grading/types';
import type { LabId, LabLevel } from '@/engines/lab/types';

export interface SimConceptOption {
  id: ConceptId;
  title: string;
  library: LibraryId;
  /** The labs the concept supports; a concept with `plan` has a setup to trade. */
  labs: LabId[];
}

export interface SimLevelInfo {
  id: LabLevel;
  title: string;
  summary: string;
}

/** What every simulator page needs from the compiled library. */
export interface SimulatorPageData {
  /** Runtime content: the scenario inputs and each library's recipes (the Learning Lab's chunks). */
  chunks: LabChunkIndex;
  generatorVersion: string;
  /** The concepts a session can generate (those in the runtime chunks). */
  concepts: SimConceptOption[];
  levels: SimLevelInfo[];
  /** The house rubric's thresholds, with which the ticket reads the market for a playbook's rules (null without it). */
  gradingParams: GradingParams | null;
}
