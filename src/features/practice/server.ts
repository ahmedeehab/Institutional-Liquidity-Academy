/** Build-time data for the practice pages: the chunk index and the size of each library's question and card set. */

import { libraryIndex } from '@/content-runtime/library.server';
import { LIBRARY_LABELS } from '@/config/labels';
import { LIBRARY_IDS, type LibraryId } from '@/engines/core';
import type { PracticePageData } from './types';

export function practicePageData(): PracticePageData {
  const index = libraryIndex();
  const libraries = LIBRARY_IDS.map((id: LibraryId) => {
    const concepts = index.concepts.filter((card) => card.library === id);
    return {
      id,
      label: LIBRARY_LABELS[id],
      concepts: concepts.length,
      questions: concepts.reduce((sum, card) => sum + card.questionCount, 0),
      cards: concepts.reduce((sum, card) => sum + card.cardCount, 0),
    };
  });
  return {
    chunks: index.practice,
    labChunks: index.lab?.chunks ?? null,
    libraries,
    concepts: index.concepts.map((card) => ({ id: card.id, title: card.title, library: card.library })),
  };
}
