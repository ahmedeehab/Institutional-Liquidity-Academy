/**
 * Prop-firm rules (Blueprint §14.2): the floors equity may not touch, the target that passes an evaluation, and the
 * conditions that go with it. In a challenge every market is one trading day.
 */

import type { SimState } from './events';
import type { AmountRule, PropRuleSet } from './types';

export function ruleAmount(rule: AmountRule, startingBalance: number): number {
  return rule.mode === 'percent' ? (startingBalance * rule.value) / 100 : rule.value;
}

/** Equity may not fall to this level today: the day's starting balance (or the higher of it and the day's starting equity) less the limit. */
export function dailyLossFloor(state: SimState, rules: PropRuleSet): number | null {
  if (!rules.dailyLoss) return null;
  const { dayStartBalance, dayStartEquity } = state.account;
  const start = rules.dailyLoss.basis === 'equity' ? Math.max(dayStartBalance, dayStartEquity) : dayStartBalance;
  return start - ruleAmount(rules.dailyLoss.limit, state.config.account.startingBalance);
}

/** Equity may not fall to this level at all: fixed, or trailing the high-water mark (and locking at the start). */
export function drawdownFloor(state: SimState, rules: PropRuleSet, highWaterMark = state.account.highWaterMark) {
  if (!rules.maxDrawdown) return null;
  const start = state.config.account.startingBalance;
  const limit = ruleAmount(rules.maxDrawdown.limit, start);
  if (rules.maxDrawdown.type === 'static') return start - limit;
  const trailing = highWaterMark - limit;
  return rules.maxDrawdown.trailUntil === 'locks-at-start' ? Math.min(trailing, start) : trailing;
}

export function targetBalance(state: SimState, rules: PropRuleSet): number | null {
  if (!rules.profitTarget) return null;
  return state.config.account.startingBalance + ruleAmount(rules.profitTarget, state.config.account.startingBalance);
}

/** Net P&L per trading day (per market in a challenge), from closed trades. */
export function dailyResults(state: SimState): Map<number, number> {
  const days = new Map<number, number>();
  for (const trade of state.trades) days.set(trade.market, (days.get(trade.market) ?? 0) + trade.netPnl);
  return days;
}

export interface PassCheck {
  passed: boolean;
  /** What still stands in the way, when the target is reached. */
  missing: string[];
}

/** An evaluation passes when the balance reaches the target with no position open, enough days and consistency. */
export function passCheck(state: SimState, rules: PropRuleSet): PassCheck {
  const target = targetBalance(state, rules);
  if (target === null || state.account.balance < target || state.position) return { passed: false, missing: [] };
  const missing: string[] = [];
  if (rules.minTradingDays !== null && state.account.tradingDays.length < rules.minTradingDays)
    missing.push(`${rules.minTradingDays} trading days (${state.account.tradingDays.length} so far)`);
  if (rules.consistency) {
    const days = [...dailyResults(state).values()];
    const total = days.reduce((sum, value) => sum + value, 0);
    const best = Math.max(0, ...days);
    if (total > 0 && best > total * rules.consistency.maxBestDayShare)
      missing.push(
        `consistency: the best day is ${Math.round((best * 100) / total)}% of the profit, above ${Math.round(rules.consistency.maxBestDayShare * 100)}%`,
      );
  }
  return { passed: missing.length === 0, missing };
}

export interface RuleGauge {
  id: 'daily-loss' | 'max-drawdown' | 'profit-target' | 'min-trading-days';
  label: string;
  /** How much of the limit is used (0–1), or progress towards a target. */
  used: number;
  detail: string;
  tone: 'ok' | 'warning' | 'danger' | 'done';
}

/** The rules as gauges for the account bar, at the given equity. */
export function ruleGauges(state: SimState, rules: PropRuleSet, equity: number, currency = 'USD'): RuleGauge[] {
  const money = (value: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
  const start = state.config.account.startingBalance;
  const gauges: RuleGauge[] = [];
  const tone = (used: number): RuleGauge['tone'] => (used >= 1 ? 'danger' : used >= 0.7 ? 'warning' : 'ok');
  if (rules.dailyLoss) {
    const limit = ruleAmount(rules.dailyLoss.limit, start);
    const lost = Math.max(0, state.account.dayStartBalance - equity);
    const used = Math.min(1, lost / limit);
    gauges.push({
      id: 'daily-loss',
      label: 'Daily loss',
      used,
      detail: `${money(lost)} of ${money(limit)}`,
      tone: tone(used),
    });
  }
  if (rules.maxDrawdown) {
    const floor = drawdownFloor(state, rules)!;
    const limit = ruleAmount(rules.maxDrawdown.limit, start);
    const room = Math.max(0, equity - floor);
    const used = Math.min(1, Math.max(0, 1 - room / limit));
    gauges.push({
      id: 'max-drawdown',
      label: rules.maxDrawdown.type === 'trailing' ? 'Trailing drawdown' : 'Max drawdown',
      used,
      detail: `floor ${money(floor)}, ${money(room)} of room`,
      tone: tone(used),
    });
  }
  const target = targetBalance(state, rules);
  if (target !== null) {
    const made = state.account.balance - start;
    const used = Math.max(0, Math.min(1, made / (target - start)));
    gauges.push({
      id: 'profit-target',
      label: 'Profit target',
      used,
      detail: `${money(made)} of ${money(target - start)}`,
      tone: used >= 1 ? 'done' : 'ok',
    });
  }
  if (rules.minTradingDays !== null) {
    const days = state.account.tradingDays.length;
    gauges.push({
      id: 'min-trading-days',
      label: 'Trading days',
      used: Math.min(1, days / rules.minTradingDays),
      detail: `${days} of ${rules.minTradingDays}`,
      tone: days >= rules.minTradingDays ? 'done' : 'ok',
    });
  }
  return gauges;
}
