/**
 * The feature registry (Blueprint §18.2): every fact a playbook rule can test, with its type, the operators that make
 * sense for it, its values and where it can be read. The builder renders its pickers from this list, the evaluator and
 * the validator dispatch on it, and the readers (scan, simulator, journal) fill snapshots keyed by it.
 *
 * Measurements follow the house A+ rubric (`content/grading/rubric.yaml`): a feature named like a rubric factor is
 * read with the rubric's own thresholds, so a playbook and a grade cannot disagree about the same market.
 */

import {
  BIAS_LABELS,
  BREAK_KIND_LABELS,
  CLASS_LABELS,
  CONDITION_LABELS,
  LIQUIDITY_TIER_LABELS,
  PD_ARRAY_LABELS,
  POOL_TYPE_LABELS,
} from '../core/labels';
import {
  LIQUIDITY_CLASSES,
  LIQUIDITY_POOL_TYPES,
  LIQUIDITY_TIERS,
  MARKET_CONDITIONS,
  PD_ARRAY_TYPES,
  STRUCTURE_BREAK_KINDS,
} from '../core';
import { DEFAULT_SESSION_PROFILE } from '../scenario/session-clock';
import type {
  FeatureCondition,
  FeatureDefinition,
  FeatureGroup,
  FeatureKey,
  FeatureOperator,
  FeatureOption,
  FeatureSource,
  RetiredFeature,
} from './types';

/** Bumped when a feature is added, changes meaning or retires; exports record it. */
export const FEATURE_REGISTRY_VERSION = '1.0.0';

export const FEATURE_GROUP_LABELS: Record<FeatureGroup, string> = {
  context: 'Context',
  time: 'Time',
  liquidity: 'Liquidity',
  structure: 'Structure',
  entry: 'Entry',
  risk: 'Risk',
  setup: 'Setup',
};

export const OPERATOR_LABELS: Record<FeatureOperator, string> = {
  is: 'is',
  in: 'is any of',
  'not-in': 'is none of',
  gt: 'is more than',
  gte: 'is at least',
  lt: 'is less than',
  lte: 'is at most',
  between: 'is between',
};

/** Operators for a list feature read differently: "include any of". */
export const LIST_OPERATOR_LABELS: Partial<Record<FeatureOperator, string>> = {
  in: 'include any of',
  'not-in': 'include none of',
};

const BOOLEAN_OPERATORS: readonly FeatureOperator[] = ['is'];
const SET_OPERATORS: readonly FeatureOperator[] = ['in', 'not-in'];
const NUMBER_OPERATORS: readonly FeatureOperator[] = ['gte', 'lte', 'gt', 'lt', 'between'];

const options = <T extends string>(values: readonly T[], labels: Record<T, string>): FeatureOption[] =>
  values.map((value) => ({ value, label: labels[value] }));

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
const WEEKDAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

/** The session profile's windows (killzones, sessions, the opening range, the silver bullet macro). */
export const WINDOW_OPTIONS: readonly FeatureOption[] = DEFAULT_SESSION_PROFILE.windows.map((window) => ({
  value: window.id,
  label: window.label,
}));

const ALL: Record<FeatureSource, boolean> = { scan: true, simulator: true, journal: true };
const MARKET_ONLY: Record<FeatureSource, boolean> = { scan: true, simulator: true, journal: false };

type Optional = 'options' | 'optionSource' | 'unit' | 'range' | 'step' | 'operators' | 'statements';
type Spec = Omit<FeatureDefinition, Optional> & Partial<Pick<FeatureDefinition, Optional>>;

function define(spec: Spec): FeatureDefinition {
  const operators =
    spec.operators ??
    (spec.valueType === 'boolean' ? BOOLEAN_OPERATORS : spec.valueType === 'number' ? NUMBER_OPERATORS : SET_OPERATORS);
  return {
    options: null,
    optionSource: null,
    unit: null,
    range: null,
    step: null,
    statements: null,
    ...spec,
    operators,
  };
}

