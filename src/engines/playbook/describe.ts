/**
 * Playbook rules in plain sentences: for the builder's preview, the generated checklist, the playbook page, the print
 * view and the reasons a setup was turned away. One wording everywhere, so a checklist item reads like its rule.
 */

import type { OrderType } from '../execution/types';
import { featureDefinition, LIST_OPERATOR_LABELS, OPERATOR_LABELS, optionLabel } from './registry';
import type {
  EntryModel,
  EvaluatedSection,
  FeatureCondition,
  FeatureDefinition,
  ManagementRule,
  PlaybookDefinition,
  PlaybookRule,
  StopAnchor,
  StopRule,
  TargetKind,
  TargetRule,
} from './types';

/** Names a concept id ("silver-bullet" → "Silver Bullet"); the registry cannot know the library's titles. */
export type ConceptTitle = (id: string) => string;

export const ENTRY_MODEL_LABELS: Record<EntryModel, string> = {
  'fvg-consequent-encroachment': 'Fair value gap, at its consequent encroachment (50%)',
  'fvg-edge': 'Fair value gap, at its near edge',
  'order-block-mean-threshold': 'Order block, at its mean threshold (50%)',
  'breaker-retest': 'Breaker, on the retest of its near edge',
  ote: 'Optimal trade entry, 70.5% back into the leg',
  'market-on-confirmation': 'At market, on the close that confirms the shift',
  'limit-at-level': 'The setup’s own entry level',
};

export const ORDER_TYPE_WORDS: Record<OrderType, string> = {
  market: 'a market order',
  limit: 'a limit order',
  stop: 'a stop order',
  'stop-limit': 'a stop-limit order',
};

export const STOP_ANCHOR_LABELS: Record<StopAnchor, string> = {
  'sweep-extreme': 'Beyond the take’s extreme',
  'structure-invalidation': 'Beyond the low (high for a short) that would undo the new structure',
  'pd-array-edge': 'Beyond the entry array’s far edge',
  'fixed-atr': 'A fixed distance in ATR from the entry',
};

export const TARGET_KIND_LABELS: Record<TargetKind, string> = {
  'internal-to-external': 'Internal liquidity on the way to the external draw',
  'opposing-pool': 'The opposing pool the setup is drawn to',
  'fixed-r': 'A fixed reward in R',
  'session-extreme': 'The trading day’s extreme so far',
};

export const RULE_SECTION_LABELS: Record<EvaluatedSection, string> = {
  context: 'Context',
  time: 'Time',
  liquidity: 'Liquidity',
  trigger: 'Trigger',
  entry: 'Entry',
  risk: 'Risk',
  invalidation: 'Invalidation',
};

/** "2", "1.5", "0.25": numbers without trailing zeros. */
export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export function formatWithUnit(value: number, unit: string | null): string {
  const number = formatNumber(value);
  if (!unit) return number;
  if (unit === '%' || unit === '/100') return `${number}${unit}`;
  return `${number} ${unit}`;
}

/** "A", "A or B", "A, B or C" (`and` for the last joiner when asked). */
export function joinWords(items: readonly string[], last: 'or' | 'and' = 'or'): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

const sentenceCase = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);
/** Words that keep their capital inside a sentence: proper nouns of the sessions and days. */
const PROPER = new Set([
  'Asia',
  'Asian',
  'London',
  'New',
  'NY',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]);

/**
 * A sentence's first letter in lower case, to continue another sentence; acronyms ("SMT", "OTE", "PD array") and
 * proper nouns ("London", "New York") keep theirs.
 */
