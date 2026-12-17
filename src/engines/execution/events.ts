/**
 * Event-sourced simulator log (Blueprint §6.6): a session's state is a fold over these events. Events record facts
 * (a fill at a price, a closed trade with its excursions), so folding needs no market data and replays exactly.
 */

import type {
  ConceptId,
  DatasetId,
  ExampleArchetype,
  InstrumentSymbol,
  MarketCondition,
  OrderId,
  Percent,
  PlaybookId,
  PlaybookVersionId,
  PositionId,
  Price,
  SimSessionId,
  TimeframeId,
  Uuid,
  UtcMs,
} from '../core';
import type {
  AccountConfig,
  AccountState,
  ChallengeStatus,
  ClosedTrade,
  Fill,
  Order,
  OrderIntent,
  Position,
  PropRuleSet,
  RuleBreach,
  SimulatorMode,
} from './types';
import type { LabLevel, LabScope } from '../lab/types';

/**
 * Which part of a generated market a session plays. The clock starts at the open of the setup's trading day (17:00
 * New York the evening before its take) or a lead before the take; the market ends with the data, with that trading
 * day, or a while after the setup has played out.
 */
export interface ScenarioWindow {
  start: 'day-open' | { minutesBeforeTake: number };
  end: 'data-end' | 'day-end' | { minutesAfterSetup: number };
}

/** One market of a session: a generated scenario cell, or a range of an imported dataset. */
export type SimMarketRef =
  | {
      type: 'scenario';
      conceptId: ConceptId;
      condition: MarketCondition;
      archetype: ExampleArchetype;
      seed: number;
      /** The market regenerates exactly only on this generator version. */
      generatorVersion: string;
      window: ScenarioWindow;
    }
  | {
      type: 'dataset';
      datasetId: DatasetId;
      name: string;
      instrument: InstrumentSymbol;
      start: UtcMs;
      end: UtcMs;
    };

/**
 * The playbook version a session trades by (Phase 12, R66): the ticket asks for its checklist before an entry and
 * checks its rules on the market; the debrief and the journal capture carry it.
 */
export interface SimPlaybookRef {
  playbookId: PlaybookId;
  versionId: PlaybookVersionId;
  version: number;
  /** The playbook's name when the session started. */
  name: string;
}

export const FILL_PRESET_IDS = ['realistic', 'conservative', 'ideal'] as const;
export type FillPresetId = (typeof FILL_PRESET_IDS)[number];

export interface SimSessionConfig {
  mode: SimulatorMode;
  name: string;
  markets: SimMarketRef[];
  /** The chart's timeframe when the session opens; fills always walk the finest bars. */
  chartTimeframe: TimeframeId;
  account: AccountConfig;
  /** Each market's fill model is the preset's for its instrument (see `fillModelFor`). */
  fillPreset: FillPresetId;
  rules: PropRuleSet | null;
  /** The ticket's default risk per trade. */
  defaultRiskPercent: Percent;
  playback: {
    /** A gauntlet plays on its own. */
    pausable: boolean;
    /** Pause at each decision point with what just happened. */
    guided: boolean;
    /** Chart bars per second when playing. */
    speed: number;
  };
  /** How hard the generated markets are (the Learning Lab's levels); null for imported data. */
  level: LabLevel | null;
  /** Where the generated markets were drawn from, and their market condition (null: a random one each). */
  scope: LabScope | null;
  condition: MarketCondition | null;
  /** Seeds the draw of the markets. */
  seed: number;
  /** The playbook traded by; absent in sessions without one (and in those saved before v0.12.0). */
  playbook?: SimPlaybookRef | null;
}

export type SimEndReason = 'user' | 'data-end' | 'rule-failure' | 'target-reached';

/** Why an order stopped working without filling. `expired`: a day order at the end of its trading day. */
export type CancelReason =
  'user' | 'oco' | 'parent-cancelled' | 'expired' | 'market-end' | 'session-end' | 'rule-breach';

export type SimEvent =
  | { type: 'session-started'; config: SimSessionConfig }
  /** A market opens: its instrument (a generated market's seed chooses it), its start and the bars already out. */
  | { type: 'market-opened'; index: number; at: UtcMs; revealed: number; instrument: InstrumentSymbol }
  /** A new trading day (in a challenge, a new market): daily figures reset. */
  | { type: 'day-started'; day: string; equity: number }
  | { type: 'clock-advanced'; to: UtcMs; revealed: number; highWaterMark: number; maxDrawdown: number }
  | { type: 'order-placed'; order: Order; intent: OrderIntent | null }
  | { type: 'order-modified'; orderId: OrderId; price: Price | null; limitPrice: Price | null }
  | { type: 'order-cancelled'; orderId: OrderId; reason: CancelReason }
  | { type: 'order-rejected'; reason: string }
  | { type: 'order-triggered'; orderId: OrderId }
  | { type: 'order-filled'; fill: Fill; positionId: PositionId }
  | { type: 'stop-moved'; to: Price; reason: 'user' | 'break-even' }
  | { type: 'position-closed'; trade: ClosedTrade }
  | { type: 'rule-breached'; breach: RuleBreach }
  | { type: 'challenge-changed'; status: ChallengeStatus; reason: string }
  | { type: 'note-added'; text: string }
  | { type: 'market-closed'; index: number }
  | { type: 'session-ended'; reason: SimEndReason };

export type SimEventType = SimEvent['type'];

export interface SimEventEnvelope {
  id: Uuid;
  sessionId: SimSessionId;
  /** Monotonic sequence number within the session, from 1. */
  seq: number;
  /** Market (cursor) time when the event happened. */
  cursorTime: UtcMs;
  /** Wall-clock time when it was recorded. */
  recordedAt: UtcMs;
  event: SimEvent;
}

export interface SimNote {
  at: UtcMs;
  text: string;
}

/** The fold of a session's events. */
export interface SimState {
  config: SimSessionConfig;
  status: 'running' | 'ended';
  endReason: SimEndReason | null;
  /** Index of the current market; -1 before the first opens. */
  marketIndex: number;
  /** The current market's instrument; null before the first opens. */
  instrument: InstrumentSymbol | null;
  marketOpen: boolean;
  /** Bars of the current market's finest timeframe revealed so far: the next bar to play is at this index. */
  revealed: number;
  /** Close time of the last revealed bar. */
  now: UtcMs;
  account: AccountState;
  /** Orders of the current market, filled and cancelled ones included. */
  orders: Order[];
  position: Position | null;
  trades: ClosedTrade[];
  breaches: RuleBreach[];
  challenge: ChallengeStatus | null;
  challengeReason: string | null;
  notes: SimNote[];
  /** The last rejection, for the ticket to show. */
  lastRejection: { at: UtcMs; reason: string } | null;
  /** The working entry's plan note, kept with its position when it fills. */
  pendingNote: string | null;
  /** Sequence number of the last event folded (set by the log, not the reducer). */
  seq: number;
}

/** Periodic snapshot that makes resume fast. */
export interface SimSnapshot {
  seq: number;
  state: SimState;
}
