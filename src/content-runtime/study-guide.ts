/**
 * The study guide of a concept, from the compiled bundle and one generated example: the smart money narrative of the
 * clean example, the ten study examples (bullish, bearish, consolidation, trending, volatile, failed, trap,
 * multi-timeframe, real market and risk management), a worked risk example with real prices and position size, and
 * the timeframes and session window for finding the concept on a real chart. Deterministic: the concept pages build it
 * at build time, and the content compiler builds the same guide into the artifact guide chunks.
 */

import type { ExampleArchetype, MarketCondition, TimeframeId } from '@/engines/core';
import { formatPrice } from '@/engines/core/format';
import { sizeByRisk } from '@/engines/execution/instrument';
import type { ScenarioBundle } from '@/engines/scenario/bundle';
import { exampleRequest, type ScenarioInputs } from '@/engines/scenario/examples';
import { generateScenario } from '@/engines/scenario/generate';
import { hashString } from '@/engines/scenario/prng';
import { DEFAULT_SESSION_PROFILE } from '@/engines/scenario/session-clock';
import { mainTake } from '@/engines/scenario/transform';
import type { CompiledConceptBundle } from './library-types';
import {
  STUDY_ACCOUNT,
  type StudyExample,
  type StudyExampleKind,
  type StudyGuide,
  type StudyRisk,
} from './study-types';

const CONDITION_EXAMPLES: { kind: StudyExampleKind; label: string; condition: MarketCondition }[] = [
  { kind: 'bullish', label: 'Bullish example', condition: 'bull' },
  { kind: 'bearish', label: 'Bearish example', condition: 'bear' },
  { kind: 'consolidation', label: 'Consolidation example', condition: 'sideways' },
  { kind: 'trending', label: 'Trending example', condition: 'trending' },
  { kind: 'volatile', label: 'Volatile example', condition: 'volatile' },
];

const ARCHETYPE_EXAMPLES: { kind: StudyExampleKind; label: string; archetype: ExampleArchetype }[] = [
  { kind: 'failed', label: 'Failed example', archetype: 'failed' },
  { kind: 'trap', label: 'Trap example', archetype: 'trap' },
  { kind: 'multi-timeframe', label: 'Multi-timeframe example', archetype: 'multi-timeframe' },
];

const QUANTITY_UNITS: Record<string, string> = { fx: 'lots', 'index-future': 'contracts', metal: 'contracts' };

const TIMEFRAME_ORDER: TimeframeId[] = ['MN1', 'W1', 'D1', 'H4', 'H1', 'M15', 'M5', 'M1'];

function windowLabel(sessionId: string): string | null {
  const window = DEFAULT_SESSION_PROFILE.windows.find((candidate) => candidate.id === sessionId);
  if (window) {
    const pad = (value: number) => String(value).padStart(2, '0');
    const { start, end } = window.window;
    return `${window.label} (${pad(start.hour)}:${pad(start.minute)} to ${pad(end.hour)}:${pad(end.minute)} New York time)`;
  }
  return null;
}

/** The clean example of a concept, generated from its first curated seed. */
export interface CleanExample {
  scenario: ScenarioBundle | null;
  condition: MarketCondition;
  timeframe: TimeframeId;
}

export function cleanExample(bundle: CompiledConceptBundle, inputs: ScenarioInputs): CleanExample {
  const { concept, recipe } = bundle;
  const clean = concept.examples.find((item) => item.archetype === 'clean');
  const condition = clean?.condition ?? 'sideways';
  const seed = clean?.seeds[0] ?? hashString(`${concept.id}|clean|${condition}`) % 100_000;
  const result = generateScenario(exampleRequest({ recipe, condition, archetype: 'clean', seed }, inputs));
  return { scenario: result.ok ? result.value : null, condition, timeframe: clean?.primaryTimeframe ?? 'M15' };
}

