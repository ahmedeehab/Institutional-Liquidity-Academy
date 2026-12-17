/**
 * The playbook engine (Blueprint §18): the feature registry, the rule trees and their three-valued evaluation, the
 * validator, the checklist written from the rules, descriptions, the exchange format and the templates.
 */

import { describe, expect, it } from 'vitest';
import { blankDefinition, diffDefinitions, withChecklist } from '@/engines/playbook/definition';
import { describeCondition, describeNegated, describeRule, describeTargets } from '@/engines/playbook/describe';
import {
  compareCondition,
  conditionCounts,
  effectiveVerdict,
  evaluatePlaybook,
  evaluateRule,
  firstFailingSection,
} from '@/engines/playbook/evaluate';
import { exportFileName, playbookToExport, tidyDefinition } from '@/engines/playbook/exchange';
import { checklistOutOfDate, checklistShare, ruleChecklist, syncChecklist } from '@/engines/playbook/checklist';
import {
  defaultCondition,
  FEATURE_REGISTRY_VERSION,
  FEATURES,
  featureDefinition,
  featuresByGroup,
  valueForOperator,
} from '@/engines/playbook/registry';
import {
  insertChild,
  leafNode,
  leavesOf,
  moveChild,
  nodeAt,
  normalizeRule,
  removeAt,
  replaceAt,
  setGroupOp,
  toggleNot,
  wrapInGroup,
} from '@/engines/playbook/tree';
import {
  FEATURE_GROUPS,
  FEATURE_KEYS,
  type FeatureCondition,
  type FeatureSnapshot,
  type PlaybookDefinition,
  type PlaybookRule,
} from '@/engines/playbook/types';
import { hasErrors, validatePlaybook } from '@/engines/playbook/validate';
import { PlaybookExportSchema } from '@/schemas/playbook';
import { libraryIndex } from '../helpers/library';

const leaf = (
  feature: FeatureCondition['feature'],
  operator: FeatureCondition['operator'],
  value: FeatureCondition['value'],
) => leafNode({ feature, operator, value });
const all = (...children: PlaybookRule[]): PlaybookRule => ({ op: 'all', children });
const any = (...children: PlaybookRule[]): PlaybookRule => ({ op: 'any', children });
const not = (child: PlaybookRule): PlaybookRule => ({ op: 'not', child });

/** A valid definition to vary: a sweep in New York after a shift, 1% risk, 2 R minimum. */
function sample(): PlaybookDefinition {
  return withChecklist({
    ...blankDefinition('Sample'),
    context: all(leaf('htf.withBias', 'is', true)),
    time: all(leaf('take.windows', 'in', ['ny-am'])),
    liquidity: all(leaf('take.class', 'in', ['sweep']), leaf('take.stopSide', 'is', true)),
    trigger: all(leaf('shift.confirmed', 'is', true)),
    invalidation: any(leaf('news.minutesAway', 'lt', 15)),
  });
}