const DEFINITIONS: FeatureDefinition[] = [
  // ---- Context
  define({
    key: 'trade.direction',
    group: 'context',
    label: 'Direction',
    noun: 'the trade’s direction',
    description: 'Long or short: for a playbook that trades one side only.',
    valueType: 'enum',
    options: [
      { value: 'long', label: 'Long' },
      { value: 'short', label: 'Short' },
    ],
    sources: ALL,
  }),
  define({
    key: 'htf.bias',
    group: 'context',
    label: 'Daily bias',
    noun: 'the daily bias',
    description:
      'Read from the completed daily closes before the entry, as the A+ rubric reads it: bullish or bearish when they moved far enough in daily ATR, else neutral.',
    valueType: 'enum',
    options: options(['bullish', 'bearish', 'neutral'] as const, BIAS_LABELS),
    sources: ALL,
  }),
  define({
    key: 'htf.withBias',
    group: 'context',
    label: 'With the daily bias',
    noun: 'the trade being with the daily bias',
    description: 'The trade’s direction agrees with the daily bias (a neutral bias does not).',
    valueType: 'boolean',
    sources: ALL,
    statements: { yes: 'Trades with the daily bias', no: 'Trades against the daily bias, or without one' },
  }),
  define({
    key: 'condition.labels',
    group: 'context',
    label: 'Market conditions',
    noun: 'the market conditions',
    description: 'The conditions the market trades in: trending, compression, news-driven and the rest.',
    valueType: 'enum-list',
    options: options(MARKET_CONDITIONS, CONDITION_LABELS),
    sources: ALL,
  }),
  define({
    key: 'draw.real',
    group: 'context',
    label: 'Aims at a real draw',
    noun: 'aiming at a real draw',
    description:
      'The liquidity the trade aims at is external, a session or prior-day extreme, carries session or higher-timeframe weight, or rests at a level touched twice or more (the rubric’s draw factor).',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'Aims at a real draw', no: 'Aims at minor liquidity' },
  }),

  // ---- Time
  define({
    key: 'time.weekday',
    group: 'time',
    label: 'Weekday',
    noun: 'the weekday',
    description: 'The New York weekday of the entry.',
    valueType: 'enum',
    options: options(WEEKDAYS, WEEKDAY_NAMES),
    sources: ALL,
  }),
  define({
    key: 'entry.windows',
    group: 'time',
    label: 'Entry window',
    noun: 'the entry’s time windows',
    description:
      'The New York session windows the entry falls in (windows overlap: 10:15 is in the London close and the AM silver bullet).',
    valueType: 'enum-list',
    options: WINDOW_OPTIONS,
    sources: ALL,
  }),
  define({
    key: 'take.windows',
    group: 'time',
    label: 'Take window',
    noun: 'the take’s time windows',
    description: 'The New York session windows the liquidity was taken in, at the take’s extreme.',
    valueType: 'enum-list',
    options: WINDOW_OPTIONS,
    sources: MARKET_ONLY,
  }),
  define({
    key: 'news.minutesAway',
    group: 'time',
    label: 'Minutes from news',
    noun: 'the minutes to the nearest high-impact release',
    description:
      'Minutes between the entry and the nearest high-impact release, before or after it; a market without one reads 1440 (a day).',
    valueType: 'number',
    unit: 'min',
    range: [0, 1440],
    step: 5,
    sources: MARKET_ONLY,
  }),

  // ---- Liquidity
  define({
    key: 'take.class',
    group: 'liquidity',
    label: 'Take classification',
    noun: 'the take’s classification',
    description: 'How the liquidity was taken: a sweep, a grab, a reclaim, a breakout, or a hybrid of them.',
    valueType: 'enum',
    options: options(LIQUIDITY_CLASSES, CLASS_LABELS),
    sources: ALL,
  }),
  define({
    key: 'take.tier',
    group: 'liquidity',
    label: 'Pool tier',
    noun: 'the tier of the pool taken',
    description: 'Whether the pool taken was internal or external liquidity.',
    valueType: 'enum',
    options: options(LIQUIDITY_TIERS, LIQUIDITY_TIER_LABELS),
    sources: MARKET_ONLY,
  }),
  define({
    key: 'take.poolType',
    group: 'liquidity',
    label: 'Pool type',
    noun: 'the pool taken',
    description: 'The kind of pool taken: a prior-day high, equal lows, the Asian session low and the rest.',
    valueType: 'enum',
    options: options(LIQUIDITY_POOL_TYPES, POOL_TYPE_LABELS),
    sources: MARKET_ONLY,
  }),
  define({
    key: 'take.stopSide',
    group: 'liquidity',
    label: 'Taken on the stop side',
    noun: 'the liquidity taken lying on the stop side',
    description: 'The pool taken lies on the trade’s stop side: sell-side liquidity for a long, buy-side for a short.',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: {
      yes: 'Takes liquidity on the stop side (sell-side for a long)',
      no: 'Takes liquidity on the target side',
    },
  }),
  define({
    key: 'take.meaningful',
    group: 'liquidity',
    label: 'Meaningful liquidity',
    noun: 'the liquidity taken being meaningful',
    description:
      'The pool taken is external, comes from a higher timeframe, scores well or carries session weight, or is the IDM run into a point of interest (the rubric’s liquidity factor).',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'Takes meaningful liquidity', no: 'Takes minor liquidity' },
  }),
  define({
    key: 'take.score',
    group: 'liquidity',
    label: 'Liquidity score',
    noun: 'the liquidity score of the pool taken',
    description: 'The estimated resting liquidity of the pool taken, 0–100 (an estimate: no order book is read).',
    valueType: 'number',
    unit: '/100',
    range: [0, 100],
    step: 5,
    sources: MARKET_ONLY,
  }),
  define({
    key: 'take.inducementCleared',
    group: 'liquidity',
    label: 'Inducement cleared',
    noun: 'the inducement being cleared first',
    description:
      'The take ran the IDM, or other pools on the same side were taken in the day before it (the rubric’s inducement factor).',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'Clears the inducement first', no: 'Leaves the inducement untouched' },
  }),
  define({
    key: 'take.minutesAgo',
    group: 'liquidity',
    label: 'Minutes since the take',
    noun: 'the minutes since the take',
    description: 'Minutes from the take’s extreme to the entry.',
    valueType: 'number',
    unit: 'min',
    range: [0, 1440],
    step: 5,
    sources: MARKET_ONLY,
  }),
  define({
    key: 'take.extremeHeld',
    group: 'liquidity',
    label: 'Take’s extreme held',
    noun: 'the take’s extreme holding until the entry',
    description: 'Price did not trade beyond the take’s extreme between the take and the entry.',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: {
      yes: 'The take’s extreme holds until the entry',
      no: 'Price trades beyond the take’s extreme before the entry',
    },
  }),

  // ---- Structure
  define({
    key: 'shift.confirmed',
    group: 'structure',
    label: 'Shift confirmed',
    noun: 'a confirmed shift',
    description:
      'After the take and before the entry, a structure break with displacement in the trade’s direction, or strong displacement alone (the rubric’s shift factor).',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'A shift confirms the turn', no: 'No shift confirms the turn' },
  }),
  define({
    key: 'shift.structureBreak',
    group: 'structure',
    label: 'Structure break',
    noun: 'the structure break after the take',
    description:
      'The kind of break with displacement after the take: a market structure shift, a change of character or a break of structure.',
    valueType: 'enum',
    options: options(STRUCTURE_BREAK_KINDS, BREAK_KIND_LABELS),
    sources: MARKET_ONLY,
  }),
  define({
    key: 'shift.bodyAtr',
    group: 'structure',
    label: 'Displacement strength',
    noun: 'the displacement after the take',
    description: 'The strongest displacement in the trade’s direction after the take, in ATR of candle bodies.',
    valueType: 'number',
    unit: 'ATR',
    range: [0, 10],
    step: 0.1,
    sources: MARKET_ONLY,
  }),
  define({
    key: 'smt.divergence',
    group: 'structure',
    label: 'SMT divergence',
    noun: 'an SMT divergence',
    description: 'A correlated market refused to make the same extreme as the take.',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'SMT divergence confirms the take', no: 'No SMT divergence' },
  }),
  define({
    key: 'entry.afterConfirmation',
    group: 'structure',
    label: 'Entry after confirmation',
    noun: 'the entry waiting for the shift',
    description: 'The entry came after the shift that confirms the setup, not before it.',
    valueType: 'boolean',
    sources: ALL,
    statements: { yes: 'Enters after the confirmation', no: 'Enters before the confirmation' },
  }),

  // ---- Entry
  define({
    key: 'entry.retracement',
    group: 'entry',
    label: 'Retracement',
    noun: 'the entry’s retracement into the leg',
    description:
      'How far back into the leg from the take’s extreme to the shift’s the entry sits, in percent: 50 is the equilibrium.',
    valueType: 'number',
    unit: '%',
    range: [0, 100],
    step: 1,
    sources: MARKET_ONLY,
  }),
  define({
    key: 'entry.inDiscount',
    group: 'entry',
    label: 'In discount (premium for shorts)',
    noun: 'the entry being in discount (premium for a short)',
    description: 'The entry is at least halfway back into the leg: discount for a long, premium for a short.',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'Enters in discount (premium for shorts)', no: 'Enters in premium (discount for shorts)' },
  }),
  define({
    key: 'entry.inOte',
    group: 'entry',
    label: 'In the OTE band',
    noun: 'the entry being in the OTE band',
    description: 'The entry’s retracement falls in the optimal trade entry band (62–79% of the leg).',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'Enters in the OTE band', no: 'Enters outside the OTE band' },
  }),
  define({
    key: 'entry.pdArrays',
    group: 'entry',
    label: 'PD arrays at the entry',
    noun: 'the PD arrays at the entry',
    description: 'The arrays in the trade’s direction that hold the entry price, formed before the entry.',
    valueType: 'enum-list',
    options: options(PD_ARRAY_TYPES, PD_ARRAY_LABELS),
    sources: ALL,
  }),
  define({
    key: 'entry.confluence',
    group: 'entry',
    label: 'Two reasons at the entry',
    noun: 'a second reason at the entry',
    description:
      'The entry zone overlaps another array, sits inside a higher-timeframe array or the OTE band, or the take tapped a point of interest (the rubric’s confluence factor).',
    valueType: 'boolean',
    sources: MARKET_ONLY,
    statements: { yes: 'Has a second reason at the entry', no: 'Has a single reason at the entry' },
  }),

  // ---- Risk
  define({
    key: 'risk.plannedR',
    group: 'risk',
    label: 'Planned reward',
    noun: 'the planned reward',
    description: 'The final target’s distance from the entry in R (the stop’s distance is 1 R).',
    valueType: 'number',
    unit: 'R',
    range: [0, 20],
    step: 0.5,
    sources: ALL,
  }),
  define({
    key: 'risk.stopBeyondSweep',
    group: 'risk',
    label: 'Stop beyond the sweep',
    noun: 'the stop sitting beyond the take’s extreme',
    description: 'The stop sits beyond the extreme the take printed, where the setup is proved wrong.',
    valueType: 'boolean',
    sources: ALL,
    statements: { yes: 'The stop sits beyond the take’s extreme', no: 'The stop sits inside the take’s extreme' },
  }),
  define({
    key: 'risk.percent',
    group: 'risk',
    label: 'Risk per trade',
    noun: 'the risk per trade',
    description: 'The trade’s risk as a share of the account balance.',
    valueType: 'number',
    unit: '%',
    range: [0, 10],
    step: 0.25,
    sources: ALL,
  }),
  define({
    key: 'account.tradesToday',
    group: 'risk',
    label: 'Trades already taken today',
    noun: 'the trades already taken today',
    description: 'Trades opened earlier in the same trading day (a scan plays each market on its own, so none).',
    valueType: 'number',
    unit: 'trades',
    range: [0, 20],
    step: 1,
    sources: { scan: true, simulator: true, journal: false },
  }),

  // ---- Setup
  define({
    key: 'setup.concepts',
    group: 'setup',
    label: 'Library setup',
    noun: 'the library setup',
    description: 'The library’s setups the trade is an example of (a generated market’s own concept).',
    valueType: 'enum-list',
    optionSource: 'concepts',
    sources: ALL,
  }),
];

