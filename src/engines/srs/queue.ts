/**
 * The review queue of a flashcard session: learning cards that are due first, then reviews that are due (most
 * overdue first), then new cards in curriculum order up to the daily allowance, interleaved so that no more than a
 * few cards of one concept come in a row. Pure: the caller passes the cards with their stored memory.
 */

import type { UtcMs } from '../core';
import { DEFAULT_DECK_SETTINGS } from './scheduler';
import type { DeckSettings, QueueKind, ReviewQueueItem, ReviewSessionPlan, SchedulableCard } from './types';

export interface QueueOptions {
  now: UtcMs;
  settings?: DeckSettings;
  /** New cards already introduced today (they count against the daily allowance). */
  newSeenToday?: number;
  /** Cram: every card of the deck, scheduling untouched. */
  cram?: boolean;
}

function kindOf(card: SchedulableCard): QueueKind {
  if (!card.memory || card.memory.state === 'new') return 'new';
  return card.memory.state === 'review' ? 'review' : 'learning';
}

/** Reorders items so that at most `limit` of the same first concept come in a row, keeping the order otherwise. */
export function interleave(items: ReviewQueueItem[], limit: number): ReviewQueueItem[] {
  const pending = [...items];
  const out: ReviewQueueItem[] = [];
  while (pending.length > 0) {
    const run = out.slice(-limit).map((item) => item.conceptIds[0] ?? '');
    const blocked = limit > 0 && run.length === limit && run.every((concept) => concept === run[0]) ? run[0] : null;
    const index = pending.findIndex((item) => (item.conceptIds[0] ?? '') !== blocked);
    out.push(pending.splice(index === -1 ? 0 : index, 1)[0]!);
  }
  return out;
}

export function buildReviewQueue(cards: SchedulableCard[], options: QueueOptions): ReviewSessionPlan {
  const settings = options.settings ?? DEFAULT_DECK_SETTINGS;
  const { now } = options;
  const live = cards.filter((card) => !card.suspended && (card.buriedUntil === null || card.buriedUntil <= now));
  const item = (card: SchedulableCard): ReviewQueueItem => ({
    cardId: card.cardId,
    deckId: card.deckId,
    kind: kindOf(card),
    due: card.memory?.due ?? now,
    conceptIds: card.conceptIds,
  });

  if (options.cram) {
    const items = interleave(
      [...live].sort((a, b) => a.curriculumOrder - b.curriculumOrder).map(item),
      settings.maxSameConceptInARow,
    );
    return { generatedAt: now, items, counts: countKinds(items), cram: true };
  }

  const learning = live
    .filter((card) => kindOf(card) === 'learning' && (card.memory?.due ?? now) <= now)
    .sort((a, b) => (a.memory?.due ?? 0) - (b.memory?.due ?? 0));
  const reviews = live
    .filter((card) => kindOf(card) === 'review' && (card.memory?.due ?? now) <= now)
    .sort((a, b) => (a.memory?.due ?? 0) - (b.memory?.due ?? 0))
    .slice(0, settings.reviewLimit);
  const allowance = Math.max(0, settings.newPerDay - (options.newSeenToday ?? 0));
  const siblings = new Set<string>();
  const fresh = live
    .filter((card) => kindOf(card) === 'new')
    .sort((a, b) => a.curriculumOrder - b.curriculumOrder)
    .filter((card) => {
      if (!settings.buryNewSiblings || card.siblingGroup === null) return true;
      if (siblings.has(card.siblingGroup)) return false;
      siblings.add(card.siblingGroup);
      return true;
    })
    .slice(0, allowance);
  const items = [
    ...learning.map(item),
    ...interleave([...reviews.map(item), ...fresh.map(item)], settings.maxSameConceptInARow),
  ];
  return { generatedAt: now, items, counts: countKinds(items), cram: false };
}

function countKinds(items: ReviewQueueItem[]): Record<QueueKind, number> {
  const counts: Record<QueueKind, number> = { new: 0, learning: 0, review: 0 };
  for (const entry of items) counts[entry.kind]++;
  return counts;
}

/** The next time something in the deck becomes due, or null when nothing is scheduled. */
export function nextDueAt(cards: SchedulableCard[], now: UtcMs): UtcMs | null {
  const future = cards
    .filter((card) => !card.suspended && card.memory && card.memory.state !== 'new' && card.memory.due > now)
    .map((card) => card.memory!.due);
  return future.length > 0 ? Math.min(...future) : null;
}