/** The study guide of one concept from its clean example. */
export function studyGuideOf(bundle: CompiledConceptBundle, clean: CleanExample): StudyGuide {
  const { concept, recipe } = bundle;
  const slot = (archetype: ExampleArchetype) => concept.examples.find((item) => item.archetype === archetype);

  const examples: StudyExample[] = [
    ...CONDITION_EXAMPLES.map(({ kind, label, condition }): StudyExample => ({
      kind,
      label,
      cell: { archetype: 'clean', condition },
      anchor: null,
      tier: concept.conditions[condition]?.reliabilityTier ?? null,
      text: concept.conditions[condition]?.behaviour ?? '',
    })),
    ...ARCHETYPE_EXAMPLES.map(({ kind, label, archetype }): StudyExample => {
      const curated = slot(archetype);
      const condition = curated?.condition ?? 'sideways';
      return {
        kind,
        label,
        cell: { archetype, condition },
        anchor: null,
        tier: concept.conditions[condition]?.reliabilityTier ?? null,
        text: curated?.objective ?? '',
      };
    }),
    {
      kind: 'real-market',
      label: 'Real-market example',
      cell: null,
      anchor: 'real-market',
      tier: null,
      text: 'How to find it on a live chart, step by step, and how to practise it on your own price history.',
    },
    {
      kind: 'risk',
      label: 'Risk management example',
      cell: null,
      anchor: 'risk-management',
      tier: null,
      text: `The clean example sized for a ${STUDY_ACCOUNT.balance.toLocaleString('en-US')} ${STUDY_ACCOUNT.currency} account risking ${STUDY_ACCOUNT.riskPercent}%.`,
    },
  ];

  const take = mainTake(recipe.events);
  const anchor = take?.anchor;
  const window =
    anchor?.type === 'session'
      ? windowLabel(anchor.sessionId)
      : anchor?.type === 'clock'
        ? `${String(anchor.time.hour).padStart(2, '0')}:${String(anchor.time.minute).padStart(2, '0')} New York time`
        : null;

  const timeframes = TIMEFRAME_ORDER.flatMap((timeframe) => {
    const profile = concept.mtf.profiles[timeframe];
    return profile && profile.role !== 'context' && profile.role !== 'not-applicable'
      ? [{ timeframe, role: profile.role, note: profile.notes }]
      : [];
  }).slice(0, 3);

  const scenario = clean.scenario;
  if (!scenario) return { narrative: null, examples, risk: null, window, timeframes };
  const narrative = {
    instrument: scenario.instrument.symbol,
    timeframe: clean.timeframe,
    condition: clean.condition,
    steps: scenario.groundTruth.narrative.map((step) => step.text),
  };

  const level = (id: string) => {
    const annotation = scenario.groundTruth.annotations.find((item) => item.id === id);
    return annotation?.geometry.type === 'level' ? annotation.geometry.price : null;
  };
  const entry = level('plan-entry');
  const stop = level('plan-stop');
  const target = level('plan-target');
  let risk: StudyRisk | null = null;
  if (entry !== null && stop !== null && target !== null && entry !== stop) {
    const instrument = scenario.instrument;
    const sizing = sizeByRisk(STUDY_ACCOUNT.balance, STUDY_ACCOUNT.riskPercent, entry, stop, instrument);
    const reward = Math.abs(target - entry) / Math.abs(entry - stop);
    const price = (value: number) => formatPrice(value, instrument.pricePrecision);
    risk = {
      instrument: instrument.symbol,
      timeframe: clean.timeframe,
      direction: entry > stop ? 'long' : 'short',
      entry: price(entry),
      stop: price(stop),
      target: price(target),
      stopDistance: price(Math.abs(entry - stop)),
      stopTicks: sizing.stopTicks,
      reward: Math.round(reward * 10) / 10,
      quantity: sizing.quantity,
      quantityUnit: QUANTITY_UNITS[instrument.assetClass] ?? 'units',
      riskAmount: Math.round(sizing.riskAmount * 100) / 100,
      rewardAmount: Math.round(sizing.riskAmount * reward * 100) / 100,
      warnings: sizing.warnings,
    };
  }
  return { narrative, examples, risk, window, timeframes };
}
