/**
 * Order validation and brackets. An intent becomes an entry order plus a protective stop and one to three targets
 * (OCO: the stop cancels the targets, the last target cancels the stop). Prices are rounded to the tick; an intent
 * that cannot be placed returns the reason in plain words.
 */

import type { InstrumentSpec, OrderId, UtcMs } from '../core';
import { directionOf, roundToTick, sign, sizeByRisk, splitQuantity } from './instrument';
import type { Order, OrderIntent, PropRuleSet, RiskSizingResult } from './types';

export interface Quote {
  bid: number;
  ask: number;
}

export interface BracketPlan {
  entry: Order;
  stop: Order;
  targets: Order[];
  sizing: RiskSizingResult;
}

const MAX_TARGETS = 3;

/** The price the entry is expected at: the ask or bid for a market order, else its limit (or trigger). */
export function plannedEntry(intent: OrderIntent, quote: Quote): number | null {
  if (intent.type === 'market') return intent.side === 'buy' ? quote.ask : quote.bid;
  if (intent.type === 'stop-limit') return intent.limitPrice;
  return intent.price;
}

/** Why the intent cannot be placed against the quote, or null. */
export function intentProblem(intent: OrderIntent, quote: Quote, instrument: InstrumentSpec): string | null {
  const buy = intent.side === 'buy';
  const p = (value: number) => value.toFixed(instrument.pricePrecision);
  if (intent.type !== 'market' && (intent.price === null || !(intent.price > 0))) return 'Set the order price.';
  if (intent.type === 'stop-limit' && (intent.limitPrice === null || !(intent.limitPrice > 0)))
    return 'Set the stop-limit order’s limit price.';
  const price = intent.price ?? 0;
  switch (intent.type) {
    case 'limit':
      if (buy && price >= quote.ask)
        return `A buy limit goes below the ask (${p(quote.ask)}); for a buy above it, use a stop order.`;
      if (!buy && price <= quote.bid)
        return `A sell limit goes above the bid (${p(quote.bid)}); for a sell below it, use a stop order.`;
      break;
    case 'stop':
      if (buy && price <= quote.ask)
        return `A buy stop goes above the ask (${p(quote.ask)}); for a buy below it, use a limit order.`;
      if (!buy && price >= quote.bid)
        return `A sell stop goes below the bid (${p(quote.bid)}); for a sell above it, use a limit order.`;
      break;
    case 'stop-limit':
      if (buy && price <= quote.ask) return `A buy stop-limit triggers above the ask (${p(quote.ask)}).`;
      if (!buy && price >= quote.bid) return `A sell stop-limit triggers below the bid (${p(quote.bid)}).`;
      if (buy && (intent.limitPrice ?? 0) < price) return 'A buy stop-limit’s limit goes at or above its stop.';
      if (!buy && (intent.limitPrice ?? 0) > price) return 'A sell stop-limit’s limit goes at or below its stop.';
      break;
    case 'market':
      break;
  }
  const entry = plannedEntry(intent, quote)!;
  const direction = directionOf(intent.side);
  const s = sign(direction);
  if (!(intent.stopLoss > 0)) return 'Set a stop loss: every trade in the simulator has one.';
  if ((entry - intent.stopLoss) * s <= 0)
    return `The stop goes ${buy ? 'below' : 'above'} the entry for a ${direction === 'long' ? 'long' : 'short'}.`;
  if (intent.type === 'market' && (buy ? intent.stopLoss >= quote.bid : intent.stopLoss <= quote.ask))
    return 'The stop is already through the price: it would fill at once.';
  if (intent.targets.length === 0) return 'Set at least one target.';
  if (intent.targets.length > MAX_TARGETS) return `A bracket has at most ${MAX_TARGETS} targets.`;
  for (const [index, target] of intent.targets.entries()) {
    if (!(target.price > 0)) return `Set target ${index + 1}’s price.`;
    if ((target.price - entry) * s <= 0)
      return `Target ${index + 1} goes ${buy ? 'above' : 'below'} the entry for a ${direction === 'long' ? 'long' : 'short'}.`;
    if (!(target.fraction > 0)) return `Target ${index + 1} closes nothing: give it a share of the position.`;
  }
  const total = intent.targets.reduce((sum, target) => sum + target.fraction, 0);
  if (Math.abs(total - 1) > 0.001) return 'The targets’ shares must add up to 100%.';
  return null;
}