describe('the feature registry', () => {
  it('describes 33 features in 7 groups, each with operators that fit its value', () => {
    expect(FEATURE_REGISTRY_VERSION).toBe('1.0.0');
    expect(FEATURE_KEYS).toHaveLength(33);
    expect(FEATURES.size).toBe(33);
    expect(featuresByGroup().map((group) => group.group)).toEqual([...FEATURE_GROUPS]);
    for (const key of FEATURE_KEYS) {
      const definition = featureDefinition(key)!;
      expect(definition.label.length, key).toBeGreaterThan(2);
      expect(definition.description.length, key).toBeGreaterThan(10);
      expect(Object.values(definition.sources).some(Boolean), key).toBe(true);
      if (definition.valueType === 'boolean') {
        expect(definition.operators, key).toEqual(['is']);
        expect(definition.statements, key).not.toBeNull();
      }
      if (definition.valueType === 'enum' || definition.valueType === 'enum-list')
        expect(
          definition.operators.every((operator) => operator === 'in' || operator === 'not-in'),
          key,
        ).toBe(true);
      if (definition.valueType === 'number')
        expect(
          definition.operators.every((operator) => !['is', 'in', 'not-in'].includes(operator)),
          key,
        ).toBe(true);
      if ((definition.valueType === 'enum' || definition.valueType === 'enum-list') && definition.optionSource === null)
        expect(definition.options?.length ?? 0, key).toBeGreaterThan(1);
    }
  });

  it('gives every feature a default condition the validator accepts', () => {
    for (const key of FEATURE_KEYS) {
      const definition = withChecklist({ ...sample(), context: all(leafNode(defaultCondition(key, 'silver-bullet'))) });
      const issues = validatePlaybook(definition).filter((issue) => issue.path.startsWith('context/'));
      expect(
        issues.filter((issue) => issue.severity === 'error'),
        key,
      ).toEqual([]);
    }
  });

  it('keeps a value that fits when the comparison changes', () => {
    const between = valueForOperator({ feature: 'take.score', operator: 'gte', value: 50 }, 'between');
    expect(between).toEqual([50, 50]);
    expect(valueForOperator({ feature: 'take.score', operator: 'between', value: [40, 60] }, 'lt')).toBe(40);
    expect(valueForOperator({ feature: 'take.class', operator: 'in', value: ['sweep'] }, 'not-in')).toEqual(['sweep']);
  });
});

describe('rule trees', () => {
  const tree = all(
    leaf('htf.withBias', 'is', true),
    any(leaf('take.class', 'in', ['sweep']), leaf('smt.divergence', 'is', true)),
  );

  it('finds, replaces, inserts and removes nodes by path', () => {
    expect(nodeAt(tree, '1.1')).toEqual(leaf('smt.divergence', 'is', true));
    const replaced = replaceAt(tree, '1.0', leaf('take.class', 'in', ['grab']));
    expect(nodeAt(replaced, '1.0')).toEqual(leaf('take.class', 'in', ['grab']));
    expect(nodeAt(tree, '1.0')).toEqual(leaf('take.class', 'in', ['sweep']));
    const inserted = insertChild(tree, '1', leaf('shift.confirmed', 'is', true), 0);
    expect(leavesOf(inserted).map((item) => item.path)).toEqual(['0', '1.0', '1.1', '1.2']);
    expect(leavesOf(removeAt(tree, '1.1')).map((item) => item.condition.feature)).toEqual([
      'htf.withBias',
      'take.class',
    ]);
  });

  it('negates, groups, reorders and changes how children combine', () => {
    const negated = toggleNot(tree, '0');
    expect(leavesOf(negated)[0]).toMatchObject({ path: '0.0', negated: true });
    expect(toggleNot(negated, '0')).toEqual(tree);
    // Removing a negated condition takes its "not" with it.
    expect(removeAt(negated, '0.0')).toEqual(all(nodeAt(tree, '1')!));
    expect(nodeAt(wrapInGroup(tree, '0', 'any'), '0')).toEqual(any(leaf('htf.withBias', 'is', true)));
    expect(nodeAt(moveChild(tree, '1', -1), '0')).toEqual(nodeAt(tree, '1'));
    expect(moveChild(tree, '0', -1)).toEqual(tree);
    expect(setGroupOp(tree, '1', 'all')).toEqual(
      all(nodeAt(tree, '0')!, all(...(nodeAt(tree, '1') as { children: PlaybookRule[] }).children)),
    );
  });

  it('normalizes: a leaf root becomes a group, empty groups and double negations go', () => {
    expect(normalizeRule(leaf('smt.divergence', 'is', true))).toEqual(all(leaf('smt.divergence', 'is', true)));
    expect(normalizeRule(all(any(), not(not(leaf('smt.divergence', 'is', true)))))).toEqual(
      all(leaf('smt.divergence', 'is', true)),
    );
  });
});

