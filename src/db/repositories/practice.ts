/** Flashcard decks, user cards, FSRS states and review logs. */

import type { CardId, DeckId, ProfileId, UtcMs } from '@/engines/core';
import { compositeId } from '@/lib/ids';
import { stampWrite } from '../record-meta';
import type { CardStateRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { guard, liveOnly, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { CardRepository } from './types';

function isAvailable(state: CardStateRecord, at: UtcMs): boolean {
  return !state.suspended && (state.buriedUntil === null || state.buriedUntil <= at);
}

export function createCardRepository(db: IlaDatabase, clock: Clock): CardRepository {
  return {
    decks: (profileId: ProfileId) =>
      guard(async () =>
        liveOnly(
          await db.decks.where('[profileId+source]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray(),
        ),
      ),
    putDeck: (deck) =>
      guard(async () => {
        await db.transaction('rw', db.decks, async () => {
          await db.decks.put(stampWrite(deck, await db.decks.get(deck.id), clock()));
        });
      }),
    userCards: (profileId: ProfileId, deckId: DeckId) =>
      guard(async () => liveOnly(await db.userCards.where('[profileId+deckId]').equals([profileId, deckId]).toArray())),
    putUserCard: (card) =>
      guard(async () => {
        await db.transaction('rw', db.userCards, async () => {
          await db.userCards.put(stampWrite(card, await db.userCards.get(card.id), clock()));
        });
      }),
    states: (profileId: ProfileId, cardIds: CardId[]) =>
      guard(async () => {
        const records = await db.cardStates.bulkGet(cardIds.map((cardId) => compositeId(profileId, cardId)));
        return records.filter((record) => record !== undefined);
      }),
    due: (profileId: ProfileId, before: UtcMs, deckId: DeckId | null, limit: number) =>
      guard(() => {
        const collection =
          deckId === null
            ? db.cardStates.where('[profileId+due]').between([profileId, MIN_KEY], [profileId, before], true, true)
            : db.cardStates
                .where('[profileId+deckId+due]')
                .between([profileId, deckId, MIN_KEY], [profileId, deckId, before], true, true);
        return collection
          .filter((state) => isAvailable(state, before))
          .limit(limit)
          .toArray();
      }),
    recordReview: (state, log) =>
      guard(async () => {
        await db.transaction('rw', db.cardStates, db.reviewLogs, async () => {
          await db.cardStates.put(state);
          await db.reviewLogs.add(log);
        });
      }),
  };
}