/**
 * Builds the bracket for an intent: sized by risk (or the quantity given), rounded, split across the targets, and
 * checked against the rules' maximum risk per trade.
 */
export function buildBracket(
  intent: OrderIntent,
  quote: Quote,
  balance: number,
  instrument: InstrumentSpec,
  rules: PropRuleSet | null,
  at: UtcMs,
  market: number,
  newId: () => OrderId,
): BracketPlan | { problem: string } {
  const rounded: OrderIntent = {
    ...intent,
    price: intent.price === null ? null : roundToTick(intent.price, instrument),
    limitPrice: intent.limitPrice === null ? null : roundToTick(intent.limitPrice, instrument),
    stopLoss: roundToTick(intent.stopLoss, instrument),
    targets: intent.targets.map((target) => ({ ...target, price: roundToTick(target.price, instrument) })),
  };
  const problem = intentProblem(rounded, quote, instrument);
  if (problem) return { problem };
  const entryPrice = plannedEntry(rounded, quote)!;
  let sizing: RiskSizingResult;
  if (rounded.sizing.mode === 'risk-percent') {
    if (!(rounded.sizing.riskPercent > 0)) return { problem: 'Set the risk per trade.' };
    sizing = sizeByRisk(balance, rounded.sizing.riskPercent, entryPrice, rounded.stopLoss, instrument);
  } else {
    const quantity = rounded.sizing.quantity;
    if (!(quantity >= instrument.minQuantity)) return { problem: `The smallest size is ${instrument.minQuantity}.` };
    const stopTicks = Math.round(Math.abs(entryPrice - rounded.stopLoss) / instrument.tickSize);
    const riskAmount = stopTicks * instrument.tickValue * quantity;
    sizing = { quantity, riskAmount, riskPercent: (riskAmount * 100) / balance, stopTicks, warnings: [] };
  }
  if (sizing.quantity <= 0) return { problem: sizing.warnings[0] ?? 'The size rounds to nothing.' };
  if (
    rules?.maxRiskPerTrade !== null &&
    rules?.maxRiskPerTrade !== undefined &&
    sizing.riskPercent > rules.maxRiskPerTrade + 1e-9
  )
    return {
      problem: `This trade risks ${sizing.riskPercent.toFixed(2)}% of the balance; the rules allow ${rules.maxRiskPerTrade}% a trade.`,
    };
  const quantities = splitQuantity(
    sizing.quantity,
    rounded.targets.map((target) => target.fraction),
    instrument,
  );
  if (quantities.some((quantity) => quantity < instrument.minQuantity))
    return {
      problem: `${sizing.quantity} is too small to split across ${rounded.targets.length} targets: use fewer targets or more risk.`,
    };
  const base = {
    market,
    triggered: false,
    tif: rounded.tif,
    createdAt: at,
    updatedAt: at,
    filledQuantity: 0,
    averageFillPrice: null,
  };
  const entry: Order = {
    ...base,
    id: newId(),
    side: rounded.side,
    type: rounded.type,
    role: 'entry',
    quantity: sizing.quantity,
    price: rounded.type === 'market' ? null : rounded.price,
    limitPrice: rounded.type === 'stop-limit' ? rounded.limitPrice : null,
    status: 'working',
    parentId: null,
    target: null,
  };
  const exit = rounded.side === 'buy' ? 'sell' : 'buy';
  const stop: Order = {
    ...base,
    id: newId(),
    side: exit,
    type: 'stop',
    role: 'stop-loss',
    quantity: sizing.quantity,
    price: rounded.stopLoss,
    limitPrice: null,
    status: 'pending',
    parentId: entry.id,
    target: null,
  };
  const targets = rounded.targets.map((target, index): Order => ({
    ...base,
    id: newId(),
    side: exit,
    type: 'limit',
    role: 'take-profit',
    quantity: quantities[index]!,
    price: target.price,
    limitPrice: null,
    status: 'pending',
    parentId: entry.id,
    target: index + 1,
  }));
  return { entry, stop, targets, sizing };
}

/** Planned reward of each target in R of the stop distance. */
export function plannedR(entry: number, stop: number, targets: readonly number[]): number[] {
  const risk = Math.abs(entry - stop);
  return targets.map((target) => (risk > 0 ? Math.abs(target - entry) / risk : 0));
}
