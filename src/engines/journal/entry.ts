/** A blank entry, and the parts every builder starts from. */

import type { CurrencyCode, InstrumentSymbol, UtcMs } from '../core';
import type { TradeKind } from '../statistics/types';
import { specPointValue } from './derive';
import type {
  JournalContext,
  JournalEntryData,
  JournalOutcome,
  JournalPlan,
  JournalPsychology,
  JournalReview,
} from './types';

export const EMPTY_CONTEXT: JournalContext = {
  session: null,
  conditions: [],
  htfBias: null,
  drawOnLiquidity: null,
  triggerClassification: null,
  pdArray: null,
  timeframes: [],
  stopPlacement: null,
  entryTiming: null,
};

export const EMPTY_PLAN: JournalPlan = { playbookVersionId: null, checklist: {}, grade: null, plannedR: null };

export const EMPTY_OUTCOME: JournalOutcome = {
  rMultiple: null,
  grossPnl: null,
  netPnl: null,
  fees: 0,
  maeR: null,
  mfeR: null,
  holdingMs: null,
  exitReason: null,
};

export const EMPTY_PSYCHOLOGY: JournalPsychology = {
  preTradeState: null,
  emotions: [],
  ruleBreaks: [],
  confidence: null,
};

export const EMPTY_REVIEW: JournalReview = { status: 'unreviewed', notes: '', lessonsLearned: '', reviewedAt: null };

export interface NewEntryOptions {
  kind?: TradeKind;
  instrument: InstrumentSymbol;
  currency: CurrencyCode;
  /** The time the entry is about (an idea's time, or the trade's open). */
  at: UtcMs;
}

/** A manual entry with nothing filled in yet: a planned trade on the instrument. */
export function newEntryData(options: NewEntryOptions): JournalEntryData {
  return {
    kind: options.kind ?? 'live',
    status: 'planned',
    instrument: options.instrument,
    direction: 'long',
    entries: [],
    exits: [],
    stopLoss: null,
    targets: [],
    pointValue: specPointValue(options.instrument),
    riskAmount: null,
    riskPercent: null,
    currency: options.currency,
    openedAt: options.at,
    closedAt: null,
    context: { ...EMPTY_CONTEXT, conditions: [], timeframes: [] },
    plan: { ...EMPTY_PLAN, checklist: {} },
    outcome: { ...EMPTY_OUTCOME },
    psychology: { ...EMPTY_PSYCHOLOGY, emotions: [], ruleBreaks: [] },
    review: { ...EMPTY_REVIEW },
    notes: '',
    attachmentIds: [],
    source: { type: 'manual' },
    scenario: null,
    playbookId: null,
    classification: null,
    conceptIds: [],
    mistakes: [],
    tags: [],
  };
}

/** A copy to log a similar trade: the plan and context kept, the fills, result, review and media left out. */
export function duplicateEntryData(data: JournalEntryData, at: UtcMs): JournalEntryData {
  return {
    ...data,
    status: 'planned',
    entries: [],
    exits: [],
    openedAt: at,
    closedAt: null,
    riskAmount: data.riskAmount,
    outcome: { ...EMPTY_OUTCOME },
    psychology: { ...EMPTY_PSYCHOLOGY, emotions: [], ruleBreaks: [] },
    review: { ...EMPTY_REVIEW },
    notes: '',
    attachmentIds: [],
    source: { type: 'manual' },
    mistakes: [],
  };
}
