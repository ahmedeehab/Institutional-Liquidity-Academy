/**
 * What an entry's own numbers imply (Blueprint §15.1 derivations), recomputed on every save so they never drift:
 * status and times from the fills, P&L from the point value, R from the initial risk, holding time, planned R, and the
 * session from the New York clock. MAE and MFE come from the simulator or from bars (`excursions.ts`).
 */

import type { InstrumentSpec, InstrumentSymbol, UtcMs } from '../core';
import { zoneOffsetAt } from '../core/zones';
import { INSTRUMENTS } from '../scenario/instruments';
import { inTradingWindow, sessionAt } from '../scenario/session-clock';
import type { JournalEntryData, JournalEntryStatus, JournalFill } from './types';

const EPSILON = 1e-9;
const MINUTE = 60_000;
export const NEW_YORK = 'America/New_York';

/** The sessions of the trading day by their short names, in order (the session clock's names). */
export const JOURNAL_SESSIONS = [
  'Asia',
  'London',
  'New York AM',
  'London close',
  'New York PM',
  'Between sessions',
] as const;

/** Sessions inside the windows the academy trades (the killzones, the London close and the New York PM session). */
export const TRADING_SESSIONS: readonly string[] = ['London', 'New York AM', 'London close', 'New York PM'];

// ---- Fills -------------------------------------------------------------------------------------------

export function totalQuantity(fills: readonly JournalFill[]): number {
  return fills.reduce((sum, fill) => sum + fill.quantity, 0);
}

/** Size-weighted average price; null without fills. */
export function averagePrice(fills: readonly JournalFill[]): number | null {
  const quantity = totalQuantity(fills);
  if (!(quantity > 0)) return null;
  return fills.reduce((sum, fill) => sum + fill.price * fill.quantity, 0) / quantity;
}

// ---- Instruments --------------------------------------------------------------------------------------

const ALIASES: Record<string, InstrumentSymbol> = {
  US100: 'NAS100',
  USTEC: 'NAS100',
  NDX: 'NAS100',
  NDX100: 'NAS100',
  NAS: 'NAS100',
  US500: 'SPX500',
  SPX: 'SPX500',
  SP500: 'SPX500',
  USA500: 'SPX500',
  GOLD: 'XAUUSD',
  SILVER: 'XAGUSD',
};

/**
 * The academy's name for a platform's symbol, when it is one of its instruments: "eurusd.m", "EURUSDm", "EUR/USD" and
 * "EURUSD.raw" are EURUSD, "US100.cash" is NAS100. Other symbols come back upper-cased and trimmed.
 */
export function normaliseSymbol(symbol: string): InstrumentSymbol {
  const upper = symbol.trim().toUpperCase();
  const compact = upper.replace(/[^A-Z0-9]/g, '');
  if (INSTRUMENTS[compact]) return compact;
  for (const known of Object.keys(INSTRUMENTS)) if (compact.startsWith(known)) return known;
  for (const [alias, known] of Object.entries(ALIASES))
    if (
      compact === alias ||
      (compact.startsWith(alias) && /^(CASH|SPOT|M|PRO|RAW|ECN)?$/.test(compact.slice(alias.length)))
    )
      return known;
  return upper.replace(/\s+/g, '');
}

export function instrumentSpec(symbol: InstrumentSymbol): InstrumentSpec | null {
  return INSTRUMENTS[symbol] ?? null;
}

/** Money per 1.0 of price per unit for the academy's instruments (tick value over tick size); null for others. */
export function specPointValue(symbol: InstrumentSymbol): number | null {
  const spec = instrumentSpec(symbol);
  return spec ? spec.tickValue / spec.tickSize : null;
}

// ---- Sessions -----------------------------------------------------------------------------------------

/** Minute of the New York day at an instant, with New York's daylight saving. */
export function newYorkMinute(time: UtcMs): number {
  const local = time + zoneOffsetAt(time, NEW_YORK);
  return ((Math.floor(local / MINUTE) % 1440) + 1440) % 1440;
}

/** The session an instant falls in, by the New York clock. */
export function sessionOfTime(time: UtcMs): string {
  return sessionAt(newYorkMinute(time));
}

/** The entry's session: the one chosen, else the clock's at the open. */
export function sessionOf(entry: Pick<JournalEntryData, 'context' | 'openedAt'>): string {
  return entry.context.session ?? sessionOfTime(entry.openedAt);
}

/** Whether the entry opened inside the trading windows: by its chosen session, else by the clock. */
export function inWindowOf(entry: Pick<JournalEntryData, 'context' | 'openedAt'>): boolean {
  return entry.context.session !== null
    ? TRADING_SESSIONS.includes(entry.context.session)
    : inTradingWindow(newYorkMinute(entry.openedAt));
}

// ---- Derived figures ----------------------------------------------------------------------------------

export interface DerivedFigures {
  status: JournalEntryStatus;
  openedAt: UtcMs;
  closedAt: UtcMs | null;
  averageEntry: number | null;
  averageExit: number | null;
  quantity: number;
  closedQuantity: number;
  riskAmount: number | null;
  /** True when the risk comes from the stop rather than an entered amount. */
  riskFromStop: boolean;
  grossPnl: number | null;
  netPnl: number | null;
  rMultiple: number | null;
  holdingMs: number | null;
  plannedR: number | null;
}

