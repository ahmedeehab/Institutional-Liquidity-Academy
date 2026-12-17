/**
 * One-tap capture (Blueprint §15.1): a simulator trade, or an idea read off a chart, as a journal entry with its
 * context already filled in: session, market condition, classification, bias, PD array, concepts, the process score
 * and the simulator's mistakes, and what the insights compare (entry timing and stop placement).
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
  PdArrayType,
  Percent,
  PlaybookId,
  PlaybookVersionId,
  ScenarioRef,
  SimSessionId,
  TimeframeId,
  UtcMs,
} from '../core';
import { formatR } from '../core/format';
import type { TradeEvaluation } from '../evaluation/types';
import type { ClosedTrade } from '../execution/types';
import type { EntryTiming, StopPlacement } from '../statistics/types';
import { deriveEntry, specPointValue } from './derive';
import { EMPTY_OUTCOME, EMPTY_PSYCHOLOGY, EMPTY_REVIEW } from './entry';
import type { JournalEntryData } from './types';

/** What the simulator's evaluation says about entry timing and stop placement (null where it could not judge). */
export function evaluationFacts(evaluation: Pick<TradeEvaluation, 'process' | 'mistakes'>): {
  entryTiming: EntryTiming | null;
  stopPlacement: StopPlacement | null;
} {
  const judged = (component: string) =>
    evaluation.process.checks.some((check) => check.component === component && check.result !== 'unknown');
  return {
    entryTiming: judged('timing')
      ? evaluation.mistakes.includes('entered-before-confirmation')
        ? 'before-confirmation'
        : 'after-confirmation'
      : null,
    stopPlacement: judged('stop-logic')
      ? evaluation.mistakes.includes('stop-inside-sweep')
        ? 'inside-sweep'
        : 'beyond-sweep'
      : null,
  };
}

/** The market around a captured trade or idea, as the simulator or chart knows it. */
export interface CaptureContext {
  session: string | null;
  conditions: MarketCondition[];
  htfBias: Bias | null;
  drawOnLiquidity: string | null;
  classification: LiquidityClass | null;
  pdArray: PdArrayType | null;
  timeframes: TimeframeId[];
  conceptIds: ConceptId[];
  scenario: ScenarioRef | null;
}

export interface SimulatorCapture {
  sessionId: SimSessionId;
  sessionName: string;
  trade: ClosedTrade;
  /** Generated markets are simulated trades; imported data makes them backtests. */
  kind: 'sim' | 'backtest';
  currency: CurrencyCode;
  evaluation: TradeEvaluation | null;
  context: CaptureContext;
  /** The playbook the session traded by, with the checklist as ticked at the ticket (Phase 12). */
  playbook: { id: PlaybookId; versionId: PlaybookVersionId; checklist?: Record<string, boolean> } | null;
  attachmentIds: AttachmentId[];
}

const EXIT_WORDS: Record<ClosedTrade['exitReason'], string> = {
  'stop-loss': 'stopped out',
  'take-profit': 'target hit',
  manual: 'closed by hand',
  'time-stop': 'time stop',
  'break-even': 'closed at break-even',
  'trailing-stop': 'trailing stop',
  'rule-breach': 'closed for a rule breach',
  'session-end': 'closed at the session end',
};

