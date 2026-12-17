/**
 * Execution engine vocabulary (Blueprint §14.2–14.3): orders and brackets, fills, positions, closed trades, the
 * account, the fill model's costs and the prop-firm rules. Pure data; no framework.
 */

import type {
  CurrencyCode,
  Direction,
  Fraction,
  FillId,
  InstrumentSymbol,
  NewsImpact,
  OrderId,
  Percent,
  PositionId,
  Price,
  RMultiple,
  Side,
  Ticks,
  TradeId,
  UtcMs,
} from '../core';

export const ORDER_TYPES = ['market', 'limit', 'stop', 'stop-limit'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

/** An entry, a bracket's protective stop, one of its targets, or a market exit (manual close, liquidation, market end). */
export const ORDER_ROLES = ['entry', 'stop-loss', 'take-profit', 'close'] as const;
export type OrderRole = (typeof ORDER_ROLES)[number];

/** `pending`: a bracket's stop or target, waiting for its entry to fill. */
export const ORDER_STATUSES = ['pending', 'working', 'filled', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type TimeInForce = 'gtc' | 'day';

export interface Order {
  id: OrderId;
  /** Index of the session's market the order belongs to. */
  market: number;
  side: Side;
  type: OrderType;
  role: OrderRole;
  quantity: number;
  /** Limit price for limit orders, trigger price for stop and stop-limit orders; null for market orders. */
  price: Price | null;
  /** Limit price of a stop-limit order, used once its stop has triggered. */
  limitPrice: Price | null;
  /** A stop-limit whose stop has traded now works as a limit. */
  triggered: boolean;
  status: OrderStatus;
  tif: TimeInForce;
  /** Market (cursor) time. */
  createdAt: UtcMs;
  updatedAt: UtcMs;
  filledQuantity: number;
  averageFillPrice: Price | null;
  /** A bracket's stop and targets point to their entry. */
  parentId: OrderId | null;
  /** Target number (1–3) of a take-profit order. */
  target: number | null;
}

export interface TargetSpec {
  price: Price;
  /** Share of the position closed at this target, 0–1. The shares of a bracket add up to 1. */
  fraction: Fraction;
}

export type SizingMode = { mode: 'risk-percent'; riskPercent: Percent } | { mode: 'quantity'; quantity: number };

/** What the order ticket submits; the order system turns it into a bracket: the entry, a stop and 1–3 targets. */
export interface OrderIntent {
  side: Side;
  type: OrderType;
  /** Limit or trigger price; null for a market order. */
  price: Price | null;
  /** Limit price of a stop-limit order. */
  limitPrice: Price | null;
  stopLoss: Price;
  targets: TargetSpec[];
  sizing: SizingMode;
  tif: TimeInForce;
  /** The plan in a line, kept with the trade. */
  note: string | null;
}

export interface Fill {
  id: FillId;
  orderId: OrderId;
  role: OrderRole;
  time: UtcMs;
  price: Price;
  quantity: number;
  side: Side;
  /** Slippage and half the spread paid on this fill, in ticks (for the debrief's cost breakdown). */
  slippageTicks: Ticks;
  spreadTicks: Ticks;
  commission: number;
}

export interface StopMove {
  at: UtcMs;
  from: Price;
  to: Price;
  reason: 'user' | 'break-even';
}

export interface Position {
  id: PositionId;
  market: number;
  direction: Direction;
  /** Open quantity; falls as targets fill. */
  quantity: number;
  initialQuantity: number;
  averageEntry: Price;
  openedAt: UtcMs;
  /** The stop order's price now. */
  stopLoss: Price;
  initialStop: Price;
  /** Gross P&L of the parts already closed. */
  realizedPnl: number;
  fees: number;
  /** What the initial stop would have cost: the trade's 1 R. */
  initialRiskAmount: number;
  /** Risk planned at entry as a share of the balance, when sized by risk. */
  riskPercent: Percent | null;
  entryOrderId: OrderId;
  entries: Fill[];
  exits: Fill[];
  stopMoves: StopMove[];
  note: string | null;
}

export const EXIT_REASONS = [
  'stop-loss',
  'take-profit',
  'manual',
  'time-stop',
  'break-even',
  'trailing-stop',
  'rule-breach',
  'session-end',
] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

export interface ClosedTrade {
  id: TradeId;
  positionId: PositionId;
  market: number;
  instrument: InstrumentSymbol;
  direction: Direction;
  entries: Fill[];
  exits: Fill[];
  openedAt: UtcMs;
  closedAt: UtcMs;
  quantity: number;
  averageEntry: Price;
  averageExit: Price;
  initialStop: Price;
  finalStop: Price;
  /** The bracket's target prices as placed. */
  targets: Price[];
  grossPnl: number;
  fees: number;
  netPnl: number;
  initialRiskAmount: number;
  riskPercent: Percent | null;
  rMultiple: RMultiple;
  /** Worst and best excursion while open, in R of the initial stop distance. */
  maeR: RMultiple;
  mfeR: RMultiple;
  exitReason: ExitReason;
  stopMoves: StopMove[];
  note: string | null;
}

// ---- Account and costs --------------------------------------------------------------------------

export interface AccountConfig {
  currency: CurrencyCode;
  startingBalance: number;
}

/** What the reducer keeps; equity and open P&L are marked to the price on demand. */
export interface AccountState {
  balance: number;
  /** The trading day the daily figures belong to (a market index in a challenge). */
  day: string;
  dayStartBalance: number;
  /** Balance plus open P&L when the day started. */
  dayStartEquity: number;
  highWaterMark: number;
  /** Largest fall of equity from its high-water mark so far, in the account currency. */
  maxDrawdown: number;
  /** Days on which a position was opened. */
  tradingDays: string[];
  tradesToday: number;
  fees: number;
}

export interface SlippageModel {
  /** Ticks every stop and market fill gives away. */
  fixedTicks: Ticks;
  /** Extra slippage as a multiple of the 1-minute ATR. */
  atrFactor: number;
  newsMultiplier: number;
}

export interface SpreadModel {
  baseTicks: Ticks;
  /** The quiet Asian session. */
  asiaTicks: Ticks;
  /** The daily rollover at 17:00 New York. */
  rolloverTicks: Ticks;
  newsMultiplier: number;
}

export interface CommissionModel {
  /** Per lot or contract, charged on every fill. */
  perUnit: number;
  currency: CurrencyCode;
}

export interface FillModelConfig {
  /** How the inside of a bar is walked: the OHLC heuristic, or the adverse extreme first ("conservative"). */
  intrabarPath: 'ohlc-heuristic' | 'conservative';
  /** Limits fill when price touches them, or only when it trades a tick through. */
  limitFill: 'touch' | 'through';
  slippage: SlippageModel;
  spread: SpreadModel;
  commission: CommissionModel;
  /** Minutes either side of a high-impact release where spread and slippage widen. */
  newsWindowMinutes: number;
}

// ---- Prop-firm rules ----------------------------------------------------------------------------

export type AmountRule = { mode: 'percent'; value: Percent } | { mode: 'amount'; value: number };

export interface DailyLossRule {
  /** Percent of the starting balance, or an amount. */
  limit: AmountRule;
  /** Measured from the day's starting balance or its starting equity. */
  basis: 'balance' | 'equity';
}

export interface MaxDrawdownRule {
  limit: AmountRule;
  type: 'static' | 'trailing';
  /** A trailing floor stops rising once it reaches the starting balance. */
  trailUntil: 'never' | 'locks-at-start';
}

export interface PropRuleSet {
  id: string;
  name: string;
  dailyLoss: DailyLossRule | null;
  maxDrawdown: MaxDrawdownRule | null;
  profitTarget: AmountRule | null;
  minTradingDays: number | null;
  newsRestriction: { minutesBefore: number; minutesAfter: number; impacts: NewsImpact[] } | null;
  weekendHolding: boolean;
  /** The best day may not be more than this share of the total profit. */
  consistency: { maxBestDayShare: Fraction } | null;
  maxRiskPerTrade: Percent | null;
}

export const PROP_RULE_IDS = [
  'daily-loss',
  'max-drawdown',
  'profit-target',
  'min-trading-days',
  'news-restriction',
  'weekend-holding',
  'consistency',
  'max-risk-per-trade',
] as const;
export type PropRuleId = (typeof PROP_RULE_IDS)[number];

export interface RuleBreach {
  ruleId: PropRuleId;
  at: UtcMs;
  /** A warning is recorded; a violation fails the challenge. */
  severity: 'warning' | 'violation';
  message: string;
  values: Record<string, number>;
}

export const CHALLENGE_STATUSES = ['active', 'passed', 'failed', 'abandoned'] as const;
export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

// ---- Risk sizing --------------------------------------------------------------------------------

export interface RiskSizingResult {
  quantity: number;
  /** What the stop would cost at that size. */
  riskAmount: number;
  riskPercent: Percent;
  stopTicks: Ticks;
  warnings: string[];
}

/**
 * - free-replay: trade one generated market bar by bar.
 * - guided-scenario: the same, pausing at each decision point with what just happened.
 * - decision-drill: one decision per market (the Learning Lab).
 * - challenge: a multi-day account under prop rules, one market a day.
 * - gauntlet: a series of markets that play on their own; no pausing.
 * - backtest: bar-by-bar trading on your own imported data.
 */
export const SIMULATOR_MODES = [
  'free-replay',
  'guided-scenario',
  'decision-drill',
  'challenge',
  'gauntlet',
  'backtest',
] as const;
export type SimulatorMode = (typeof SIMULATOR_MODES)[number];