export function lowerFirst(text: string): string {
  if (!text) return text;
  const word = text.split(/[\s,:;]/, 1)[0]!;
  if (PROPER.has(word) || /[A-Z]/.test(word.slice(1))) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function valueWords(definition: FeatureDefinition, values: readonly string[], conceptTitle?: ConceptTitle): string[] {
  return values.map((value) => {
    const label = optionLabel(definition, value, conceptTitle);
    // Proper names (sessions, concepts) keep their capitals; ordinary values read in lower case inside a sentence.
    return definition.key.endsWith('windows') ||
      definition.optionSource === 'concepts' ||
      definition.key === 'time.weekday'
      ? label
      : lowerFirst(label);
  });
}

/** One condition as a sentence: "Daily bias is bullish or bearish", "Planned reward is at least 2 R". */
export function describeCondition(condition: FeatureCondition, conceptTitle?: ConceptTitle): string {
  const definition = featureDefinition(condition.feature);
  if (!definition) return `Unknown feature “${condition.feature}”`;
  const { operator, value } = condition;
  if (operator === 'is' && typeof value === 'boolean') {
    if (definition.statements) return value ? definition.statements.yes : definition.statements.no;
    return `${definition.label}: ${value ? 'yes' : 'no'}`;
  }
  if ((operator === 'in' || operator === 'not-in') && Array.isArray(value)) {
    const words = valueWords(definition, value as string[], conceptTitle);
    if (words.length === 0) return `${definition.label}: nothing chosen`;
    switch (definition.key) {
      case 'entry.windows':
        return operator === 'in'
          ? `Enters in the ${joinWords(words)}`
          : `Does not enter in the ${joinWords(words, 'and')}`;
      case 'take.windows':
        return operator === 'in'
          ? `Takes the liquidity in the ${joinWords(words)}`
          : `Does not take the liquidity in the ${joinWords(words, 'and')}`;
      case 'time.weekday':
        return operator === 'in' ? `Trades on ${joinWords(words)}` : `Does not trade on ${joinWords(words, 'and')}`;
      case 'trade.direction':
        return operator === 'in' ? `Trades ${joinWords(words)} only` : `Does not trade ${joinWords(words, 'and')}`;
      case 'take.class':
        return operator === 'in' ? `The take is a ${joinWords(words)}` : `The take is not a ${joinWords(words)}`;
      case 'take.tier':
        return operator === 'in'
          ? `Takes ${joinWords(words)} liquidity`
          : `Does not take ${joinWords(words)} liquidity`;
      case 'take.poolType':
        return operator === 'in' ? `Takes the ${joinWords(words)}` : `Does not take the ${joinWords(words)}`;
      case 'shift.structureBreak':
        return operator === 'in' ? `The shift is a ${joinWords(words)}` : `The shift is not a ${joinWords(words)}`;
      case 'entry.pdArrays':
        return operator === 'in' ? `Enters in a ${joinWords(words)}` : `Does not enter in a ${joinWords(words)}`;
      default:
        break;
    }
    if (definition.valueType === 'enum-list') {
      const verb = LIST_OPERATOR_LABELS[operator] ?? OPERATOR_LABELS[operator];
      return `${definition.label} ${verb} ${joinWords(words, operator === 'in' ? 'or' : 'and')}`;
    }
    if (operator === 'in') return `${definition.label} is ${joinWords(words)}`;
    return words.length === 1
      ? `${definition.label} is not ${words[0]}`
      : `${definition.label} is none of ${joinWords(words, 'and')}`;
  }
  if (operator === 'between' && Array.isArray(value) && value.length === 2) {
    const [low, high] = value as [number, number];
    return `${definition.label} is between ${formatWithUnit(low, definition.unit)} and ${formatWithUnit(high, definition.unit)}`;
  }
  if (typeof value === 'number') {
    const amount = formatWithUnit(value, definition.unit);
    const atLeast = operator === 'gte' || operator === 'gt';
    switch (definition.key) {
      case 'news.minutesAway':
        return atLeast
          ? `No high-impact release within ${amount} of the entry`
          : `A high-impact release within ${amount} of the entry`;
      case 'take.minutesAgo':
        return atLeast ? `Enters at least ${amount} after the take` : `Enters within ${amount} of the take`;
      case 'risk.plannedR':
        return `The plan pays ${OPERATOR_LABELS[operator].replace(/^is /, '')} ${amount}`;
      case 'account.tradesToday':
        if (operator === 'lt') return `Fewer than ${amount} already taken today`;
        break;
      default:
        break;
    }
    return `${definition.label} ${OPERATOR_LABELS[operator]} ${amount}`;
  }
  return `${definition.label} ${OPERATOR_LABELS[operator]} ${String(value)}`;
}

const OPPOSITE: Partial<Record<FeatureCondition['operator'], FeatureCondition['operator']>> = {
  in: 'not-in',
  'not-in': 'in',
  gt: 'lte',
  lte: 'gt',
  gte: 'lt',
  lt: 'gte',
};

/** A condition that must not hold, said the other way round: the opposite statement, set or bound. */
export function describeNegated(condition: FeatureCondition, conceptTitle?: ConceptTitle): string {
  const definition = featureDefinition(condition.feature);
  if (definition?.statements && condition.operator === 'is' && typeof condition.value === 'boolean')
    return condition.value ? definition.statements.no : definition.statements.yes;
  const opposite = OPPOSITE[condition.operator];
  if (opposite) return describeCondition({ ...condition, operator: opposite }, conceptTitle);
  return `Not: ${lowerFirst(describeCondition(condition, conceptTitle))}`;
}

/** A rule tree in one line: groups in brackets with "any of" or "all of". */
export function describeRule(tree: PlaybookRule, conceptTitle?: ConceptTitle): string {
  if (tree.op === 'leaf') return describeCondition(tree.leaf, conceptTitle);
  if (tree.op === 'not')
    return tree.child.op === 'leaf'
      ? describeNegated(tree.child.leaf, conceptTitle)
      : `Not: ${lowerFirst(describeRule(tree.child, conceptTitle))}`;
  const parts = tree.children.map((child) => {
    const text = describeRule(child, conceptTitle);
    return child.op === 'all' || child.op === 'any' ? `(${lowerFirst(text)})` : lowerFirst(text);
  });
  if (parts.length === 0) return 'No conditions';
  if (parts.length === 1) return sentenceCase(parts[0]!);
  return `${tree.op === 'all' ? 'All of' : 'Any of'}: ${parts.join('; ')}`;
}

/** A rule tree as an outline: one line per child of the root (the generated checklist's items). */
export function describeRuleLines(tree: PlaybookRule, conceptTitle?: ConceptTitle): { path: string; text: string }[] {
  if (tree.op === 'leaf' || tree.op === 'not') return [{ path: '', text: describeRule(tree, conceptTitle) }];
  if (tree.op === 'any' && tree.children.length > 1) return [{ path: '', text: describeRule(tree, conceptTitle) }];
  return tree.children.map((child, index) => ({
    path: String(index),
    text: sentenceCase(describeRule(child, conceptTitle)),
  }));
}

export function describeStop(stop: StopRule | null): string {
  if (!stop) return 'No stop rule';
  if (stop.anchor === 'fixed-atr') return `Stop ${formatWithUnit(stop.bufferAtr ?? 0, 'ATR')} from the entry`;
  const buffer =
    stop.bufferTicks && stop.bufferTicks > 0
      ? `, plus ${formatNumber(stop.bufferTicks)} ${stop.bufferTicks === 1 ? 'tick' : 'ticks'}`
      : stop.bufferAtr && stop.bufferAtr > 0
        ? `, plus ${formatWithUnit(stop.bufferAtr, 'ATR')}`
        : '';
  const anchor: Record<Exclude<StopAnchor, 'fixed-atr'>, string> = {
    'sweep-extreme': 'Stop beyond the take’s extreme',
    'structure-invalidation': 'Stop beyond the low (high for a short) that would undo the new structure',
    'pd-array-edge': 'Stop beyond the entry array’s far edge',
  };
  return `${anchor[stop.anchor]}${buffer}`;
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export function describeTarget(target: TargetRule, index: number, count: number): string {
  const share = index === count - 1 ? (count > 1 ? 'the rest' : 'all of it') : percent(target.fraction);
  const where = target.kind === 'fixed-r' ? `${formatNumber(target.r)} R` : lowerFirst(TARGET_KIND_LABELS[target.kind]);
  return `Target ${index + 1}: ${where} (${share})`;
}

/** Every target in one line: "Target: the opposing pool…", "Targets: 2 R (50%), then the opposing pool… (the rest)". */
export function describeTargets(targets: readonly TargetRule[]): string {
  const where = (target: TargetRule) =>
    target.kind === 'fixed-r' ? `${formatNumber(target.r)} R` : lowerFirst(TARGET_KIND_LABELS[target.kind]);
  if (targets.length === 0) return 'No target';
  if (targets.length === 1) return `Target: ${where(targets[0]!)}`;
  return `Targets: ${targets
    .map(
      (target, index) => `${where(target)} (${index === targets.length - 1 ? 'the rest' : percent(target.fraction)})`,
    )
    .join(', then ')}`;
}

export function describeManagement(rule: ManagementRule): string {
  switch (rule.kind) {
    case 'break-even':
      return `Stop to break-even at ${formatNumber(rule.atR)} R`;
    case 'partial':
      return `Take ${percent(rule.fraction)} off at ${formatNumber(rule.atR)} R`;
    case 'trail':
      return rule.method === 'atr'
        ? `Trail the stop ${formatWithUnit(rule.atrMultiple ?? 1, 'ATR')} behind price`
        : 'Trail the stop behind each new swing';
    case 'time-stop':
      return `Close after ${rule.bars} ${rule.timeframe} ${rule.bars === 1 ? 'bar' : 'bars'} if neither stop nor target is hit`;
  }
}

export function describeEntry(definition: PlaybookDefinition): string {
  return `${ENTRY_MODEL_LABELS[definition.entry.model]}, with ${ORDER_TYPE_WORDS[definition.entry.orderType]}`;
}

/** The risk settings as sentences. */
export function describeRisk(definition: PlaybookDefinition): string[] {
  const { risk } = definition;
  const lines = [describeStop(risk.stop), `Risk ${formatNumber(risk.riskPercent)}% of the account a trade`];
  if (risk.minPlannedR !== null) lines.push(`Only when the plan pays at least ${formatNumber(risk.minPlannedR)} R`);
  if (risk.maxTradesPerSession !== null)
    lines.push(
      `At most ${risk.maxTradesPerSession} ${risk.maxTradesPerSession === 1 ? 'trade' : 'trades'} a trading day`,
    );
  return lines;
}