export const FEATURES: ReadonlyMap<FeatureKey, FeatureDefinition> = new Map(
  DEFINITIONS.map((definition) => [definition.key, definition] as const),
);

/** Features no longer in the registry. A rule still using one is an error until it is replaced. */
export const RETIRED_FEATURES: readonly RetiredFeature[] = [];

export function featureDefinition(key: string): FeatureDefinition | undefined {
  return FEATURES.get(key as FeatureKey);
}

/** The registry in picker order: by group, then as listed. */
export function featuresByGroup(): { group: FeatureGroup; label: string; features: FeatureDefinition[] }[] {
  const groups = new Map<FeatureGroup, FeatureDefinition[]>();
  for (const definition of DEFINITIONS)
    groups.set(definition.group, [...(groups.get(definition.group) ?? []), definition]);
  return [...groups].map(([group, features]) => ({ group, label: FEATURE_GROUP_LABELS[group], features }));
}

/** The label of one of a feature's values ("London open killzone"); concepts are named by the caller. */
export function optionLabel(definition: FeatureDefinition, value: string, conceptTitle?: (id: string) => string) {
  if (definition.optionSource === 'concepts') return conceptTitle?.(value) ?? value;
  return definition.options?.find((option) => option.value === value)?.label ?? value;
}

/** Sensible starting values when a condition on a feature is added (the builder's default row). */
const DEFAULT_NUMBERS: Partial<Record<FeatureKey, { operator: FeatureOperator; value: number }>> = {
  'news.minutesAway': { operator: 'gte', value: 15 },
  'take.score': { operator: 'gte', value: 50 },
  'take.minutesAgo': { operator: 'lte', value: 120 },
  'shift.bodyAtr': { operator: 'gte', value: 2 },
  'entry.retracement': { operator: 'gte', value: 50 },
  'risk.plannedR': { operator: 'gte', value: 2 },
  'risk.percent': { operator: 'lte', value: 1 },
  'account.tradesToday': { operator: 'lt', value: 2 },
};

