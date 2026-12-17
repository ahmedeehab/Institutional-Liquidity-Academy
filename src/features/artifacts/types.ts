/** Build-time data for the artifact pages: where the runtime chunks are. */

import type { LibraryId } from '@/engines/core';

export interface ArtifactsPageData {
  contentVersion: string;
  /** Guide chunk URL per library (null before the first content compile). */
  guides: Record<LibraryId, string> | null;
  /** The concept catalog and rubric chunk. */
  catalog: string | null;
  /** Practice chunk URL per library (questions and cards). */
  practice: Record<LibraryId, string> | null;
}

/** A concept as the builder's picker shows it (from the navigation manifest every page already has). */
export interface ArtifactConcept {
  id: string;
  title: string;
  library: LibraryId;
}