describe('evaluating rules', () => {
  it('compares each operator, and says unknown when the source lacks the value', () => {
    expect(compareCondition({ feature: 'smt.divergence', operator: 'is', value: true }, true)).toBe('pass');
    expect(compareCondition({ feature: 'smt.divergence', operator: 'is', value: true }, false)).toBe('fail');
    expect(compareCondition({ feature: 'take.class', operator: 'in', value: ['sweep', 'grab'] }, 'grab')).toBe('pass');
    expect(compareCondition({ feature: 'take.class', operator: 'not-in', value: ['run'] }, 'run')).toBe('fail');
    expect(compareCondition({ feature: 'entry.pdArrays', operator: 'in', value: ['fvg'] }, ['ob', 'fvg'])).toBe('pass');
    expect(compareCondition({ feature: 'take.score', operator: 'gte', value: 50 }, 50)).toBe('pass');
    expect(compareCondition({ feature: 'take.score', operator: 'gt', value: 50 }, 50)).toBe('fail');
    expect(compareCondition({ feature: 'take.score', operator: 'between', value: [40, 60] }, 61)).toBe('fail');
    expect(compareCondition({ feature: 'take.score', operator: 'lt', value: 50 }, undefined)).toBe('unknown');
    expect(compareCondition({ feature: 'take.score', operator: 'lt', value: 50 }, null)).toBe('unknown');
  });

  it('combines three-valued verdicts: all, any and not', () => {
    const tree = all(
      leaf('smt.divergence', 'is', true),
      any(leaf('take.score', 'gte', 50), not(leaf('shift.confirmed', 'is', true))),
    );
    const at = (snapshot: FeatureSnapshot) => evaluateRule(tree, snapshot, 'trigger').verdict;
    expect(at({ 'smt.divergence': true, 'take.score': 60 })).toBe('pass');
    expect(at({ 'smt.divergence': false, 'take.score': 60 })).toBe('fail');
    // The "any" passes through its negated child even though the score is not known.
    expect(at({ 'smt.divergence': true, 'shift.confirmed': false })).toBe('pass');
    expect(at({ 'smt.divergence': true, 'shift.confirmed': true })).toBe('unknown');
    expect(at({ 'smt.divergence': true, 'take.score': 10, 'shift.confirmed': true })).toBe('fail');
    const leaves = evaluateRule(tree, { 'shift.confirmed': true }, 'trigger').leaves;
    const negated = leaves.find((item) => item.condition.feature === 'shift.confirmed')!;
    expect(negated).toMatchObject({ verdict: 'pass', negated: true });
    expect(effectiveVerdict(negated)).toBe('fail');
  });

  it('judges a setup: required sections, the risk settings, and an invalidation that cancels it', () => {
    const definition = sample();
    const good: FeatureSnapshot = {
      'htf.withBias': true,
      'take.windows': ['ny-am'],
      'take.class': 'sweep',
      'take.stopSide': true,
      'shift.confirmed': true,
      'news.minutesAway': 120,
      'risk.plannedR': 3,
      'account.tradesToday': 0,
    };
    expect(evaluatePlaybook(definition, good).verdict).toBe('pass');
    const lowReward = evaluatePlaybook(definition, { ...good, 'risk.plannedR': 1.5 });
    expect(lowReward.verdict).toBe('fail');
    expect(firstFailingSection(lowReward)).toBe('risk');
    const news = evaluatePlaybook(definition, { ...good, 'news.minutesAway': 5 });
    expect(news).toMatchObject({ verdict: 'fail', invalidated: 'pass' });
    expect(firstFailingSection(news)).toBe('invalidation');
    const unread = evaluatePlaybook(definition, { ...good, 'take.stopSide': undefined });
    expect(unread.verdict).toBe('unknown');
    expect(conditionCounts(unread)).toMatchObject({ unknown: 1, failed: 0 });
    // Without an invalidation nothing cancels the setup.
    expect(evaluatePlaybook({ ...definition, invalidation: any() }, good).invalidated).toBe('fail');
  });
});

