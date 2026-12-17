/**
 * Imported trades as journal entries, and the duplicate check (Blueprint §15.1 import): a trade is already in the
 * journal when the same account has a trade of the same symbol opened at the same minute with the same size, or an
 * imported trade with the same ticket.
 */

import type { CurrencyCode, UtcMs } from '../core';
import type { ImportTradeKind, ParsedTradeRow } from '../importers/types';
import { deriveEntry, normaliseSymbol, specPointValue, totalQuantity } from './derive';
import { EMPTY_CONTEXT, EMPTY_OUTCOME, EMPTY_PLAN, EMPTY_PSYCHOLOGY, EMPTY_REVIEW } from './entry';
import type { JournalEntryData } from './types';

const MINUTE = 60_000;

export interface ImportOptions {
  mappingId: string;
  kind: ImportTradeKind;
  /** The account named in the wizard, for rows without one. */
  account: string;
  currency: CurrencyCode;
}

const accountKey = (account: string | null | undefined) => (account ?? '').trim().toLowerCase();

/** The duplicate key of a trade: account, symbol, open minute and size. */
export function tradeKey(account: string | null, symbol: string, openedAt: UtcMs, quantity: number): string {
  return [accountKey(account), normaliseSymbol(symbol), Math.floor(openedAt / MINUTE), quantity.toFixed(4)].join('|');
}

export function entryKey(entry: Pick<JournalEntryData, 'source' | 'instrument' | 'openedAt' | 'entries'>): string {
  const account = entry.source.type === 'import' ? entry.source.account : null;
  return tradeKey(account, entry.instrument, entry.openedAt, totalQuantity(entry.entries));
}

const ticketKey = (account: string | null, ticket: string) => `${accountKey(account)}#${ticket.trim()}`;

/** Keys of the journal's entries, to check imported rows against. */
export interface ExistingKeys {
  trades: Set<string>;
  tickets: Set<string>;
}

export function existingKeys(
  entries: readonly Pick<JournalEntryData, 'source' | 'instrument' | 'openedAt' | 'entries'>[],
): ExistingKeys {
  const trades = new Set<string>();
  const tickets = new Set<string>();
  for (const entry of entries) {
    trades.add(entryKey(entry));
    if (entry.source.type === 'import' && entry.source.externalId)
      tickets.add(ticketKey(entry.source.account, entry.source.externalId));
  }
  return { trades, tickets };
}

export type RowVerdict = 'new' | 'in-journal' | 'repeated-in-file';

export interface CheckedRow {
  row: ParsedTradeRow;
  verdict: RowVerdict;
}

/** Each row marked new, already in the journal, or a repeat of an earlier row of the same file. */
export function checkDuplicates(
  rows: readonly ParsedTradeRow[],
  existing: ExistingKeys,
  account: string,
): CheckedRow[] {
  const seenTrades = new Set<string>();
  const seenTickets = new Set<string>();
  return rows.map((row) => {
    const rowAccount = row.account ?? account;
    const trade = tradeKey(rowAccount, row.symbol, row.openTime, row.quantity);
    const ticket = row.externalId ? ticketKey(rowAccount, row.externalId) : null;
    let verdict: RowVerdict = 'new';
    if (existing.trades.has(trade) || (ticket !== null && existing.tickets.has(ticket))) verdict = 'in-journal';
    else if (seenTrades.has(trade) || (ticket !== null && seenTickets.has(ticket))) verdict = 'repeated-in-file';
    seenTrades.add(trade);
    if (ticket !== null) seenTickets.add(ticket);
    return { row, verdict };
  });
}

/**
 * The point value an imported trade implies: the platform's profit over the price move and size, which carries the
 * platform's own contract size and currency conversion. Falls back to the instrument's when the trade did not move.
 */
export function impliedPointValue(row: ParsedTradeRow, symbol: string): number | null {
  if (row.profit !== null && row.exitPrice !== null) {
    const move = (row.exitPrice - row.entryPrice) * (row.direction === 'long' ? 1 : -1) * row.quantity;
    if (Math.abs(move) > 1e-12) {
      const value = row.profit / move;
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  return specPointValue(symbol);
}

/** An imported row as a journal entry, derived and unreviewed. */
export function entryFromImportedRow(row: ParsedTradeRow, options: ImportOptions): JournalEntryData {
  const instrument = normaliseSymbol(row.symbol);
  const closed = row.closeTime !== null && row.exitPrice !== null;
  const data: JournalEntryData = {
    kind: options.kind,
    status: closed ? 'closed' : 'open',
    instrument,
    direction: row.direction,
    entries: [{ price: row.entryPrice, quantity: row.quantity, time: row.openTime }],
    exits: closed ? [{ price: row.exitPrice!, quantity: row.quantity, time: row.closeTime! }] : [],
    stopLoss: row.stopLoss,
    targets: row.takeProfit !== null ? [row.takeProfit] : [],
    pointValue: impliedPointValue(row, instrument),
    riskAmount: null,
    riskPercent: null,
    currency: options.currency,
    openedAt: row.openTime,
    closedAt: row.closeTime,
    context: { ...EMPTY_CONTEXT, conditions: [], timeframes: [] },
    plan: { ...EMPTY_PLAN, checklist: {} },
    outcome: { ...EMPTY_OUTCOME, fees: row.fees },
    psychology: { ...EMPTY_PSYCHOLOGY, emotions: [], ruleBreaks: [] },
    review: { ...EMPTY_REVIEW },
    notes: row.comment ?? '',
    attachmentIds: [],
    source: {
      type: 'import',
      mappingId: options.mappingId,
      externalId: row.externalId,
      account: row.account ?? (options.account.trim() || null),
    },
    scenario: null,
    playbookId: null,
    classification: null,
    conceptIds: [],
    mistakes: [],
    tags: [],
  };
  return deriveEntry(data);
}
