/**
 * The journal's domain shape (Blueprint §15.2): one entry per trade or idea, with its liquidity context, plan, outcome,
 * psychology and review. The database record adds identity and metadata (`db/records/journal.ts`); builders that make
 * entries (manual, imported, captured from the simulator) live in this engine, so any feature can write one.
 */

import type {
  AttachmentId,
  Bias,
  ConceptId,
  CurrencyCode,
  Direction,
  InstrumentSymbol,
  LiquidityClass,
  MarketCondition,
  Markdown,
  PdArrayType,
  Percent,
  PlaybookId,
  PlaybookVersionId,
  Price,
  RMultiple,
  ScenarioRef,
  SimSessionId,
  TimeframeId,
  TradeId,
  UtcMs,
} from '../core';
import type { ExitReason } from '../execution/types';
import type { SetupGrade } from '../grading/types';
import type { EntryTiming, StopPlacement, TradeKind } from '../statistics/types';

export { ENTRY_TIMINGS, STOP_PLACEMENTS, type EntryTiming, type StopPlacement } from '../statistics/types';

export const JOURNAL_ENTRY_STATUSES = ['planned', 'open', 'closed', 'cancelled'] as const;
export type JournalEntryStatus = (typeof JOURNAL_ENTRY_STATUSES)[number];

export const REVIEW_STATUSES = ['unreviewed', 'reviewed', 'flagged'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const CONFIDENCE_LEVELS = [1, 2, 3, 4, 5] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export interface JournalFill {
  price: Price;
  quantity: number;
  time: UtcMs;
}

export interface JournalContext {
  /** Trading session by its short name ("London", "New York AM"…), from the New York clock when not chosen. */
  session: string | null;
  conditions: MarketCondition[];
  htfBias: Bias | null;
  /** The liquidity price was drawn to: a pool's name, free text. */
  drawOnLiquidity: string | null;
  triggerClassification: LiquidityClass | null;
  pdArray: PdArrayType | null;
  timeframes: TimeframeId[];
  stopPlacement: StopPlacement | null;
  entryTiming: EntryTiming | null;
}

export interface JournalPlan {
  playbookVersionId: PlaybookVersionId | null;
  /**
   * Checklist results by item: a playbook version's checklist, or, without a playbook, the house A+ rubric's factors
   * (the pre-trade checklist), which grade the setup.
   */
  checklist: Record<string, boolean>;
  /** The setup grade from the rubric checklist (null with a playbook checklist or none ticked). */
  grade: SetupGrade | null;
  plannedR: RMultiple | null;
}

export interface JournalOutcome {
  rMultiple: RMultiple | null;
  grossPnl: number | null;
  netPnl: number | null;
  /** Costs: commissions and swaps paid (a credit makes it negative). */
  fees: number;
  maeR: RMultiple | null;
  mfeR: RMultiple | null;
  holdingMs: number | null;
  exitReason: ExitReason | null;
}

export interface JournalPsychology {
  preTradeState: string | null;
  emotions: string[];
  ruleBreaks: string[];
  confidence: Confidence | null;
}

export interface JournalReview {
  status: ReviewStatus;
  notes: Markdown;
  lessonsLearned: Markdown;
  reviewedAt: UtcMs | null;
}

export type JournalSource =
  | { type: 'manual' }
  | { type: 'simulator'; simSessionId: SimSessionId; tradeId: TradeId; processScore: Percent | null }
  | { type: 'import'; mappingId: string; externalId: string | null; account: string | null };

/** Everything an entry holds apart from its identity and record metadata. */
export interface JournalEntryData {
  kind: TradeKind;
  status: JournalEntryStatus;
  instrument: InstrumentSymbol;
  direction: Direction;
  entries: JournalFill[];
  exits: JournalFill[];
  stopLoss: Price | null;
  targets: Price[];
  /**
   * Money a move of 1.0 in price makes per unit of quantity, in the account currency: the instrument's tick value over
   * its tick size, the broker's own figure read from an imported trade's profit, or entered for other instruments.
   */
  pointValue: number | null;
  /** Money at risk: from the stop and the point value when both are known, else entered. */
  riskAmount: number | null;
  riskPercent: Percent | null;
  currency: CurrencyCode;
  openedAt: UtcMs;
  closedAt: UtcMs | null;
  context: JournalContext;
  plan: JournalPlan;
  outcome: JournalOutcome;
  psychology: JournalPsychology;
  review: JournalReview;
  notes: Markdown;
  attachmentIds: AttachmentId[];
  source: JournalSource;
  scenario: ScenarioRef | null;
  // ---- Mirrored at top level for the database's indexes ----
  playbookId: PlaybookId | null;
  classification: LiquidityClass | null;
  conceptIds: ConceptId[];
  mistakes: string[];
  tags: string[];
}

/** An entry with its id, as the analytics and exports read it. */
export interface JournalEntryLike extends JournalEntryData {
  id: string;
}
