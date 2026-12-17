/**
 * Learning progress: each library's concepts by mastery level, and how much of it has been opened, practised and
 * made proficient.
 */

import { LIBRARY_IDS, type ConceptId } from '../core';
import { levelCounts } from '../mastery/analysis';
import { atLeast } from '../mastery/model';
import type { ConceptMastery } from '../mastery/types';
import type { LibraryProgress, ProgressConcept } from './types';

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function libraryProgress(
  concepts: readonly ProgressConcept[],
  mastery: ReadonlyMap<ConceptId, ConceptMastery>,
): LibraryProgress[] {
  return LIBRARY_IDS.map((library) => {
    const ids = concepts.filter((concept) => concept.library === library).map((concept) => concept.id);
    const byLevel = levelCounts(ids, mastery);
    let explored = 0;
    let practised = 0;
    let proficient = 0;
    for (const id of ids) {
      const level = mastery.get(id)?.level ?? 'unseen';
      if (atLeast(level, 'introduced')) explored++;
      if (atLeast(level, 'practising')) practised++;
      if (atLeast(level, 'proficient')) proficient++;
    }
    return {
      library,
      concepts: ids.length,
      byLevel,
      explored: share(explored, ids.length),
      practised: share(practised, ids.length),
      proficient: share(proficient, ids.length),
    };
  });
}

/** The whole catalogue's level counts. */
export function overallLevels(concepts: readonly ProgressConcept[], mastery: ReadonlyMap<ConceptId, ConceptMastery>) {
  return levelCounts(
    concepts.map((concept) => concept.id),
    mastery,
  );
}
