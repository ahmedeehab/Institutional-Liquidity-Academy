/**
 * Static checks run on every edit (Blueprint §18.3): rules that can never be true together, windows and values that
 * can never be met, a missing stop or invalidation, targets that cannot reach the minimum reward, features that left
 * the registry, and settings that undo each other. Errors keep a version from being saved; warnings do not.
 */

import { describeCondition, formatNumber, RULE_SECTION_LABELS } from './describe';
import { sectionRule } from './evaluate';
import { featureDefinition, RETIRED_FEATURES } from './registry';
import { isEmptyRule, leavesOf } from './tree';
import {
  REQUIRED_SECTIONS,
  RULE_SECTIONS,
  type FeatureCondition,
  type FeatureDefinition,
  type PlaybookDefinition,
  type PlaybookRule,
  type RuleSection,
  type ValidationIssue,
} from './types';

/** Risk a trade above this share of the account draws a warning; above the cap, an error. */
export const HIGH_RISK_PERCENT = 2;
export const MAX_RISK_PERCENT = 10;

interface Located {
  section: RuleSection;
  path: string;
  condition: FeatureCondition;
}

const issuePath = (section: RuleSection, path: string) => `${section}/${path}`;

/** Leaves every valid setup must meet: under the root of a required section through `all` groups only. */
function requiredLeaves(definition: PlaybookDefinition): Located[] {
  const out: Located[] = [];
  const walk = (node: PlaybookRule, section: RuleSection, path: number[]) => {
    if (node.op === 'leaf') out.push({ section, path: path.join('.'), condition: node.leaf });
    else if (node.op === 'all') node.children.forEach((child, index) => walk(child, section, [...path, index]));
  };
  for (const section of REQUIRED_SECTIONS) if (section !== 'risk') walk(sectionRule(definition, section), section, []);
  return out;
}

/** Leaves any one of which cancels the setup: the invalidation root's children through `any` groups. */
function cancellingLeaves(definition: PlaybookDefinition): Located[] {
  const out: Located[] = [];
  const walk = (node: PlaybookRule, path: number[]) => {
    if (node.op === 'leaf') out.push({ section: 'invalidation', path: path.join('.'), condition: node.leaf });
    else if (node.op === 'any' || (node.op === 'all' && node.children.length === 1))
      node.children.forEach((child, index) => walk(child, [...path, index]));
  };
  walk(definition.invalidation, []);
  return out;
}

const sameCondition = (a: FeatureCondition, b: FeatureCondition) =>
  a.feature === b.feature && a.operator === b.operator && JSON.stringify(a.value) === JSON.stringify(b.value);

