/**
 * The order ticket's draft: what the learner has typed, turned into an order intent and previewed against the
 * current quote with the engine's own bracket builder (so the preview and the order agree).
 */

import type { InstrumentSpec, Side } from '@/engines/core';
import type { SimState } from '@/engines/execution/events';
import { currentQuote } from '@/engines/execution/session';
import type { Market } from '@/engines/execution/market';
import { buildBracket, plannedEntry, plannedR } from '@/engines/execution/orders';
import type { OrderIntent, OrderType, TimeInForce } from '@/engines/execution/types';

export interface TargetDraft {
  price: string;
  /** Percent of the position. */
  share: string;
}

export interface TicketDraft {
  side: Side;
  type: OrderType;
  price: string;
  limitPrice: string;
  stopLoss: string;
  targets: TargetDraft[];
  sizing: 'risk' | 'quantity';
  riskPercent: string;
  quantity: string;
  tif: TimeInForce;
  note: string;
}

/** Target splits offered for one, two and three targets. */
export const TARGET_SHARES: Record<number, string[]> = { 1: ['100'], 2: ['50', '50'], 3: ['50', '25', '25'] };

export function emptyDraft(riskPercent: number): TicketDraft {
  return {
    side: 'buy',
    type: 'limit',
    price: '',
    limitPrice: '',
    stopLoss: '',
    targets: [{ price: '', share: '100' }],
    sizing: 'risk',
    riskPercent: String(riskPercent),
    quantity: '',
    tif: 'gtc',
    note: '',
  };
}

const number = (text: string) => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(value) ? null : value;
};

/** The intent a draft describes, or what is missing. */
export function draftToIntent(draft: TicketDraft): { intent: OrderIntent } | { problem: string } {
  const price = draft.type === 'market' ? null : number(draft.price);
  if (draft.type !== 'market' && price === null) return { problem: 'Set the order price.' };
  const limitPrice = draft.type === 'stop-limit' ? number(draft.limitPrice) : null;
  if (draft.type === 'stop-limit' && limitPrice === null) return { problem: 'Set the limit price.' };
  const stopLoss = number(draft.stopLoss);
  if (stopLoss === null) return { problem: 'Set the stop loss.' };
  const targets = [];
  for (const [index, target] of draft.targets.entries()) {
    const targetPrice = number(target.price);
    const share = number(target.share);
    if (targetPrice === null) return { problem: `Set target ${index + 1}.` };
    if (share === null || share <= 0) return { problem: `Give target ${index + 1} a share of the position.` };
    targets.push({ price: targetPrice, fraction: share / 100 });
  }
  const riskPercent = number(draft.riskPercent);
  const quantity = number(draft.quantity);
  if (draft.sizing === 'risk' && (riskPercent === null || riskPercent <= 0)) return { problem: 'Set the risk.' };
  if (draft.sizing === 'quantity' && (quantity === null || quantity <= 0)) return { problem: 'Set the size.' };
  return {
    intent: {
      side: draft.side,
      type: draft.type,
      price,
      limitPrice,
      stopLoss,
      targets,
      sizing:
        draft.sizing === 'risk'
          ? { mode: 'risk-percent', riskPercent: riskPercent! }
          : { mode: 'quantity', quantity: quantity! },
      tif: draft.tif,
      note: draft.note.trim() || null,
    },
  };
}

export interface TicketPreview {
  entry: number;
  quantity: number;
  riskAmount: number;
  riskPercent: number;
  /** Each target's reward in R. */
  rewards: number[];
  warnings: string[];
}

/** The order as the engine would build it now, or why it would be refused. */
export function previewDraft(
  draft: TicketDraft,
  state: SimState,
  market: Market,
): { preview: TicketPreview } | { problem: string } {
  const parsed = draftToIntent(draft);
  if ('problem' in parsed) return parsed;
  const quote = currentQuote(state, market);
  const plan = buildBracket(
    parsed.intent,
    quote,
    state.account.balance,
    market.instrument,
    state.config.rules,
    state.now,
    market.index,
    () => 'preview',
  );
  if ('problem' in plan) return plan;
  const entry = plannedEntry(parsed.intent, quote) ?? quote.bid;
  return {
    preview: {
      entry,
      quantity: plan.sizing.quantity,
      riskAmount: plan.sizing.riskAmount,
      riskPercent: plan.sizing.riskPercent,
      rewards: plannedR(
        entry,
        plan.stop.price ?? entry,
        plan.targets.map((target) => target.price ?? entry),
      ),
      warnings: plan.sizing.warnings,
    },
  };
}

/** A price typed into the ticket, rounded to the instrument's tick for display. */
export function priceText(price: number, instrument: Pick<InstrumentSpec, 'pricePrecision'>): string {
  return price.toFixed(instrument.pricePrecision);
}