/** A closed simulator trade as an unreviewed journal entry. */
export function entryFromSimulatorTrade(capture: SimulatorCapture): JournalEntryData {
  const { trade, evaluation, context } = capture;
  const facts = evaluation ? evaluationFacts(evaluation) : { entryTiming: null, stopPlacement: null };
  const processScore: Percent | null =
    evaluation && evaluation.process.checks.length > 0 ? evaluation.process.total : null;
  const lines = [
    `Captured from the simulator session “${capture.sessionName}”: ${EXIT_WORDS[trade.exitReason]}, ${formatR(trade.rMultiple)}.`,
  ];
  if (processScore !== null) lines.push(`Process score ${Math.round(processScore)}/100.`);
  if (trade.note) lines.push('', trade.note);
  const data: JournalEntryData = {
    kind: capture.kind,
    status: 'closed',
    instrument: trade.instrument,
    direction: trade.direction,
    entries: trade.entries.map((fill) => ({ price: fill.price, quantity: fill.quantity, time: fill.time })),
    exits: trade.exits.map((fill) => ({ price: fill.price, quantity: fill.quantity, time: fill.time })),
    stopLoss: trade.initialStop,
    targets: [...trade.targets],
    pointValue: specPointValue(trade.instrument),
    riskAmount: trade.initialRiskAmount > 0 ? trade.initialRiskAmount : null,
    riskPercent: trade.riskPercent,
    currency: capture.currency,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt,
    context: {
      session: context.session,
      conditions: [...context.conditions],
      htfBias: context.htfBias,
      drawOnLiquidity: context.drawOnLiquidity,
      triggerClassification: context.classification,
      pdArray: context.pdArray,
      timeframes: [...context.timeframes],
      stopPlacement: facts.stopPlacement,
      entryTiming: facts.entryTiming,
    },
    plan: {
      playbookVersionId: capture.playbook?.versionId ?? null,
      checklist: { ...(capture.playbook?.checklist ?? {}) },
      grade: null,
      plannedR: evaluation?.plannedR ?? null,
    },
    outcome: {
      ...EMPTY_OUTCOME,
      fees: trade.fees,
      maeR: trade.maeR,
      mfeR: trade.mfeR,
      exitReason: trade.exitReason,
    },
    psychology: { ...EMPTY_PSYCHOLOGY, emotions: [], ruleBreaks: [] },
    review: { ...EMPTY_REVIEW },
    notes: lines.join('\n'),
    attachmentIds: [...capture.attachmentIds],
    source: { type: 'simulator', simSessionId: capture.sessionId, tradeId: trade.id, processScore },
    scenario: context.scenario,
    playbookId: capture.playbook?.id ?? null,
    classification: context.classification,
    conceptIds: [...new Set([...context.conceptIds, ...(evaluation?.conceptIds ?? [])])],
    mistakes: [...(evaluation?.mistakes ?? [])],
    tags: [],
  };
  return deriveEntry(data);
}

export interface IdeaCapture {
  instrument: InstrumentSymbol;
  direction: Direction;
  at: UtcMs;
  currency: CurrencyCode;
  context: CaptureContext;
  /** The levels read off the chart, when the idea has them. */
  levels: { entry: number | null; stop: number | null; target: number | null };
  note: string;
  attachmentIds: AttachmentId[];
}

/** A chart idea as a planned entry: no fills, the levels as the plan. */
export function entryFromIdea(capture: IdeaCapture): JournalEntryData {
  const { context, levels } = capture;
  const sign = capture.direction === 'long' ? 1 : -1;
  const plannedR =
    levels.entry !== null && levels.stop !== null && levels.target !== null && (levels.entry - levels.stop) * sign > 0
      ? Math.round((((levels.target - levels.entry) * sign) / ((levels.entry - levels.stop) * sign)) * 100) / 100
      : null;
  const data: JournalEntryData = {
    kind: 'idea',
    status: 'planned',
    instrument: capture.instrument,
    direction: capture.direction,
    entries: [],
    exits: [],
    stopLoss: levels.stop,
    targets: levels.target !== null ? [levels.target] : [],
    pointValue: specPointValue(capture.instrument),
    riskAmount: null,
    riskPercent: null,
    currency: capture.currency,
    openedAt: capture.at,
    closedAt: null,
    context: {
      session: context.session,
      conditions: [...context.conditions],
      htfBias: context.htfBias,
      drawOnLiquidity: context.drawOnLiquidity,
      triggerClassification: context.classification,
      pdArray: context.pdArray,
      timeframes: [...context.timeframes],
      stopPlacement: null,
      entryTiming: null,
    },
    plan: {
      playbookVersionId: null,
      checklist: {},
      grade: null,
      plannedR: plannedR !== null && plannedR > 0 ? plannedR : null,
    },
    outcome: { ...EMPTY_OUTCOME },
    psychology: { ...EMPTY_PSYCHOLOGY, emotions: [], ruleBreaks: [] },
    review: { ...EMPTY_REVIEW },
    notes: capture.note,
    attachmentIds: [...capture.attachmentIds],
    source: { type: 'manual' },
    scenario: context.scenario,
    playbookId: null,
    classification: context.classification,
    conceptIds: [...new Set(context.conceptIds)],
    mistakes: [],
    tags: [],
  };
  return deriveEntry(data);
}
