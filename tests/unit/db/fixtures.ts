/** Builders for valid records, so tests state only what they are about. */

import type { UtcMs } from '@/engines/core';
import {
  createProfileRecord,
  createRepositories,
  IlaDatabase,
  type CardStateRecord,
  type JournalEntryRecord,
} from '@/db';
import { newId } from '@/lib/ids';

export const T0: UtcMs = Date.UTC(2026, 11, 1, 12, 0, 0);

/** A fresh database with a unique name and a controllable clock. */
export async function openTestDatabase() {
  const db = new IlaDatabase(`test-${newId()}`);
  await db.open();
  let time = T0;
  const clock = {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
      return time;
    },
  };
  const repos = createRepositories(db, clock.now);
  return {
    db,
    repos,
    clock,
    close: async () => {
      db.close();
      await db.delete();
    },
  };
}

export function profile(name = 'Trader', at: UtcMs = T0) {
  return createProfileRecord(
    { name, experienceLevel: 'developing', goals: [], instruments: [], preferences: {} },
    'UTC',
    at,
  );
}

export function journalEntry(profileId: string, overrides: Partial<JournalEntryRecord> = {}): JournalEntryRecord {
  return {
    id: newId(),
    profileId,
    createdAt: T0,
    updatedAt: T0,
    rev: 1,
    deletedAt: null,
    kind: 'sim',
    status: 'closed',
    instrument: 'EURUSD',
    direction: 'long',
    entries: [{ price: 1.08, quantity: 1, time: T0 }],
    exits: [],
    stopLoss: 1.079,
    targets: [1.082],
    pointValue: 100_000,
    riskAmount: 100,
    riskPercent: 1,
    currency: 'USD',
    openedAt: T0,
    closedAt: null,
    context: {
      session: 'new-york',
      conditions: ['trending'],
      htfBias: null,
      drawOnLiquidity: null,
      triggerClassification: 'sweep',
      pdArray: null,
      timeframes: ['M15'],
      stopPlacement: null,
      entryTiming: null,
    },
    plan: { playbookVersionId: null, checklist: {}, grade: null, plannedR: 2 },
    outcome: {
      rMultiple: 1.5,
      grossPnl: 150,
      netPnl: 145,
      fees: 5,
      maeR: null,
      mfeR: null,
      holdingMs: null,
      exitReason: null,
    },
    psychology: { preTradeState: null, emotions: [], ruleBreaks: [], confidence: null },
    review: { status: 'unreviewed', notes: '', lessonsLearned: '', reviewedAt: null },
    notes: '',
    attachmentIds: [],
    source: { type: 'manual' },
    scenario: null,
    playbookId: null,
    classification: null,
    conceptIds: [],
    mistakes: [],
    tags: [],
    ...overrides,
  };
}

export function cardState(
  profileId: string,
  cardId: string,
  due: UtcMs,
  overrides: Partial<CardStateRecord> = {},
): CardStateRecord {
  return {
    id: `${profileId}:${cardId}`,
    profileId,
    cardId,
    deckId: 'deck-1',
    memory: {
      due,
      stability: 1,
      difficulty: 5,
      scheduledDays: 1,
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      state: 'review',
      lastReview: null,
    },
    due,
    state: 'review',
    suspended: false,
    buriedUntil: null,
    updatedAt: T0,
    ...overrides,
  };
}