describe('validating a playbook', () => {
  const codes = (definition: PlaybookDefinition) =>
    validatePlaybook(definition).map((issue) => `${issue.severity}:${issue.code}`);

  it('accepts the sample, and every template the library ships', () => {
    expect(hasErrors(validatePlaybook(sample()))).toBe(false);
    expect(libraryIndex.playbookTemplates.length).toBe(6);
    for (const template of libraryIndex.playbookTemplates)
      expect(
        validatePlaybook(template.definition).filter((issue) => issue.severity === 'error'),
        template.id,
      ).toEqual([]);
  });

  it('finds conditions that cannot all hold', () => {
    const boolean = {
      ...sample(),
      trigger: all(leaf('shift.confirmed', 'is', true), leaf('shift.confirmed', 'is', false)),
    };
    expect(codes(boolean)).toContain('error:contradiction');
    const sets = {
      ...sample(),
      liquidity: all(leaf('take.class', 'in', ['sweep']), leaf('take.class', 'in', ['run'])),
    };
    expect(codes(sets)).toContain('error:contradiction');
    const numbers = { ...sample(), liquidity: all(leaf('take.score', 'gt', 70), leaf('take.score', 'lt', 60)) };
    expect(codes(numbers)).toContain('error:contradiction');
    const bias = {
      ...sample(),
      context: all(leaf('htf.withBias', 'is', true), leaf('htf.bias', 'in', ['neutral'])),
    };
    expect(codes(bias)).toContain('error:contradiction');
  });

  it('finds an invalidation that would cancel every setup the rules allow', () => {
    const definition = { ...sample(), invalidation: any(leaf('shift.confirmed', 'is', true)) };
    expect(codes(definition)).toContain('error:unreachable');
  });

  it('checks the risk, the stop and the targets', () => {
    expect(codes({ ...sample(), risk: { ...sample().risk, stop: null } })).toContain('error:missing-stop');
    expect(codes({ ...sample(), risk: { ...sample().risk, riskPercent: 3 } })).toContain('warning:high-risk');
    expect(codes({ ...sample(), risk: { ...sample().risk, riskPercent: 12 } })).toContain('error:high-risk');
    expect(codes({ ...sample(), targets: [] })).toContain('error:no-targets');
    expect(
      codes({
        ...sample(),
        targets: [
          { kind: 'fixed-r', r: 2, fraction: 0.6 },
          { kind: 'fixed-r', r: 3, fraction: 0.4 },
          { kind: 'opposing-pool', fraction: 1 },
        ],
      }),
    ).toContain('error:target-fractions');
    expect(codes({ ...sample(), targets: [{ kind: 'fixed-r', r: 1.5, fraction: 1 }] })).toContain(
      'error:target-below-min-r',
    );
  });

  it('warns about empty sections and a missing name', () => {
    const empty = blankDefinition('');
    const found = codes(empty);
    expect(found).toContain('error:missing-name');
    expect(found).toContain('warning:empty-section');
    expect(found).toContain('warning:missing-invalidation');
    expect(validatePlaybook(empty)[0]!.severity).toBe('error');
  });

  it('refuses features it does not know', () => {
    const unknown = {
      ...sample(),
      context: all(leafNode({ feature: 'made.up' as never, operator: 'is', value: true })),
    };
    expect(codes(unknown)).toContain('error:unknown-feature');
    const operator = { ...sample(), context: all(leaf('htf.withBias', 'gt', 1)) };
    expect(codes(operator)).toContain('error:invalid-operator');
  });
});

