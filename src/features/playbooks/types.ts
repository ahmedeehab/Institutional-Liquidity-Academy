/** What the playbook pages receive at build time. */

import type { LabChunkIndex } from '@/content-runtime/library-types';
import type { ContentNode, PlaybookTemplate } from '@/engines/content';
import type { LibraryId } from '@/engines/core';
import type { GradingParams } from '@/engines/grading/types';

/** A library setup a playbook can name. */
export interface PlaybookConceptOption {
  id: string;
  title: string;
  library: LibraryId;
  /** The concept's markets have a setup to trade (a retrace after the take), so a scan can play them. */
  tradable: boolean;
}

export interface PlaybooksPageData {
  /** The starter templates: on the list and in the builder (which starts from one); empty on the other pages. */
  templates: PlaybookTemplate[];
  /** Each template's description, compiled: on the list only. */
  descriptions: Record<string, ContentNode[]>;
  /** Library setups: entry and A+ models first, then the other tradable concepts, then the rest. */
  concepts: PlaybookConceptOption[];
  /** The house rubric's thresholds: a scan reads its markets with them (R59). */
  gradingParams: GradingParams;
  /** The runtime chunks with the recipes a scan generates its markets from. */
  labChunks: LabChunkIndex | null;
  generatorVersion: string;
}
