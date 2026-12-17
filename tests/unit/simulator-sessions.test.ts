/**
 * How sessions are made: markets drawn from the session's seed (only concepts with a setup for challenges and
 * gauntlets), the window of each market a mode plays, the configuration from the setup form, playing a session again,
 * and New York trading days across daylight saving.
 */

import { describe, expect, it } from 'vitest';
import { drawMarkets, MODE_WINDOWS, RULE_PRESETS, scenarioRange, sessionConcepts } from '@/engines/execution';
import { tradingDayOf as scenarioDayOf, tradingDayStart } from '@/engines/scenario/session-clock';
import { mainTake } from '@/engines/scenario/transform';
import {
  againConfig,
  buildConfig,
  tradingDayOf,
  tradingDayOpen,
  type SetupValues,
} from '@/features/simulator/lib/setup';
import type { SimConceptOption } from '@/features/simulator/types';
import { conceptBundle, curatedExample } from '../helpers/library';

const concepts: SimConceptOption[] = [
  { id: 'ict-2022-model', title: 'ICT 2022 model', library: 'entry-models', labs: ['map', 'plan'] },
  { id: 'silver-bullet', title: 'Silver bullet', library: 'entry-models', labs: ['map', 'plan'] },
  { id: 'liquidity-sweeps', title: 'Liquidity sweeps', library: 'liquidity', labs: ['map', 'classify'] },
];

const values = (patch: Partial<SetupValues> = {}): SetupValues => ({
  mode: 'free-replay',
  scope: { kind: 'all' },
  level: 'standard',
  condition: null,
  count: 5,
  balance: 50_000,
  riskPercent: 0.5,
  fillPreset: 'realistic',
  rules: 'none',
  timeframe: 'M5',
  speed: 2,
  dataset: null,
  startDate: '',
  days: 1,
  ...patch,
});

describe('drawing markets', () => {
  it('draws the same markets from the same seed, spread across the concepts', () => {
    const draw = {
      level: 'standard' as const,
      condition: null,
      count: 6,
      seed: 42,
      window: MODE_WINDOWS.challenge,
      generatorVersion: '1.6.0',
    };
    const first = drawMarkets(draw, concepts);
    expect(drawMarkets(draw, concepts)).toEqual(first);
    expect(first).toHaveLength(6);
    expect(new Set(first.map((ref) => ref.conceptId)).size).toBe(3);
    expect(drawMarkets({ ...draw, seed: 43 }, concepts)).not.toEqual(first);
    expect(drawMarkets({ ...draw, condition: 'news' }, concepts).every((ref) => ref.condition === 'news')).toBe(true);
  });

  it('keeps to concepts with a setup when the mode trades one', () => {
    expect(sessionConcepts({ kind: 'all' }, concepts, true).map((concept) => concept.id)).toEqual([
      'ict-2022-model',
      'silver-bullet',
    ]);
    expect(sessionConcepts({ kind: 'library', library: 'liquidity' }, concepts, false)).toHaveLength(1);
    expect(sessionConcepts({ kind: 'concept', concept: 'silver-bullet' }, concepts, true)).toHaveLength(1);
  });
});

describe('market windows', () => {
  const bundle = curatedExample('ict-2022-model');
  const takeId = mainTake(conceptBundle('ict-2022-model').recipe.events)?.id ?? null;
  const take = bundle.groundTruth.events.find((event) => event.type === 'take-liquidity' && event.specId === takeId)!;
  const base = bundle.bars.M1!;

  it('opens a challenge day at 17:00 New York before the take and closes it a day later', () => {
    const { startIndex, endIndex } = scenarioRange(bundle, takeId, MODE_WINDOWS.challenge);
    const open = tradingDayStart(scenarioDayOf(take.startedAt));
    expect(base.t[startIndex]).toBeGreaterThanOrEqual(open);
    expect(base.t[startIndex - 1]).toBeLessThan(open);
    expect(base.t[endIndex]).toBeLessThan(open + 86_400_000);
    expect(base.t[endIndex]).toBeGreaterThan(take.completedAt);
  });

  it('starts a gauntlet market 90 minutes before the take and ends it an hour after the setup', () => {
    const { startIndex, endIndex } = scenarioRange(bundle, takeId, MODE_WINDOWS.gauntlet);
    expect(take.startedAt - base.t[startIndex]!).toBe(90 * 60_000);
    const delivered = bundle.groundTruth.events.find((event) => event.type === 'deliver')!;
    expect(base.t[endIndex]).toBeGreaterThanOrEqual(delivered.completedAt + 59 * 60_000);
    const replay = scenarioRange(bundle, takeId, MODE_WINDOWS['free-replay']);
    expect(replay.endIndex).toBe(base.length - 1);
  });
});

