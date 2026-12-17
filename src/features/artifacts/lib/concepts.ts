/** The concepts the picker offers: every concept a library shows, from the navigation manifest (no page data needed). */

import { conceptLibrary, navConcepts } from '@/content-runtime/nav-catalog';
import { LIBRARY_IDS } from '@/engines/core';
import type { ArtifactConcept } from '../types';

let cached: ArtifactConcept[] | null = null;

export function pickerConcepts(): ArtifactConcept[] {
  if (!cached) {
    const order = new Map(LIBRARY_IDS.map((id, index) => [id, index]));
    cached = navConcepts()
      .flatMap((concept) => {
        const library = conceptLibrary(concept.id);
        return library ? [{ id: concept.id, title: concept.title, library }] : [];
      })
      .sort((a, b) => (order.get(a.library) ?? 0) - (order.get(b.library) ?? 0));
  }
  return cached;
}
