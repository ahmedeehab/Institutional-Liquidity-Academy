/**
 * Flashcard decks: every card is filed under its library's deck (`library:<id>`); a review can take one library, one
 * concept or every due card. Builds the schedulable cards the queue engine orders from the chunk and stored memory.
 */

import type { PracticeConceptChunk } from '@/content-runtime/library-types';
import { conceptLibrary } from '@/content-runtime/nav-catalog';
import type { CardStateRecord } from '@/db/records';
import { LIBRARY_IDS, type CardId, type DeckId, type LibraryId } from '@/engines/core';
import type { SchedulableCard } from '@/engines/srs';
import type { PracticeScope } from '@/lib/practice-content';

export const libraryDeckId = (library: LibraryId): DeckId => `library:${library}`;

/** A deck parameter as a practice scope: "all", "library:<id>" or "concept:<id>". */
export function deckScope(param: string | null): PracticeScope | null {
  if (param === null || param === '' || param === 'all') return { kind: 'all' };
  const [kind, id = ''] = param.split(':', 2);
  if (kind === 'library' && (LIBRARY_IDS as readonly string[]).includes(id))
    return { kind: 'library', library: id as LibraryId };
  if (kind === 'concept' && conceptLibrary(id) !== null) return { kind: 'concept', concept: id };
  return null;
}

export interface DeckCard {
  cardId: CardId;
  conceptId: string;
  conceptTitle: string;
  library: LibraryId;
  item: PracticeConceptChunk['cards'][number];
}

/** Every card of the concepts, in curriculum order (the chunk order). */
export function deckCards(concepts: readonly PracticeConceptChunk[]): DeckCard[] {
  return concepts.flatMap((concept) =>
    concept.cards.map((item) => ({
      cardId: item.id,
      conceptId: concept.id,
      conceptTitle: concept.title,
      library: concept.library,
      item,
    })),
  );
}

export function schedulableCards(
  cards: readonly DeckCard[],
  states: ReadonlyMap<string, CardStateRecord>,
): SchedulableCard[] {
  return cards.map((card, index) => {
    const state = states.get(card.cardId);
    return {
      cardId: card.cardId,
      deckId: libraryDeckId(card.library),
      conceptIds: card.item.conceptIds.length > 0 ? card.item.conceptIds : [card.conceptId],
      siblingGroup: card.item.siblingGroup,
      memory: state?.memory ?? null,
      suspended: state?.suspended ?? false,
      buriedUntil: state?.buriedUntil ?? null,
      curriculumOrder: index,
    };
  });
}
