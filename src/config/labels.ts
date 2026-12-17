/**
 * Display labels for the specification's vocabularies. Ids stay stable in data and URLs;
 * only these strings are shown.
 */

import {
  COMPARISON_PAIRS,
  TIMEFRAMES,
  type ComparisonDimension,
  type ComparisonPairId,
  type ConceptFamily,
  type LibraryId,
  type DomainId,
  type ExampleArchetype,
  type InstitutionalIntent,
  type MtfRelationshipType,
  type ReliabilityTier,
  type TimeframeId,
} from '@/engines/core';
import type { ExitReason } from '@/engines/execution/types';
import type { TradeKind } from '@/engines/statistics/types';
import type { MtfRole, TrackLevel } from '@/engines/content';
import type { ExperienceLevel, ThemePreference } from '@/db/records';
import { CLASS_LABELS } from '@/engines/core/labels';
import type { ConceptTab } from './routes';

export { BIAS_LABELS, CLASS_LABELS, CONDITION_LABELS, PD_ARRAY_LABELS } from '@/engines/core/labels';

export const ARCHETYPE_LABELS: Record<ExampleArchetype, string> = {
  clean: 'Clean',
  complex: 'Complex',
  messy: 'Messy',
  failed: 'Failed',
  trap: 'Trap',
  advanced: 'Advanced',
  'multi-timeframe': 'Multi-timeframe',
  'multi-liquidity': 'Multi-liquidity',
  'multi-inducement': 'Multi-inducement',
};

export const FAMILY_LABELS: Record<ConceptFamily, string> = {
  'engineered-liquidity': 'Engineered liquidity',
  'creation-model': 'Liquidity creation model',
  'manipulation-model': 'Manipulation model',
  'advanced-liquidity': 'Advanced liquidity',
  structure: 'Market structure',
  candle: 'Candle behavior',
  'pd-array': 'Price delivery array',
  pattern: 'Price pattern',
  'structural-inducement': 'Structural inducement',
  'pool-inducement': 'Pool inducement',
  'poi-inducement': 'POI inducement',
  'trap-inducement': 'Trader trap',
  'ict-model': 'Core ICT model',
  'array-entry': 'PD array entry',
  'session-model': 'Session model',
  'reversal-model': 'Reversal and continuation model',
  'htf-reversal': 'HTF reversal',
  'trend-continuation': 'Trend continuation',
  'killzone-model': 'Killzone model',
  'confluence-stack': 'Confluence stack',
  'time-session': 'Time and sessions',
  smt: 'SMT and correlation',
  'delivery-model': 'Delivery model',
  execution: 'Execution',
  risk: 'Risk',
  mtf: 'Multi-timeframe',
};

/** Section headings for a library's groups (plural). */
export const FAMILY_GROUP_LABELS: Record<ConceptFamily, string> = {
  'engineered-liquidity': 'Engineered liquidity',
  'creation-model': 'Liquidity creation models',
  'manipulation-model': 'Institutional manipulation models',
  'advanced-liquidity': 'Advanced liquidity concepts',
  structure: 'Market structure',
  candle: 'Candle behavior',
  'pd-array': 'Price delivery arrays',
  pattern: 'Price patterns',
  'structural-inducement': 'Structural inducement',
  'pool-inducement': 'Liquidity pools as inducement',
  'poi-inducement': 'Points of interest and decoys',
  'trap-inducement': 'Trader traps',
  'ict-model': 'Core ICT models',
  'array-entry': 'PD array entries',
  'session-model': 'Time and session models',
  'reversal-model': 'Reversal and continuation models',
  'htf-reversal': 'Higher-timeframe reversals',
  'trend-continuation': 'Trend continuations',
  'killzone-model': 'Killzone and time models',
  'confluence-stack': 'Confluence stacks',
  'time-session': 'Sessions and time',
  smt: 'SMT and correlated markets',
  'delivery-model': 'Delivery models',
  execution: 'Execution',
  risk: 'Risk',
  mtf: 'Multi-timeframe liquidity',
};

export const LIBRARY_LABELS: Record<LibraryId, string> = {
  liquidity: 'Liquidity library',
  'price-action': 'Price action library',
  inducement: 'Inducement library',
  sessions: 'Sessions, SMT and timeframes',
  'entry-models': 'Entry models',
  'a-plus-models': 'A+ trade models',
};