/** A new condition on a feature: yes for a yes-or-no feature, its first value, or a sensible bound. */
export function defaultCondition(key: FeatureKey, firstConcept?: string): FeatureCondition {
  const definition = FEATURES.get(key)!;
  switch (definition.valueType) {
    case 'boolean':
      return { feature: key, operator: 'is', value: true };
    case 'number': {
      const preset = DEFAULT_NUMBERS[key] ?? { operator: 'gte' as const, value: definition.range?.[0] ?? 0 };
      return { feature: key, operator: preset.operator, value: preset.value };
    }
    default: {
      const first = definition.optionSource === 'concepts' ? firstConcept : definition.options?.[0]?.value;
      return { feature: key, operator: 'in', value: first ? [first] : [] };
    }
  }
}

/** The value a condition keeps when its operator changes (a range for `between`, a number for the others). */
export function valueForOperator(condition: FeatureCondition, operator: FeatureOperator): FeatureCondition['value'] {
  const { value } = condition;
  if (operator === 'between') {
    if (Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number')) return value;
    const number = typeof value === 'number' ? value : 0;
    return [number, number];
  }
  if (operator === 'is') return typeof value === 'boolean' ? value : true;
  if (operator === 'in' || operator === 'not-in')
    return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
  if (typeof value === 'number') return value;
  return Array.isArray(value) && typeof value[0] === 'number' ? value[0] : 0;
}
