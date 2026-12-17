/**
 * The evaluator (Blueprint §18.2): a pure function from a feature snapshot to pass, fail or unknown, with the
 * conditions behind the verdict. Logic is three-valued, because a source cannot always read a feature (a journal entry
 * does not record the take's tier): `all` fails when a child fails and is unknown when one is unknown; `any` passes
 * when a child passes; `not` swaps pass and fail. An empty group passes; an empty invalidation never cancels.
 */

import { isEmptyRule, leafNode, leavesOf } from './tree';
import {
  EVALUATED_SECTIONS,
  REQUIRED_SECTIONS,
  type ConditionResult,
  type EvaluatedSection,
  type FeatureCondition,
  type FeatureSnapshot,
  type PlaybookDefinition,
  type PlaybookEvaluation,
  type PlaybookRule,
  type RuleEvaluation,
  type SnapshotValue,
  type Verdict,
} from './types';

const invert = (verdict: Verdict): Verdict => (verdict === 'pass' ? 'fail' : verdict === 'fail' ? 'pass' : 'unknown');

/** Whether one condition holds for a reading; unknown when the reading is missing or of another type. */
export function compareCondition(condition: FeatureCondition, actual: SnapshotValue | undefined): Verdict {
  if (actual === undefined || actual === null) return 'unknown';
  const { operator, value } = condition;
  switch (operator) {
    case 'is':
      return typeof actual === 'boolean' && typeof value === 'boolean'
        ? actual === value
          ? 'pass'
          : 'fail'
        : 'unknown';
    case 'in':
    case 'not-in': {
      if (!Array.isArray(value)) return 'unknown';
      const set = new Set(value as readonly unknown[]);
      let hit: boolean;
      if (typeof actual === 'string') hit = set.has(actual);
      else if (Array.isArray(actual)) hit = actual.some((item) => set.has(item));
      else return 'unknown';
      return hit === (operator === 'in') ? 'pass' : 'fail';
    }
    case 'between': {
      if (typeof actual !== 'number' || !Array.isArray(value) || value.length !== 2) return 'unknown';
      const [low, high] = value as [number, number];
      if (typeof low !== 'number' || typeof high !== 'number') return 'unknown';
      return actual >= low && actual <= high ? 'pass' : 'fail';
    }
    default: {
      if (typeof actual !== 'number' || typeof value !== 'number') return 'unknown';
      const met =
        operator === 'gt'
          ? actual > value
          : operator === 'gte'
            ? actual >= value
            : operator === 'lt'
              ? actual < value
              : actual <= value;
      return met ? 'pass' : 'fail';
    }
  }
}

function verdictOf(node: PlaybookRule, snapshot: FeatureSnapshot): Verdict {
  if (node.op === 'leaf') return compareCondition(node.leaf, snapshot[node.leaf.feature]);
  if (node.op === 'not') return invert(verdictOf(node.child, snapshot));
  const verdicts = node.children.map((child) => verdictOf(child, snapshot));
  if (node.op === 'all') {
    if (verdicts.includes('fail')) return 'fail';
    return verdicts.includes('unknown') ? 'unknown' : 'pass';
  }
  if (verdicts.length === 0 || verdicts.includes('pass')) return 'pass';
  return verdicts.includes('unknown') ? 'unknown' : 'fail';
}

/** A rule tree against a snapshot: its verdict and every condition's own result. */
export function evaluateRule(tree: PlaybookRule, snapshot: FeatureSnapshot, section: EvaluatedSection): RuleEvaluation {
  return {
    verdict: verdictOf(tree, snapshot),
    leaves: leavesOf(tree).map(({ path, condition, negated }) => {
      const actual = snapshot[condition.feature];
      return { section, path, condition, verdict: compareCondition(condition, actual), actual, negated };
    }),
  };
}

/** The risk settings that act as rules: the plan pays the minimum reward, and the day's trade limit is not reached. */
export function riskRule(definition: PlaybookDefinition): PlaybookRule {
  const children: PlaybookRule[] = [];
  if (definition.risk.minPlannedR !== null)
    children.push(leafNode({ feature: 'risk.plannedR', operator: 'gte', value: definition.risk.minPlannedR }));
  if (definition.risk.maxTradesPerSession !== null)
    children.push(
      leafNode({ feature: 'account.tradesToday', operator: 'lt', value: definition.risk.maxTradesPerSession }),
    );
  return { op: 'all', children };
}

/** The tree of a section: its rules, the entry's own tree, or the risk settings' rules. */
export function sectionRule(definition: PlaybookDefinition, section: EvaluatedSection): PlaybookRule {
  if (section === 'entry') return definition.entry.rule;
  if (section === 'risk') return riskRule(definition);
  return definition[section];
}

/** What a condition contributes to its tree: its result, inverted under a `not`. */
export const effectiveVerdict = (result: ConditionResult): Verdict =>
  result.negated ? invert(result.verdict) : result.verdict;

/**
 * A playbook against a snapshot. The setup is valid when every required section passes and the invalidation does not
 * match; it fails on the first of those that fails, and is unknown while any of them cannot be read.
 */
export function evaluatePlaybook(definition: PlaybookDefinition, snapshot: FeatureSnapshot): PlaybookEvaluation {
  const sections = Object.fromEntries(
    EVALUATED_SECTIONS.map((section) => [section, evaluateRule(sectionRule(definition, section), snapshot, section)]),
  ) as Record<EvaluatedSection, RuleEvaluation>;
  const invalidated: Verdict = isEmptyRule(definition.invalidation) ? 'fail' : sections.invalidation.verdict;
  if (isEmptyRule(definition.invalidation)) sections.invalidation = { verdict: 'fail', leaves: [] };

  const required = REQUIRED_SECTIONS.map((section) => sections[section].verdict);
  const verdict: Verdict =
    required.includes('fail') || invalidated === 'pass'
      ? 'fail'
      : required.includes('unknown') || invalidated === 'unknown'
        ? 'unknown'
        : 'pass';

  const failures: ConditionResult[] = [];
  for (const section of REQUIRED_SECTIONS)
    if (sections[section].verdict === 'fail')
      failures.push(...sections[section].leaves.filter((leaf) => effectiveVerdict(leaf) === 'fail'));
  if (invalidated === 'pass')
    failures.push(...sections.invalidation.leaves.filter((leaf) => effectiveVerdict(leaf) === 'pass'));
  const unknowns = EVALUATED_SECTIONS.flatMap((section) =>
    sections[section].leaves.filter((leaf) => leaf.verdict === 'unknown'),
  );
  return { sections, invalidated, verdict, failures, unknowns };
}

/** The first section that turned a setup away (in playbook order), or the invalidation; null when none did. */
export function firstFailingSection(evaluation: PlaybookEvaluation): EvaluatedSection | null {
  for (const section of REQUIRED_SECTIONS) if (evaluation.sections[section].verdict === 'fail') return section;
  return evaluation.invalidated === 'pass' ? 'invalidation' : null;
}

/** Counts of the conditions a snapshot meets, fails and cannot judge (invalidation conditions count when they do not match). */
export function conditionCounts(evaluation: PlaybookEvaluation): { met: number; failed: number; unknown: number } {
  let met = 0;
  let failed = 0;
  let unknown = 0;
  for (const section of EVALUATED_SECTIONS)
    for (const leaf of evaluation.sections[section].leaves) {
      const effective = effectiveVerdict(leaf);
      const good = section === 'invalidation' ? effective === 'fail' : effective === 'pass';
      if (effective === 'unknown') unknown++;
      else if (good) met++;
      else failed++;
    }
  return { met, failed, unknown };
}