function checkLeaf(located: Located, definition: FeatureDefinition | undefined, issues: ValidationIssue[]) {
  const { section, path, condition } = located;
  const at = issuePath(section, path);
  if (!definition) {
    const retired = RETIRED_FEATURES.find((item) => item.key === condition.feature);
    issues.push(
      retired
        ? {
            severity: 'error',
            code: 'retired-feature',
            section,
            path: at,
            message: `“${condition.feature}” was retired in registry ${retired.retiredIn}: ${retired.reason}${retired.replacement ? ` Use “${featureDefinition(retired.replacement)?.label ?? retired.replacement}” instead.` : ''}`,
          }
        : {
            severity: 'error',
            code: 'unknown-feature',
            section,
            path: at,
            message: `“${condition.feature}” is not a feature this version of the academy can read.`,
          },
    );
    return;
  }
  if (!definition.operators.includes(condition.operator)) {
    issues.push({
      severity: 'error',
      code: 'invalid-operator',
      section,
      path: at,
      message: `${definition.label} cannot be compared with “${condition.operator}”.`,
    });
    return;
  }
  const { value } = condition;
  const invalid = (message: string, severity: 'error' | 'warning' = 'error') =>
    issues.push({ severity, code: 'invalid-value', section, path: at, message });
  switch (definition.valueType) {
    case 'boolean':
      if (typeof value !== 'boolean') invalid(`${definition.label} needs yes or no.`);
      return;
    case 'enum':
    case 'enum-list': {
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        invalid(`${definition.label} needs a set of values.`);
        return;
      }
      const values = value as string[];
      if (values.length === 0) {
        if (condition.operator === 'in')
          issues.push({
            severity: 'error',
            code: 'unreachable',
            section,
            path: at,
            message: `${definition.label} must be one of nothing: choose at least one value.`,
          });
        else invalid(`${definition.label} excludes nothing: choose a value or remove the condition.`, 'warning');
        return;
      }
      if (definition.options) {
        const known = new Set(definition.options.map((option) => option.value));
        const unknown = values.filter((item) => !known.has(item));
        if (unknown.length > 0) invalid(`${definition.label} has no value “${unknown.join('”, “')}”.`);
        if (
          definition.key === 'time.weekday' &&
          condition.operator === 'in' &&
          values.every((day) => day === 'sat' || day === 'sun')
        )
          issues.push({
            severity: 'error',
            code: 'unreachable',
            section,
            path: at,
            message: 'The markets are closed at weekends: no setup can happen then.',
          });
      }
      return;
    }
    case 'number': {
      if (condition.operator === 'between') {
        if (
          !Array.isArray(value) ||
          value.length !== 2 ||
          value.some((item) => typeof item !== 'number' || !Number.isFinite(item))
        ) {
          invalid(`${definition.label} needs two numbers.`);
          return;
        }
        const [low, high] = value as [number, number];
        if (low > high)
          issues.push({
            severity: 'error',
            code: 'unreachable',
            section,
            path: at,
            message: `${definition.label} cannot be between ${formatNumber(low)} and ${formatNumber(high)}: the first number is the larger.`,
          });
        return;
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        invalid(`${definition.label} needs a number.`);
        return;
      }
      const min = definition.range?.[0] ?? 0;
      if ((condition.operator === 'lt' && value <= min) || (condition.operator === 'lte' && value < min))
        issues.push({
          severity: 'error',
          code: 'unreachable',
          section,
          path: at,
          message: `${describeCondition(condition)}: it is never below ${formatNumber(min)}.`,
        });
      const max = definition.key === 'take.score' ? 100 : definition.key === 'news.minutesAway' ? 1440 : null;
      if (
        max !== null &&
        ((condition.operator === 'gt' && value >= max) || (condition.operator === 'gte' && value > max))
      )
        issues.push({
          severity: 'error',
          code: 'unreachable',
          section,
          path: at,
          message: `${describeCondition(condition)}: it never exceeds ${formatNumber(max)}.`,
        });
      return;
    }
  }
}

/** The interval a set of numeric conditions allows; null when nothing fits. */
function feasible(conditions: readonly FeatureCondition[]): boolean {
  let low = -Infinity;
  let lowOpen = false;
  let high = Infinity;
  let highOpen = false;
  const raise = (value: number, open: boolean) => {
    if (value > low || (value === low && open)) {
      low = value;
      lowOpen = open;
    }
  };
  const lower = (value: number, open: boolean) => {
    if (value < high || (value === high && open)) {
      high = value;
      highOpen = open;
    }
  };
  for (const { operator, value } of conditions) {
    if (operator === 'between' && Array.isArray(value)) {
      raise(value[0] as number, false);
      lower(value[1] as number, false);
    } else if (typeof value === 'number') {
      if (operator === 'gt') raise(value, true);
      if (operator === 'gte') raise(value, false);
      if (operator === 'lt') lower(value, true);
      if (operator === 'lte') lower(value, false);
    }
  }
  return low < high || (low === high && !lowOpen && !highOpen);
}

