/**
 * Build-time data for the progress pages, read from the compiled library index. Server components only.
 */

import { conceptCards } from '@/content-runtime/library.server';
import { DOMAIN_IDS } from '@/engines/core';
import type { ProgressPageData } from './types';

/** The concepts the libraries show, with their domains and prerequisites as indexes (a few KB in the page). */
export function progressPageData(): ProgressPageData {
  const cards = conceptCards().filter((card) => card.library !== null);
  const index = new Map(cards.map((card, position) => [card.id, position]));
  return {
    concepts: cards.map((card) => ({
      id: card.id,
      library: card.library!,
      domains: card.domainIds.map((domain) => DOMAIN_IDS.indexOf(domain)).filter((position) => position >= 0),
      prerequisites: card.prerequisites.flatMap((id) => {
        const position = index.get(id);
        return position === undefined ? [] : [position];
      }),
      classification: card.classification,
    })),
  };
}
