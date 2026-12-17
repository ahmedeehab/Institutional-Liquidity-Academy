/** Journal pages (Blueprint §15): what they read from the compiled library at build time, and their view state. */

import type { ConceptId, LibraryId } from '@/engines/core';
import type { GradingRubric } from '@/engines/grading/types';

export interface JournalConceptOption {
  id: ConceptId;
  title: string;
  library: LibraryId;
}

/** What every journal page needs from the compiled library. */
export interface JournalPageData {
  /** Setups to tag: the entry models and A+ models. */
  setups: { id: ConceptId; title: string }[];
  /** Concepts a trade can be linked to. */
  concepts: JournalConceptOption[];
  /** The house A+ rubric: the checklist of an entry without a playbook, which grades the setup. */
  rubric: GradingRubric;
}

/** The journal's tabs (Blueprint §4): entries, the calendar and the reviews. */
export const JOURNAL_VIEWS = ['entries', 'calendar', 'reviews'] as const;
export type JournalView = (typeof JOURNAL_VIEWS)[number];