function contradictions(leaves: readonly Located[], issues: ValidationIssue[]) {
  const byFeature = new Map<string, Located[]>();
  for (const leaf of leaves)
    byFeature.set(leaf.condition.feature, [...(byFeature.get(leaf.condition.feature) ?? []), leaf]);
  const report = (at: Located, message: string) =>
    issues.push({
      severity: 'error',
      code: 'contradiction',
      section: at.section,
      path: issuePath(at.section, at.path),
      message,
    });

  for (const [feature, group] of byFeature) {
    const definition = featureDefinition(feature);
    if (!definition || group.length < 2) continue;
    const last = group[group.length - 1]!;
    if (definition.valueType === 'boolean') {
      const values = new Set(group.map((leaf) => leaf.condition.value));
      if (values.has(true) && values.has(false)) report(last, `${definition.label} is required to be both yes and no.`);
    } else if (definition.valueType === 'enum') {
      const sets: string[][] = [];
      const excluded = new Set<string>();
      for (const leaf of group) {
        const values = Array.isArray(leaf.condition.value) ? (leaf.condition.value as string[]) : [];
        if (leaf.condition.operator === 'in') sets.push(values);
        if (leaf.condition.operator === 'not-in') for (const value of values) excluded.add(value);
      }
      const allowed =
        sets.length > 0 ? sets.reduce((kept, values) => kept.filter((value) => values.includes(value))) : null;
      if (allowed?.every((value) => excluded.has(value)))
        report(last, `${definition.label} has no value left that the rules allow together.`);
    } else if (definition.valueType === 'enum-list') {
      const excluded = new Set<string>();
      for (const leaf of group)
        if (leaf.condition.operator === 'not-in' && Array.isArray(leaf.condition.value))
          for (const value of leaf.condition.value as string[]) excluded.add(value);
      for (const leaf of group)
        if (
          leaf.condition.operator === 'in' &&
          Array.isArray(leaf.condition.value) &&
          (leaf.condition.value as string[]).every((value) => excluded.has(value))
        )
          report(leaf, `${definition.label} must include a value another rule excludes.`);
    } else if (!feasible(group.map((leaf) => leaf.condition))) {
      report(last, `The rules on ${definition.noun} leave no value that meets them all.`);
    }
  }

  // Facts that rule each other out across features.
  const find = (feature: string, predicate: (condition: FeatureCondition) => boolean) =>
    leaves.find((leaf) => leaf.condition.feature === feature && predicate(leaf.condition));
  const withBias = find('htf.withBias', (condition) => condition.value === true);
  const neutralOnly = find(
    'htf.bias',
    (condition) =>
      condition.operator === 'in' &&
      Array.isArray(condition.value) &&
      condition.value.length > 0 &&
      condition.value.every((value) => value === 'neutral'),
  );
  if (withBias && neutralOnly)
    report(
      neutralOnly,
      'A trade with the daily bias needs a bullish or bearish bias, but the rules allow only neutral.',
    );
  const inOte = find('entry.inOte', (condition) => condition.value === true);
  const notDiscount = find('entry.inDiscount', (condition) => condition.value === false);
  if (inOte && notDiscount)
    report(
      notDiscount,
      'The OTE band (62–79%) is in discount (premium for shorts), so an OTE entry cannot be outside it.',
    );
  const retracement = leaves
    .filter((leaf) => leaf.condition.feature === 'entry.retracement')
    .map((leaf) => leaf.condition);
  if (
    inOte &&
    retracement.length > 0 &&
    !feasible([...retracement, { feature: 'entry.retracement', operator: 'between', value: [62, 79] }])
  )
    report(inOte, 'The retracement rules leave no room for the OTE band (62–79%).');
}

