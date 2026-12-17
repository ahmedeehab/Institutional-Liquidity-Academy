/** Practice: quizzes, flashcards and drills (v1.0). */

import type { LabChunkIndex, PracticeChunkIndex } from '@/content-runtime/library-types';
import type { LibraryId } from '@/engines/core';

export interface PracticePageData {
  chunks: PracticeChunkIndex | null;
  labChunks: LabChunkIndex | null;
  libraries: { id: LibraryId; label: string; concepts: number; questions: number; cards: number }[];
  concepts: { id: string; title: string; library: LibraryId | null }[];
}
