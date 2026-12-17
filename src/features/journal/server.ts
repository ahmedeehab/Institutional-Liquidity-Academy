/**
 * Build-time data for the journal's pages, read from the compiled library index. Server components only.
 */

import { libraryIndex } from '@/content-runtime/library.server';
import type { JournalPageData } from './types';

/** The journal's content: null when the library was compiled without the house rubric. */
export function journalPageData(): JournalPageData | null {
  const index = libraryIndex();
  if (!index.grading) return null;
  const concepts = index.concepts.flatMap((card) =>
    card.library ? [{ id: card.id, title: card.title, library: card.library }] : [],
  );
  return {
    setups: concepts
      .filter((concept) => concept.library === 'entry-models' || concept.library === 'a-plus-models')
      .map((concept) => ({ id: concept.id, title: concept.title }))
      .sort((a, b) => a.title.localeCompare(b.title)),
    concepts: concepts.sort((a, b) => a.title.localeCompare(b.title)),
    rubric: index.grading,
  };
}