/** Every issue in a definition, errors first, in playbook order. */
export function validatePlaybook(definition: PlaybookDefinition): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!definition.meta.name.trim())
    issues.push({
      severity: 'error',
      code: 'missing-name',
      section: 'meta',
      path: 'meta.name',
      message: 'Name the playbook.',
    });

  // Every condition on its own.
  for (const section of RULE_SECTIONS) {
    const tree = sectionRule(definition, section);
    const groups = new Map<string, FeatureCondition[]>();
    for (const { path, condition } of leavesOf(tree)) {
      checkLeaf({ section, path, condition }, featureDefinition(condition.feature), issues);
      const parent = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : '';
      const siblings = groups.get(parent) ?? [];
      if (siblings.some((other) => sameCondition(other, condition)))
        issues.push({
          severity: 'warning',
          code: 'duplicate-condition',
          section,
          path: issuePath(section, path),
          message: `“${describeCondition(condition)}” appears twice in the same group.`,
        });
      groups.set(parent, [...siblings, condition]);
    }
  }

  // Rules that can never hold together, and an invalidation that cancels every valid setup.
  const required = requiredLeaves(definition).filter((leaf) => featureDefinition(leaf.condition.feature));
  contradictions(required, issues);
  for (const cancel of cancellingLeaves(definition))
    if (required.some((leaf) => sameCondition(leaf.condition, cancel.condition)))
      issues.push({
        severity: 'error',
        code: 'unreachable',
        section: 'invalidation',
        path: issuePath('invalidation', cancel.path),
        message: `The invalidation cancels on “${describeCondition(cancel.condition)}”, which every valid setup must meet: nothing could ever be traded.`,
      });

  for (const section of ['context', 'time', 'liquidity', 'trigger'] as const)
    if (isEmptyRule(definition[section]))
      issues.push({
        severity: 'warning',
        code: 'empty-section',
        section,
        path: section,
        message: `No ${RULE_SECTION_LABELS[section].toLowerCase()} rules: any ${section === 'trigger' ? 'trigger' : RULE_SECTION_LABELS[section].toLowerCase()} will do.`,
      });
  if (isEmptyRule(definition.invalidation))
    issues.push({
      severity: 'warning',
      code: 'missing-invalidation',
      section: 'invalidation',
      path: 'invalidation',
      message:
        'Nothing cancels the setup. Add what proves it wrong before the entry, such as price trading beyond the take’s extreme.',
    });

  // Risk.
  const { risk } = definition;
  if (!risk.stop)
    issues.push({
      severity: 'error',
      code: 'missing-stop',
      section: 'risk',
      path: 'risk.stop',
      message: 'Add a stop rule: without one a trade has no defined risk.',
    });
  else if (risk.stop.anchor === 'fixed-atr' && !(risk.stop.bufferAtr !== null && risk.stop.bufferAtr > 0))
    issues.push({
      severity: 'error',
      code: 'missing-stop',
      section: 'risk',
      path: 'risk.stop',
      message: 'A fixed stop needs its distance in ATR.',
    });
  else if ((risk.stop.bufferTicks ?? 0) < 0 || (risk.stop.bufferAtr ?? 0) < 0)
    issues.push({
      severity: 'error',
      code: 'invalid-value',
      section: 'risk',
      path: 'risk.stop',
      message: 'A stop buffer cannot be negative.',
    });
  if (!(risk.riskPercent > 0))
    issues.push({
      severity: 'error',
      code: 'invalid-value',
      section: 'risk',
      path: 'risk.riskPercent',
      message: 'Risk a trade must be more than 0%.',
    });
  else if (risk.riskPercent > MAX_RISK_PERCENT)
    issues.push({
      severity: 'error',
      code: 'high-risk',
      section: 'risk',
      path: 'risk.riskPercent',
      message: `Risking ${formatNumber(risk.riskPercent)}% a trade can end an account in a few losses; keep it to ${MAX_RISK_PERCENT}% or less.`,
    });
  else if (risk.riskPercent > HIGH_RISK_PERCENT)
    issues.push({
      severity: 'warning',
      code: 'high-risk',
      section: 'risk',
      path: 'risk.riskPercent',
      message: `${formatNumber(risk.riskPercent)}% a trade is more than most prop-firm rules and risk plans allow (${HIGH_RISK_PERCENT}%).`,
    });
  if (
    risk.maxTradesPerSession !== null &&
    !(Number.isInteger(risk.maxTradesPerSession) && risk.maxTradesPerSession >= 1)
  )
    issues.push({
      severity: 'error',
      code: 'invalid-value',
      section: 'risk',
      path: 'risk.maxTradesPerSession',
      message: 'The most trades a day must be a whole number of at least 1.',
    });
  if (risk.minPlannedR !== null && !(risk.minPlannedR > 0))
    issues.push({
      severity: 'error',
      code: 'invalid-value',
      section: 'risk',
      path: 'risk.minPlannedR',
      message: 'The minimum reward must be more than 0 R.',
    });

  // Targets.
  const { targets } = definition;
  if (targets.length === 0)
    issues.push({
      severity: 'error',
      code: 'no-targets',
      section: 'targets',
      path: 'targets',
      message: 'Add at least one target.',
    });
  targets.forEach((target, index) => {
    if (!(target.fraction > 0 && target.fraction <= 1))
      issues.push({
        severity: 'error',
        code: 'target-fractions',
        section: 'targets',
        path: `targets/${index}`,
        message: `Target ${index + 1} must close between 1% and 100% of the position.`,
      });
    if (target.kind === 'fixed-r' && !(target.r > 0))
      issues.push({
        severity: 'error',
        code: 'invalid-value',
        section: 'targets',
        path: `targets/${index}`,
        message: `Target ${index + 1} must be more than 0 R away.`,
      });
  });
  const before = targets.slice(0, -1).reduce((sum, target) => sum + target.fraction, 0);
  if (targets.length > 1 && before >= 1 - 1e-9)
    issues.push({
      severity: 'error',
      code: 'target-fractions',
      section: 'targets',
      path: 'targets',
      message: `The targets before the last close ${Math.round(before * 100)}% of the position, so nothing is left for the last.`,
    });
  const fixed = targets.map((target, index) => ({ target, index })).filter((item) => item.target.kind === 'fixed-r');
  for (let index = 1; index < fixed.length; index++) {
    const previous = fixed[index - 1]!.target;
    const current = fixed[index]!.target;
    if (previous.kind === 'fixed-r' && current.kind === 'fixed-r' && current.r <= previous.r)
      issues.push({
        severity: 'warning',
        code: 'target-order',
        section: 'targets',
        path: `targets/${fixed[index]!.index}`,
        message: `Target ${fixed[index]!.index + 1} (${formatNumber(current.r)} R) is no further than the one before it (${formatNumber(previous.r)} R).`,
      });
  }
  const final = targets[targets.length - 1];
  const finalR = final?.kind === 'fixed-r' ? final.r : null;
  if (finalR !== null) {
    const minimums: { value: number; where: string; section: 'risk' | RuleSection; path: string }[] = [];
    if (risk.minPlannedR !== null)
      minimums.push({
        value: risk.minPlannedR,
        where: 'the minimum reward',
        section: 'risk',
        path: 'risk.minPlannedR',
      });
    for (const leaf of required)
      if (
        leaf.condition.feature === 'risk.plannedR' &&
        typeof leaf.condition.value === 'number' &&
        (leaf.condition.operator === 'gte' || leaf.condition.operator === 'gt')
      )
        minimums.push({
          value: leaf.condition.value,
          where: `the rule “${describeCondition(leaf.condition)}”`,
          section: leaf.section,
          path: issuePath(leaf.section, leaf.path),
        });
    for (const minimum of minimums)
      if (finalR < minimum.value)
        issues.push({
          severity: 'error',
          code: 'target-below-min-r',
          section: 'targets',
          path: `targets/${targets.length - 1}`,
          message: `The final target pays ${formatNumber(finalR)} R, less than ${minimum.where} (${formatNumber(minimum.value)} R): no trade could qualify.`,
        });
  }

  // Management.
  const partials = definition.management.filter((rule) => rule.kind === 'partial');
  definition.management.forEach((rule, index) => {
    const at = `management/${index}`;
    if ((rule.kind === 'break-even' || rule.kind === 'partial') && !(rule.atR > 0))
      issues.push({
        severity: 'error',
        code: 'invalid-value',
        section: 'management',
        path: at,
        message: 'A level in R must be more than 0.',
      });
    if (rule.kind === 'partial' && !(rule.fraction > 0 && rule.fraction < 1))
      issues.push({
        severity: 'error',
        code: 'invalid-value',
        section: 'management',
        path: at,
        message: 'A partial closes between 1% and 99% of the position.',
      });
    if (rule.kind === 'trail' && rule.method === 'atr' && !(rule.atrMultiple !== null && rule.atrMultiple > 0))
      issues.push({
        severity: 'error',
        code: 'invalid-value',
        section: 'management',
        path: at,
        message: 'An ATR trail needs its distance.',
      });
    if (rule.kind === 'time-stop' && !(Number.isInteger(rule.bars) && rule.bars >= 1))
      issues.push({
        severity: 'error',
        code: 'invalid-value',
        section: 'management',
        path: at,
        message: 'A time stop needs at least one bar.',
      });
    if (finalR !== null && (rule.kind === 'break-even' || rule.kind === 'partial') && rule.atR >= finalR)
      issues.push({
        severity: 'warning',
        code: 'management-order',
        section: 'management',
        path: at,
        message: `${rule.kind === 'break-even' ? 'Break-even' : 'The partial'} at ${formatNumber(rule.atR)} R comes at or after the final target (${formatNumber(finalR)} R), so it never applies.`,
      });
  });
  if (partials.reduce((sum, rule) => sum + (rule.kind === 'partial' ? rule.fraction : 0), 0) >= 1)
    issues.push({
      severity: 'error',
      code: 'target-fractions',
      section: 'management',
      path: 'management',
      message: 'The partials close the whole position before any target.',
    });

  // Checklist.
  definition.checklist.forEach((item, index) => {
    if (!item.text.trim())
      issues.push({
        severity: 'warning',
        code: 'invalid-value',
        section: 'checklist',
        path: `checklist/${index}`,
        message: `Checklist item ${index + 1} is empty.`,
      });
  });

  const order = new Map<string, number>(
    [
      'meta',
      ...RULE_SECTIONS.slice(0, 5),
      'risk',
      'targets',
      'management',
      'invalidation',
      'checklist',
      'examples',
    ].map((section, index) => [section, index]),
  );
  return issues.sort(
    (a, b) =>
      (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1) ||
      (order.get(a.section) ?? 0) - (order.get(b.section) ?? 0),
  );
}

export const hasErrors = (issues: readonly ValidationIssue[]) => issues.some((issue) => issue.severity === 'error');