const round = (value: number, places: number) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

function statusOf(data: Pick<JournalEntryData, 'status' | 'entries' | 'exits'>): JournalEntryStatus {
  if (data.status === 'cancelled') return 'cancelled';
  const quantity = totalQuantity(data.entries);
  if (!(quantity > EPSILON)) return 'planned';
  return totalQuantity(data.exits) >= quantity - EPSILON ? 'closed' : 'open';
}

/** Reward of the final target over the risk to the stop, from a price. */
export function plannedROf(
  direction: JournalEntryData['direction'],
  entry: number | null,
  stop: number | null,
  targets: readonly number[],
): number | null {
  if (entry === null || stop === null || targets.length === 0) return null;
  const sign = direction === 'long' ? 1 : -1;
  const risk = (entry - stop) * sign;
  if (!(risk > EPSILON)) return null;
  const final = direction === 'long' ? Math.max(...targets) : Math.min(...targets);
  const reward = (final - entry) * sign;
  return reward > 0 ? round(reward / risk, 2) : null;
}

/**
 * The figures an entry's fills, stop, point value and fees imply. P&L is realised on the closed size; R is the net
 * result over the money first put at risk (with no point value, R is read off the prices and the entered risk pays
 * the fees). An entry that is not closed has no result yet.
 */
export function deriveFigures(data: JournalEntryData): DerivedFigures {
  const status = statusOf(data);
  const quantity = totalQuantity(data.entries);
  const closedQuantity = totalQuantity(data.exits);
  const averageEntry = averagePrice(data.entries);
  const averageExit = averagePrice(data.exits);
  const openedAt = data.entries.length > 0 ? Math.min(...data.entries.map((fill) => fill.time)) : data.openedAt;
  const closedAt =
    status === 'closed' && data.exits.length > 0 ? Math.max(...data.exits.map((fill) => fill.time)) : null;
  const sign = data.direction === 'long' ? 1 : -1;
  const stopDistance = averageEntry !== null && data.stopLoss !== null ? (averageEntry - data.stopLoss) * sign : null;
  const validStop = stopDistance !== null && stopDistance > EPSILON;
  const point = data.pointValue !== null && data.pointValue > 0 ? data.pointValue : null;

  const riskFromStop = validStop && point !== null;
  const riskAmount = riskFromStop
    ? round(stopDistance * quantity * point, 2)
    : data.riskAmount !== null && data.riskAmount > 0
      ? data.riskAmount
      : null;

  // Price move earned on the closed size, in price × units.
  const earned =
    averageEntry !== null
      ? data.exits.reduce((sum, fill) => sum + (fill.price - averageEntry) * sign * fill.quantity, 0)
      : 0;
  let grossPnl: number | null = null;
  let rMultiple: number | null = null;
  if (status === 'closed' && averageEntry !== null) {
    if (point !== null) {
      grossPnl = round(earned * point, 2);
    } else if (validStop && riskAmount !== null) {
      // R from prices, money from the entered risk.
      grossPnl = round((earned / (stopDistance * quantity)) * riskAmount, 2);
    }
    const netPnl = grossPnl !== null ? grossPnl - data.outcome.fees : null;
    if (netPnl !== null && riskAmount !== null) rMultiple = round(netPnl / riskAmount, 2);
    else if (validStop) rMultiple = round(earned / (stopDistance * quantity), 2);
  }
  const netPnl = grossPnl !== null ? round(grossPnl - data.outcome.fees, 2) : null;
  return {
    status,
    openedAt,
    closedAt,
    averageEntry,
    averageExit,
    quantity,
    closedQuantity,
    riskAmount,
    riskFromStop,
    grossPnl,
    netPnl,
    rMultiple,
    holdingMs: closedAt !== null ? Math.max(0, closedAt - openedAt) : null,
    plannedR: plannedROf(data.direction, averageEntry, data.stopLoss, data.targets),
  };
}

/** The entry with its derived fields written back (and its index mirrors in step), ready to save. */
export function deriveEntry<T extends JournalEntryData>(data: T): T {
  const figures = deriveFigures(data);
  return {
    ...data,
    status: figures.status,
    openedAt: figures.openedAt,
    closedAt: figures.closedAt,
    riskAmount: figures.riskAmount,
    plan: { ...data.plan, plannedR: figures.plannedR ?? data.plan.plannedR },
    outcome: {
      ...data.outcome,
      grossPnl: figures.grossPnl,
      netPnl: figures.netPnl,
      rMultiple: figures.rMultiple,
      holdingMs: figures.holdingMs,
      ...(figures.status === 'closed' ? {} : { maeR: null, mfeR: null, exitReason: null }),
    },
    classification: data.context.triggerClassification,
    mistakes: [...new Set(data.mistakes)],
    tags: [...new Set(data.tags)],
    conceptIds: [...new Set(data.conceptIds)],
  };
}

/** "2h 05m", "3d 4h", "45m", "30s". */
export function formatHolding(ms: number | null): string {
  if (ms === null) return '—';
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 1) return `${Math.max(0, Math.round(ms / 1000))}s`;
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, '0')}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}
