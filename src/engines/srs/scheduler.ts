/**
 * The FSRS scheduler behind the flashcards: a thin adapter over ts-fsrs that stores memory as plain numbers (so it
 * survives IndexedDB and backups) and converts to and from the library's Date-based card. Nothing else imports ts-fsrs.
 */

import { fsrs, Rating as FsrsRating, State, type Card, type FSRS, type Grade } from 'ts-fsrs';
import type { UtcMs } from '../core';
import { CARD_STATES, type CardStateName, type DeckSettings, type FsrsMemoryState, type Rating } from './types';

export const DEFAULT_DECK_SETTINGS: DeckSettings = {
  newPerDay: 15,
  reviewLimit: 200,
  desiredRetention: 0.9,
  maximumIntervalDays: 365,
  learningStepsMinutes: [1, 10],
  relearningStepsMinutes: [10],
  buryNewSiblings: true,
  maxSameConceptInARow: 2,
  enableFuzz: false,
};

const GRADES: Record<Rating, Grade> = {
  again: FsrsRating.Again,
  hard: FsrsRating.Hard,
  good: FsrsRating.Good,
  easy: FsrsRating.Easy,
};

const STATE_NAMES: Record<State, CardStateName> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
};

const schedulers = new Map<string, FSRS>();

function schedulerFor(settings: DeckSettings): FSRS {
  const key = JSON.stringify([
    settings.desiredRetention,
    settings.maximumIntervalDays,
    settings.enableFuzz,
    settings.learningStepsMinutes,
    settings.relearningStepsMinutes,
  ]);
  let scheduler = schedulers.get(key);
  if (!scheduler) {
    scheduler = fsrs({
      request_retention: settings.desiredRetention,
      maximum_interval: settings.maximumIntervalDays,
      enable_fuzz: settings.enableFuzz,
      enable_short_term: true,
      learning_steps: settings.learningStepsMinutes.map((minutes) => `${minutes}m` as const),
      relearning_steps: settings.relearningStepsMinutes.map((minutes) => `${minutes}m` as const),
    });
    schedulers.set(key, scheduler);
  }
  return scheduler;
}

function toCard(memory: FsrsMemoryState | null, now: UtcMs): Card {
  if (!memory)
    return {
      due: new Date(now),
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: State.New,
    };
  // CARD_STATES lists the names in the order of ts-fsrs's State enum (New, Learning, Review, Relearning).
  const index = CARD_STATES.indexOf(memory.state);
  const state: State = index < 0 ? State.New : index;
  return {
    due: new Date(memory.due),
    stability: memory.stability,
    difficulty: memory.difficulty,
    elapsed_days: 0,
    scheduled_days: memory.scheduledDays,
    learning_steps: memory.learningSteps,
    reps: memory.reps,
    lapses: memory.lapses,
    state,
    ...(memory.lastReview === null ? {} : { last_review: new Date(memory.lastReview) }),
  };
}

function fromCard(card: Card): FsrsMemoryState {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_NAMES[card.state],
    lastReview: card.last_review ? card.last_review.getTime() : null,
  };
}

/** The memory state after rating a card now. */
export function nextMemory(
  memory: FsrsMemoryState | null,
  rating: Rating,
  now: UtcMs,
  settings: DeckSettings = DEFAULT_DECK_SETTINGS,
): FsrsMemoryState {
  return fromCard(schedulerFor(settings).next(toCard(memory, now), new Date(now), GRADES[rating]).card);
}

/** What each rating would schedule, for the buttons' interval labels. */
export function previewMemory(
  memory: FsrsMemoryState | null,
  now: UtcMs,
  settings: DeckSettings = DEFAULT_DECK_SETTINGS,
): Record<Rating, FsrsMemoryState> {
  const preview = schedulerFor(settings).repeat(toCard(memory, now), new Date(now));
  return {
    again: fromCard(preview[FsrsRating.Again].card),
    hard: fromCard(preview[FsrsRating.Hard].card),
    good: fromCard(preview[FsrsRating.Good].card),
    easy: fromCard(preview[FsrsRating.Easy].card),
  };
}

/** Probability of recall now (1 for a card never reviewed, which has nothing to forget yet). */
export function retrievability(memory: FsrsMemoryState | null, now: UtcMs): number {
  if (!memory || memory.state === 'new') return 1;
  return schedulerFor(DEFAULT_DECK_SETTINGS).get_retrievability(toCard(memory, now), new Date(now), false);
}

/** A short label for an interval: "1m", "10m", "3h", "4d", "2mo". */
export function intervalLabel(fromMs: UtcMs, toMs: UtcMs): string {
  const minutes = Math.max(1, Math.round((toMs - fromMs) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days}d`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months}mo` : `${Math.round((days / 365) * 10) / 10}y`;
}
