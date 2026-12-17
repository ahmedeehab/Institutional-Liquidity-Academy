/**
 * Presets a session starts from: fill models per asset class, generic prop-firm rule sets (no firm names) and account
 * sizes. Every number is shown in the session's settings, so each result states its assumptions.
 */

import type { AssetClass, InstrumentSpec } from '../core';
import type { FillPresetId } from './events';
import type { FillModelConfig, PropRuleSet, SimulatorMode } from './types';

/** What each mode is, in the words the simulator uses. */
export const SIMULATOR_MODE_INFO: Record<SimulatorMode, { title: string; summary: string }> = {
  'free-replay': {
    title: 'Free replay',
    summary:
      'One generated market, bar by bar, from the open of the day its setup forms. Pause, step, skip ahead and trade.',
  },
  'guided-scenario': {
    title: 'Guided scenario',
    summary: 'The same market, but the clock stops at each turn of the story and says what just happened.',
  },
  'decision-drill': {
    title: 'Decision drill',
    summary: 'One decision per market, scored at once: the Learning Lab’s rounds.',
  },
  challenge: {
    title: 'Prop challenge',
    summary: 'An evaluation account under prop-firm rules, one market a trading day, the balance carried across days.',
  },
  gauntlet: {
    title: 'Gauntlet',
    summary: 'A run of markets that play on their own from shortly before each setup. No pausing: read it and act.',
  },
  backtest: {
    title: 'Backtest',
    summary: 'Trade your own imported data bar by bar, with the same fills, costs and rules.',
  },
};

/**
 * Typical costs per asset class on a raw-spread account (the kind prop firms use), in price units: the spread in
 * liquid hours, in the quiet Asian session and at the 17:00 rollover, and the commission per lot or contract per fill.
 */
const COSTS: Record<AssetClass, { spread: number; asia: number; rollover: number; commission: number }> = {
  fx: { spread: 0.00002, asia: 0.00006, rollover: 0.0003, commission: 3.5 },
  'index-future': { spread: 0.25, asia: 0.75, rollover: 1.5, commission: 2 },
  metal: { spread: 0.12, asia: 0.3, rollover: 0.8, commission: 3.5 },
  energy: { spread: 0.03, asia: 0.05, rollover: 0.1, commission: 3.5 },
  crypto: { spread: 10, asia: 15, rollover: 30, commission: 2 },
  equity: { spread: 0.02, asia: 0.05, rollover: 0.1, commission: 1 },
};

/** The fill model of a preset for an instrument. */
export function fillModelFor(preset: FillPresetId, instrument: InstrumentSpec): FillModelConfig {
  const costs = COSTS[instrument.assetClass];
  const ticks = (price: number) => Math.max(1, Math.round(price / instrument.tickSize));
  if (preset === 'ideal')
    return {
      intrabarPath: 'ohlc-heuristic',
      limitFill: 'touch',
      slippage: { fixedTicks: 0, atrFactor: 0, newsMultiplier: 1 },
      spread: { baseTicks: 0, asiaTicks: 0, rolloverTicks: 0, newsMultiplier: 1 },
      commission: { perUnit: 0, currency: 'USD' },
      newsWindowMinutes: 5,
    };
  const conservative = preset === 'conservative';
  return {
    intrabarPath: conservative ? 'conservative' : 'ohlc-heuristic',
    limitFill: 'through',
    slippage: { fixedTicks: conservative ? 2 : 1, atrFactor: conservative ? 0.06 : 0.03, newsMultiplier: 4 },
    spread: {
      baseTicks: ticks(costs.spread),
      asiaTicks: ticks(costs.asia),
      rolloverTicks: ticks(costs.rollover),
      newsMultiplier: 3,
    },
    commission: { perUnit: costs.commission, currency: 'USD' },
    newsWindowMinutes: 5,
  };
}

export const FILL_PRESETS: Record<FillPresetId, { title: string; summary: string }> = {
  realistic: {
    title: 'Realistic',
    summary:
      'Spreads that widen in Asia, at rollover and around news; stops slip by a tick plus a little of the 1-minute ATR; limits fill only when price trades through; commission on every fill.',
  },
  conservative: {
    title: 'Conservative',
    summary:
      'Realistic costs with twice the slippage, and inside every bar the adverse extreme trades first, so a stop and a target in the same bar always go against you.',
  },
  ideal: {
    title: 'Ideal',
    summary:
      'No spread, slippage or commission, and limits fill on a touch. Good for learning; flattering for results.',
  },
};

export const RULE_PRESET_IDS = ['none', 'one-step', 'two-step-1', 'two-step-2', 'funded'] as const;
export type RulePresetId = (typeof RULE_PRESET_IDS)[number];

/** Generic evaluation rule sets, modelled on common prop-firm programmes without naming any. */
export const RULE_PRESETS: Record<Exclude<RulePresetId, 'none'>, PropRuleSet> = {
  'one-step': {
    id: 'one-step',
    name: 'One-step evaluation',
    dailyLoss: { limit: { mode: 'percent', value: 4 }, basis: 'balance' },
    maxDrawdown: { limit: { mode: 'percent', value: 6 }, type: 'trailing', trailUntil: 'locks-at-start' },
    profitTarget: { mode: 'percent', value: 10 },
    minTradingDays: 3,
    newsRestriction: null,
    weekendHolding: false,
    consistency: { maxBestDayShare: 0.5 },
    maxRiskPerTrade: 2,
  },
  'two-step-1': {
    id: 'two-step-1',
    name: 'Two-step evaluation, phase 1',
    dailyLoss: { limit: { mode: 'percent', value: 5 }, basis: 'balance' },
    maxDrawdown: { limit: { mode: 'percent', value: 10 }, type: 'static', trailUntil: 'never' },
    profitTarget: { mode: 'percent', value: 8 },
    minTradingDays: 4,
    newsRestriction: null,
    weekendHolding: true,
    consistency: null,
    maxRiskPerTrade: 2,
  },
  'two-step-2': {
    id: 'two-step-2',
    name: 'Two-step evaluation, phase 2',
    dailyLoss: { limit: { mode: 'percent', value: 5 }, basis: 'balance' },
    maxDrawdown: { limit: { mode: 'percent', value: 10 }, type: 'static', trailUntil: 'never' },
    profitTarget: { mode: 'percent', value: 5 },
    minTradingDays: 4,
    newsRestriction: null,
    weekendHolding: true,
    consistency: null,
    maxRiskPerTrade: 2,
  },
  funded: {
    id: 'funded',
    name: 'Funded account',
    dailyLoss: { limit: { mode: 'percent', value: 5 }, basis: 'equity' },
    maxDrawdown: { limit: { mode: 'percent', value: 10 }, type: 'static', trailUntil: 'never' },
    profitTarget: null,
    minTradingDays: null,
    newsRestriction: { minutesBefore: 2, minutesAfter: 2, impacts: ['high'] },
    weekendHolding: false,
    consistency: null,
    maxRiskPerTrade: 1,
  },
};

export const STARTING_BALANCES = [10_000, 25_000, 50_000, 100_000, 200_000] as const;
export const RISK_PERCENTS = [0.25, 0.5, 1, 2] as const;
export const CHALLENGE_DAYS = [5, 10, 20] as const;
export const GAUNTLET_MARKETS = [3, 5, 10] as const;
/** Chart bars per second while playing. */
export const PLAY_SPEEDS = [1, 2, 4, 8, 16] as const;