describe('session configuration', () => {
  const data = { concepts, generatorVersion: '1.6.0' };

  it('builds each mode’s session', () => {
    const replay = buildConfig(values(), data, 7);
    expect('config' in replay && replay.config).toMatchObject({
      mode: 'free-replay',
      name: 'Free replay · every library',
      account: { startingBalance: 50_000 },
      rules: null,
      playback: { pausable: true, guided: false, speed: 2 },
      scope: { kind: 'all' },
    });
    expect('config' in replay && replay.config.markets).toHaveLength(1);

    expect(buildConfig(values({ mode: 'challenge' }), data, 7)).toEqual({ problem: 'Choose the challenge’s rules.' });
    const challenge = buildConfig(values({ mode: 'challenge', rules: 'two-step-1', count: 10 }), data, 7);
    expect('config' in challenge && challenge.config.name).toBe('Two-step evaluation, phase 1 · 10 days');
    expect(
      'config' in challenge && challenge.config.markets.map((ref) => ref.type === 'scenario' && ref.window),
    ).toEqual(Array.from({ length: 10 }, () => MODE_WINDOWS.challenge));
    expect('config' in challenge && challenge.config.rules).toEqual(RULE_PRESETS['two-step-1']);

    const gauntlet = buildConfig(
      values({ mode: 'gauntlet', scope: { kind: 'library', library: 'liquidity' } }),
      data,
      7,
    );
    expect(gauntlet).toEqual({
      problem: 'None of those concepts has a setup to trade: choose another library or every library.',
    });
    const guided = buildConfig(values({ mode: 'guided-scenario' }), data, 7);
    expect('config' in guided && guided.config.playback).toMatchObject({ guided: true, pausable: true });
  });

  it('builds a backtest over the chosen trading days of the data', () => {
    const dataset = {
      id: 'data-1',
      name: 'EURUSD 2025',
      instrument: 'EURUSD',
      baseTimeframe: 'M1',
      range: { from: Date.UTC(2025, 2, 3), to: Date.UTC(2025, 2, 20) },
    } as Parameters<typeof buildConfig>[0]['dataset'];
    const built = buildConfig(values({ mode: 'backtest', dataset, startDate: '2025-03-11', days: 2 }), data, 7);
    expect('config' in built && built.config.markets[0]).toEqual({
      type: 'dataset',
      datasetId: 'data-1',
      name: 'EURUSD 2025',
      instrument: 'EURUSD',
      // After daylight saving began on 9 March, 17:00 New York is 21:00 UTC.
      start: Date.UTC(2025, 2, 10, 21),
      end: Date.UTC(2025, 2, 12, 21) - 1,
    });
    expect(buildConfig(values({ mode: 'backtest' }), data, 7)).toEqual({ problem: 'Choose the data to trade.' });
  });

  it('plays a session again with new markets from the same concepts', () => {
    const built = buildConfig(values({ mode: 'gauntlet', count: 3 }), data, 7);
    if (!('config' in built)) throw new Error(built.problem);
    const again = againConfig(built.config, data, 8);
    expect(again.seed).toBe(8);
    expect(again.markets).toHaveLength(3);
    expect(again.markets).not.toEqual(built.config.markets);
    expect(again.markets.every((ref) => ref.type === 'scenario' && ref.conceptId !== 'liquidity-sweeps')).toBe(true);
  });

  it('finds New York trading days across daylight saving', () => {
    expect(tradingDayOpen('2025-01-14')).toBe(Date.UTC(2025, 0, 13, 22));
    expect(tradingDayOpen('2025-07-14')).toBe(Date.UTC(2025, 6, 13, 21));
    expect(tradingDayOf(Date.UTC(2025, 6, 13, 21, 30))).toBe('2025-07-14');
    expect(tradingDayOf(Date.UTC(2025, 6, 13, 20, 59))).toBe('2025-07-13');
  });
});