export const DOMAIN_LABELS: Record<DomainId, string> = {
  'ict-concepts': 'ICT concepts',
  'smart-money-concepts': 'Smart Money Concepts',
  'market-structure': 'Market structure',
  'liquidity-engineering': 'Liquidity engineering',
  'engineered-liquidity': 'Engineered liquidity',
  'institutional-order-flow': 'Institutional order flow',
  'trade-execution': 'Trade execution',
  'session-behavior': 'Session behavior',
  'market-manipulation': 'Market manipulation',
  'risk-management': 'Risk management',
  'pattern-recognition': 'Pattern recognition',
  'multi-timeframe-analysis': 'Multi-timeframe analysis',
  'institutional-delivery-models': 'Institutional delivery models',
};

export const TRACK_LEVEL_LABELS: Record<TrackLevel, string> = {
  foundation: 'Foundation',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  professional: 'Professional',
};

export const CONCEPT_TAB_LABELS: Record<ConceptTab, string> = {
  mechanics: 'Mechanics',
  classification: 'Classification',
  conditions: 'Conditions',
  examples: 'Examples',
  mtf: 'Multi-timeframe',
  compare: 'Compare',
  practice: 'Practice',
};

export const EXPERIENCE_LEVEL_LABELS: Record<ExperienceLevel, string> = {
  new: 'New to trading',
  developing: 'Developing',
  experienced: 'Experienced',
  professional: 'Professional',
};

export const THEME_LABELS: Record<ThemePreference, string> = {
  dark: 'Dark',
  light: 'Light',
  system: 'System',
};

export function timeframeLabel(id: TimeframeId): string {
  return TIMEFRAMES[id].label;
}

/** "sweep-vs-grab" → "Sweep vs Grab". */
export function comparisonPairLabel(id: ComparisonPairId): string {
  const pair = COMPARISON_PAIRS.find((candidate) => candidate.id === id);
  if (!pair) return id;
  return `${CLASS_LABELS[pair.a]} vs ${CLASS_LABELS[pair.b]}`;
}

export const INTENT_LABELS: Record<InstitutionalIntent, string> = {
  accumulate: 'Accumulate',
  distribute: 'Distribute',
  induce: 'Induce',
  rebalance: 'Rebalance',
  expand: 'Expand',
  defend: 'Defend',
  transfer: 'Transfer',
};

/** One line on what each intent means, shown next to the label. */
export const INTENT_DESCRIPTIONS: Record<InstitutionalIntent, string> = {
  accumulate: 'Build long exposure by buying from sell-side liquidity.',
  distribute: 'Unload or build short exposure by selling into buy-side liquidity.',
  induce: 'Draw other traders into positions whose stops become fuel.',
  rebalance: 'Return to inefficient price to fill the side that was skipped.',
  expand: 'Move price to new levels toward the next pool.',
  defend: 'Protect a level or position by absorbing the test of it.',
  transfer: 'Move risk to the traders who were stopped out or trapped.',
};

export const TIER_LABELS: Record<ReliabilityTier, string> = { low: 'Low', moderate: 'Moderate', high: 'High' };

export const MTF_ROLE_LABELS: Record<MtfRole, string> = {
  context: 'Context',
  setup: 'Setup',
  trigger: 'Trigger',
  execution: 'Execution',
  'not-applicable': 'Not used',
};

export const MTF_RELATIONSHIP_LABELS: Record<MtfRelationshipType, string> = {
  nesting: 'Nesting',
  alignment: 'Alignment',
  stacking: 'Stacking',
  chaining: 'Chaining',
  conflict: 'Conflict',
  confluence: 'Confluence',
};

export const COMPARISON_DIMENSION_LABELS: Record<ComparisonDimension, string> = {
  'smart-money-objective': 'Smart money objective',
  'candle-behavior': 'Candle behavior',
  'structure-behavior': 'Structure behavior',
  'liquidity-objective': 'Liquidity objective',
  confirmation: 'Confirmation',
  invalidation: 'Invalidation',
  entry: 'Entry',
  'stop-placement': 'Stop placement',
  'target-logic': 'Target logic',
  'failure-conditions': 'Failure conditions',
};

export const EXIT_REASON_LABELS: Record<ExitReason, string> = {
  'stop-loss': 'Stop loss',
  'take-profit': 'Take profit',
  manual: 'Closed by hand',
  'time-stop': 'Time stop',
  'break-even': 'Break-even',
  'trailing-stop': 'Trailing stop',
  'rule-breach': 'Rule breach',
  'session-end': 'Session end',
};

export const TRADE_KIND_LABELS: Record<TradeKind, string> = {
  live: 'Live',
  sim: 'Simulated',
  backtest: 'Backtest',
  idea: 'Idea',
};
