/**
 * Build-time data for the simulator's pages, read from the compiled library index. Server components only.
 */

import { libraryIndex } from '@/content-runtime/library.server';
import type { SimulatorPageData } from './types';

/** The simulator's content: null when the library was compiled without the lab's runtime chunks. */
export function simulatorPageData(): SimulatorPageData | null {
  const index = libraryIndex();
  if (!index.lab) return null;
  return {
    chunks: index.lab.chunks,
    generatorVersion: index.generatorVersion,
    // The runtime chunks carry the recipes of concepts with a lab: those are the ones a session can generate.
    concepts: index.concepts.flatMap((card) =>
      card.library && card.labs.length > 0
        ? [{ id: card.id, title: card.title, library: card.library, labs: card.labs }]
        : [],
    ),
    levels: index.lab.levels,
    // The rubric's thresholds read the market for a playbook's rules at the ticket (Phase 12, R66).
    gradingParams: index.grading?.params ?? null,
  };
}
