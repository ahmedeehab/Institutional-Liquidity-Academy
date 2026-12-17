/**
 * A new session's configuration from the setup form: its markets (drawn from the concepts in scope with a fresh seed,
 * or a range of imported data), its account, costs, rules and clock.
 */

import type { DatasetRecord } from '@/db/records';
import { LIBRARY_LABELS } from '@/config/labels';
import type { MarketCondition, TimeframeId } from '@/engines/core';
import type { FillPresetId, SimMarketRef, SimPlaybookRef, SimSessionConfig } from '@/engines/execution/events';
import { RULE_PRESETS, SIMULATOR_MODE_INFO, type RulePresetId } from '@/engines/execution/presets';
import { drawMarkets, MODE_WINDOWS, sessionConcepts } from '@/engines/execution/select';
import type { SimulatorMode } from '@/engines/execution/types';
import { zonedWallToUtc } from '@/engines/core/zones';
import type { LabLevel, LabScope } from '@/engines/lab/types';
import type { SimConceptOption } from '../types';

export type SetupMode = Exclude<SimulatorMode, 'decision-drill'>;

export interface SetupValues {
  mode: SetupMode;
  scope: LabScope;
  level: LabLevel;
  condition: MarketCondition | null;
  /** Challenge days or gauntlet markets (one market otherwise). */
  count: number;
  balance: number;
  riskPercent: number;
  fillPreset: FillPresetId;
  rules: RulePresetId;
  timeframe: TimeframeId;
  /** Chart bars per second when playing. */
  speed: number;
  /** Backtests: the data, the first trading day (YYYY-MM-DD) and how many trading days. */
  dataset: DatasetRecord | null;
  startDate: string;
  days: number;
  /** The playbook version to trade by (optional). */
  playbook?: SimPlaybookRef | null;
}

/** A random seed for a session's markets. */
export function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000);
}

/** The first instant of a New York trading day: 17:00 New York the evening before. */
export function tradingDayOpen(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return zonedWallToUtc(Date.UTC(year, month - 1, day - 1, 17, 0), 'America/New_York');
}

/** The trading day (YYYY-MM-DD) an instant belongs to, in New York. */
export function tradingDayOf(time: number): string {
  for (let offset = 0; offset < 3; offset++) {
    const date = new Date(time + offset * 86_400_000).toISOString().slice(0, 10);
    if (tradingDayOpen(date) <= time && time < tradingDayOpen(nextDate(date))) return date;
  }
  return new Date(time).toISOString().slice(0, 10);
}

function nextDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function scopeLabel(scope: LabScope, concepts: readonly SimConceptOption[]): string {
  if (scope.kind === 'concept') return concepts.find((item) => item.id === scope.concept)?.title ?? scope.concept;
  if (scope.kind === 'library') return LIBRARY_LABELS[scope.library];
  return 'every library';
}

export function buildConfig(
  values: SetupValues,
  data: { concepts: readonly SimConceptOption[]; generatorVersion: string },
  seed: number,
): { config: SimSessionConfig } | { problem: string } {
  const rules = values.rules === 'none' ? null : RULE_PRESETS[values.rules];
  if (values.mode === 'challenge' && !rules) return { problem: 'Choose the challenge’s rules.' };
  const base = {
    mode: values.mode,
    chartTimeframe: values.timeframe,
    account: { currency: 'USD', startingBalance: values.balance },
    fillPreset: values.fillPreset,
    rules,
    defaultRiskPercent: values.riskPercent,
    playback: {
      pausable: values.mode !== 'gauntlet',
      guided: values.mode === 'guided-scenario',
      speed: values.speed,
    },
    seed,
    ...(values.playbook ? { playbook: values.playbook } : {}),
  } as const;

  if (values.mode === 'backtest') {
    const dataset = values.dataset;
    if (!dataset) return { problem: 'Choose the data to trade.' };
    const start = Math.max(dataset.range.from, tradingDayOpen(values.startDate));
    const end = Math.min(dataset.range.to, tradingDayOpen(values.startDate) + values.days * 86_400_000 - 1);
    if (!(end > start)) return { problem: 'The data has no bars from that day: choose another start.' };
    const market: SimMarketRef = {
      type: 'dataset',
      datasetId: dataset.id,
      name: dataset.name,
      instrument: dataset.instrument,
      start,
      end,
    };
    return {
      config: {
        ...base,
        name: `Backtest · ${dataset.name} · ${values.days} ${values.days === 1 ? 'day' : 'days'} from ${values.startDate}`,
        markets: [market],
        level: null,
        scope: null,
        condition: null,
      },
    };
  }

  const setupsOnly = values.mode === 'challenge' || values.mode === 'gauntlet';
  const pool = sessionConcepts(values.scope, data.concepts, setupsOnly);
  if (pool.length === 0)
    return {
      problem: setupsOnly
        ? 'None of those concepts has a setup to trade: choose another library or every library.'
        : 'No concepts match.',
    };
  const count = values.mode === 'challenge' || values.mode === 'gauntlet' ? values.count : 1;
  const markets = drawMarkets(
    {
      level: values.level,
      condition: values.condition,
      count,
      seed,
      window: MODE_WINDOWS[values.mode],
      generatorVersion: data.generatorVersion,
    },
    pool,
  );
  const title = SIMULATOR_MODE_INFO[values.mode].title;
  const name =
    values.mode === 'challenge'
      ? `${rules!.name} · ${count} days`
      : values.mode === 'gauntlet'
        ? `${title} · ${count} markets from ${scopeLabel(values.scope, data.concepts)}`
        : `${title} · ${scopeLabel(values.scope, data.concepts)}`;
  return {
    config: { ...base, name, markets, level: values.level, scope: values.scope, condition: values.condition },
  };
}

/**
 * The same session again: generated markets are drawn afresh from the same concepts with a new seed; a backtest plays
 * the same bars.
 */
export function againConfig(
  config: SimSessionConfig,
  data: { concepts: readonly SimConceptOption[]; generatorVersion: string },
  seed: number,
): SimSessionConfig {
  if (!config.scope || !config.level || config.mode === 'backtest' || config.mode === 'decision-drill')
    return { ...config, seed };
  const setupsOnly = config.mode === 'challenge' || config.mode === 'gauntlet';
  const markets = drawMarkets(
    {
      level: config.level,
      condition: config.condition,
      count: config.markets.length,
      seed,
      window: MODE_WINDOWS[config.mode],
      generatorVersion: data.generatorVersion,
    },
    sessionConcepts(config.scope, data.concepts, setupsOnly),
  );
  return markets.length > 0 ? { ...config, markets, seed } : { ...config, seed };
}