describe('the checklist', () => {
  it('writes an item for each rule, with ids that hash the rule', () => {
    const definition = sample();
    const items = ruleChecklist(definition);
    expect(items.length).toBeGreaterThanOrEqual(8);
    expect(items.every((item) => item.source === 'rule' && item.id.startsWith('rule:'))).toBe(true);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(ruleChecklist(sample()).map((item) => item.id)).toEqual(items.map((item) => item.id));
    const changed = ruleChecklist({ ...definition, trigger: all(leaf('shift.bodyAtr', 'gte', 2)) });
    expect(changed.map((item) => item.id)).not.toEqual(items.map((item) => item.id));
    // The invalidation reads as what must not have happened.
    expect(items.at(-1)!.text).toMatch(/^No high-impact release within 15 min of the entry/);
  });

  it('keeps the trader’s own items after the rules’, and measures how much was ticked', () => {
    const custom = { id: 'custom:sleep', text: 'I slept', source: 'custom' as const, rulePath: null };
    const definition = { ...sample(), checklist: [...sample().checklist, custom] };
    expect(syncChecklist(definition).at(-1)).toEqual(custom);
    expect(checklistOutOfDate(definition)).toBe(false);
    expect(checklistOutOfDate({ ...definition, time: all() })).toBe(true);
    const items = definition.checklist;
    expect(checklistShare(items, {})).toBeNull();
    expect(checklistShare(items, { [items[0]!.id]: true })).toBe(Math.round(100 / items.length));
  });
});

describe('describing rules', () => {
  it('reads conditions as sentences', () => {
    expect(describeCondition({ feature: 'take.windows', operator: 'in', value: ['ny-am'] })).toMatch(/New York/);
    expect(describeCondition({ feature: 'risk.plannedR', operator: 'gte', value: 2 })).toBe(
      'The plan pays at least 2 R',
    );
    expect(describeCondition({ feature: 'news.minutesAway', operator: 'gte', value: 30 })).toMatch(
      /^No high-impact release within 30 min of the entry/,
    );
    expect(describeNegated({ feature: 'smt.divergence', operator: 'is', value: true })).not.toBe(
      describeCondition({ feature: 'smt.divergence', operator: 'is', value: true }),
    );
    const either = describeRule(any(leaf('smt.divergence', 'is', true), leaf('shift.confirmed', 'is', true)));
    expect(either).toMatch(/^Any of: SMT/);
    expect(either.split('; ')).toHaveLength(2);
    expect(
      describeTargets([
        { kind: 'fixed-r', r: 2, fraction: 0.5 },
        { kind: 'opposing-pool', fraction: 0.5 },
      ]),
    ).toMatch(/^Targets: /);
  });

  it('lists what changed between two versions', () => {
    const before = sample();
    const after = withChecklist({
      ...before,
      trigger: all(leaf('shift.confirmed', 'is', true), leaf('smt.divergence', 'is', true)),
      risk: { ...before.risk, riskPercent: 0.5 },
    });
    const changes = diffDefinitions(before, after);
    expect(changes).toContain(
      'Trigger: added “SMT divergence”'.replace(
        'SMT divergence',
        describeCondition({ feature: 'smt.divergence', operator: 'is', value: true }),
      ),
    );
    expect(changes).toContain('Risk 1% → 0.5% a trade');
    expect(diffDefinitions(before, before)).toEqual([]);
  });
});

describe('the exchange format', () => {
  it('round-trips through the schema, and tidying is idempotent', () => {
    const definition = sample();
    const document = playbookToExport(
      {
        name: 'Sample',
        status: 'active',
        tags: [],
        templateId: null,
        versions: [{ version: 1, changelog: 'First', createdAt: Date.UTC(2026, 11, 1), definition }],
        draft: null,
      },
      Date.UTC(2026, 11, 16),
    );
    const parsed = PlaybookExportSchema.safeParse(JSON.parse(JSON.stringify(document)));
    expect(parsed.success).toBe(true);
    expect(tidyDefinition(parsed.data!.versions[0]!.definition)).toEqual(tidyDefinition(definition));
    expect(tidyDefinition(tidyDefinition(definition))).toEqual(tidyDefinition(definition));
    expect(PlaybookExportSchema.safeParse({ ...document, format: 'other' }).success).toBe(false);
  });

  it('names files after the playbook and version', () => {
    expect(exportFileName('Silver Bullet: FVG!', 3)).toBe('silver-bullet-fvg-v3.playbook.json');
    expect(exportFileName('Draft', null)).toBe('draft.playbook.json');
  });
});
