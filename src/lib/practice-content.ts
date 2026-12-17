/**
 * The practice content in the browser: loads the per-library practice chunks (questions, cards, their Markdown and
 * the recipes the Chart Lab draws), and resolves the scopes quizzes and decks are built from. Chunks are fetched once
 * and cached by the service worker, so practice works offline after the first visit.
 */

import { loadPracticeLibrary } from '@/content-runtime/chunks';
import type { PracticeChunkIndex, PracticeConceptChunk } from '@/content-runtime/library-types';
import { conceptLibrary, navManifest } from '@/content-runtime/nav-catalog';
import { LIBRARY_IDS, type LibraryId } from '@/engines/core';
import type { ContentNode } from '@/engines/content';

/** What a quiz or a deck draws from: everything, a library, a concept, or a list of concepts (a module's). */
export type PracticeScope =
  | { kind: 'all' }
  | { kind: 'library'; library: LibraryId }
  | { kind: 'concept'; concept: string }
  | { kind: 'concepts'; ids: string[]; title: string };

export function scopeFromParam(value: string | null): PracticeScope | null {
  if (value === null || value === '' || value === 'all') return { kind: 'all' };
  const [kind, id = ''] = value.split(':', 2);
  if (kind === 'library' && (LIBRARY_IDS as readonly string[]).includes(id))
    return { kind: 'library', library: id as LibraryId };
  if (kind === 'concept' && conceptLibrary(id)) return { kind: 'concept', concept: id };
  return null;
}

/** The concept ids a scope covers (null: every concept of the loaded libraries). */
export function scopeConcepts(scope: PracticeScope): string[] | null {
  if (scope.kind === 'concept') return [scope.concept];
  if (scope.kind === 'concepts') return scope.ids.filter((id) => conceptLibrary(id) !== null);
  return null;
}

/** The libraries whose chunks a scope needs. */
export function scopeLibraries(scope: PracticeScope): LibraryId[] {
  if (scope.kind === 'library') return [scope.library];
  const concepts = scopeConcepts(scope);
  if (concepts === null) return [...LIBRARY_IDS];
  return [...new Set(concepts.map(conceptLibrary).filter((library): library is LibraryId => library !== null))];
}

/** A short title for a scope. */
export function scopeTitle(scope: PracticeScope, libraryLabels: Record<LibraryId, string>): string {
  switch (scope.kind) {
    case 'all':
      return 'Every library';
    case 'library':
      return libraryLabels[scope.library];
    case 'concept':
      return navManifest.concepts.find((concept) => concept.id === scope.concept)?.title ?? scope.concept;
    case 'concepts':
      return scope.title;
  }
}

/** Loads the concepts of a scope from the practice chunks. */
export async function loadScopeConcepts(
  chunks: PracticeChunkIndex,
  scope: PracticeScope,
): Promise<PracticeConceptChunk[]> {
  const libraries = await Promise.all(scopeLibraries(scope).map((id) => loadPracticeLibrary(chunks.libraries[id])));
  const all = libraries.flatMap((library) => library.concepts);
  const wanted = scopeConcepts(scope);
  return wanted === null ? all : all.filter((concept) => wanted.includes(concept.id));
}

/** The Markdown of several concepts' questions and cards, merged. */
export function mergedMarkdown(concepts: readonly PracticeConceptChunk[]): Record<string, ContentNode[]> {
  return Object.assign({}, ...concepts.map((concept) => concept.md)) as Record<string, ContentNode[]>;
}

/** A stable number from a string (for seeds of daily quizzes and decks). */
export function seedFromText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
