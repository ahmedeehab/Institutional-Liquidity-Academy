/**
 * Definitions: a blank playbook, section edits that keep the checklist in step, and what changed between two
 * versions (the suggested changelog when a version is saved).
 */

import { syncChecklist } from './checklist';
import {
  describeCondition,
  describeEntry,
  describeStop,
  describeTarget,
  RULE_SECTION_LABELS,
  type ConceptTitle,
} from './describe';
import { emptyRule, leavesOf } from './tree';
import type { ChecklistItem, PlaybookDefinition, PlaybookRule, RuleSection } from './types';

/** A new playbook: no rules yet, a stop beyond the take, one target at the opposing pool and the rubric's 2 R. */
export function blankDefinition(name = 'New playbook'): PlaybookDefinition {
  const definition: PlaybookDefinition = {
    meta: { name, description: '', instruments: [], timeframes: [], conceptIds: [], tags: [] },
    context: emptyRule('all'),
    time: emptyRule('all'),
    liquidity: emptyRule('all'),
    trigger: emptyRule('all'),
    entry: { model: 'fvg-consequent-encroachment', orderType: 'limit', rule: emptyRule('all') },
    risk: {
      stop: { anchor: 'sweep-extreme', bufferTicks: 2, bufferAtr: null },
      riskPercent: 1,
      maxTradesPerSession: 2,
      minPlannedR: 2,
    },
    targets: [{ kind: 'opposing-pool', fraction: 1 }],
    management: [],
    invalidation: emptyRule('any'),
    checklist: [],
    examples: [],
  };
  return { ...definition, checklist: syncChecklist(definition) };
}

/** A definition with its checklist rewritten from its rules (after any edit). */
export function withChecklist(definition: PlaybookDefinition, conceptTitle?: ConceptTitle): PlaybookDefinition {
  return { ...definition, checklist: syncChecklist(definition, conceptTitle) };
}

/** Replaces one rule section's tree. */
export function setRuleSection(
  definition: PlaybookDefinition,
  section: RuleSection,
  tree: PlaybookRule,
): PlaybookDefinition {
  return section === 'entry'
    ? { ...definition, entry: { ...definition.entry, rule: tree } }
    : { ...definition, [section]: tree };
}

export function customChecklistItem(id: string, text: string): ChecklistItem {
  return { id: `custom:${id}`, text, source: 'custom', rulePath: null };
}

const conditionCount = (tree: PlaybookRule) => leavesOf(tree).length;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What changed from one definition to the next, one line per change, in playbook order. */
export function diffDefinitions(
  previous: PlaybookDefinition,
  next: PlaybookDefinition,
  conceptTitle?: ConceptTitle,
): string[] {
  const changes: string[] = [];
  if (previous.meta.name !== next.meta.name) changes.push(`Renamed to “${next.meta.name}”`);
  if (previous.meta.description !== next.meta.description) changes.push('Description edited');
  if (!same(previous.meta.conceptIds, next.meta.conceptIds)) changes.push('Library setups changed');
  if (!same(previous.meta.instruments, next.meta.instruments) || !same(previous.meta.timeframes, next.meta.timeframes))
    changes.push('Instruments or timeframes changed');
  if (!same(previous.meta.tags, next.meta.tags)) changes.push('Tags changed');

  const sections: RuleSection[] = ['context', 'time', 'liquidity', 'trigger', 'entry', 'invalidation'];
  for (const section of sections) {
    const before = section === 'entry' ? previous.entry.rule : previous[section];
    const after = section === 'entry' ? next.entry.rule : next[section];
    if (same(before, after)) continue;
    const old = new Set(leavesOf(before).map((leaf) => JSON.stringify(leaf.condition)));
    const now = new Set(leavesOf(after).map((leaf) => JSON.stringify(leaf.condition)));
    const added = leavesOf(after).filter((leaf) => !old.has(JSON.stringify(leaf.condition)));
    const removed = leavesOf(before).filter((leaf) => !now.has(JSON.stringify(leaf.condition)));
    const label = RULE_SECTION_LABELS[section];
    if (added.length === 1 && removed.length === 0)
      changes.push(`${label}: added “${describeCondition(added[0]!.condition, conceptTitle)}”`);
    else if (removed.length === 1 && added.length === 0)
      changes.push(`${label}: removed “${describeCondition(removed[0]!.condition, conceptTitle)}”`);
    else if (added.length === 1 && removed.length === 1)
      changes.push(
        `${label}: “${describeCondition(removed[0]!.condition, conceptTitle)}” became “${describeCondition(added[0]!.condition, conceptTitle)}”`,
      );
    else if (added.length > 0 || removed.length > 0)
      changes.push(
        `${label}: ${plural(conditionCount(before), 'condition')} → ${plural(conditionCount(after), 'condition')}`,
      );
    else changes.push(`${label}: conditions regrouped`);
  }
  if (previous.entry.model !== next.entry.model || previous.entry.orderType !== next.entry.orderType)
    changes.push(`Entry: ${describeEntry(next)}`);
  if (!same(previous.risk.stop, next.risk.stop)) changes.push(describeStop(next.risk.stop));
  if (previous.risk.riskPercent !== next.risk.riskPercent)
    changes.push(`Risk ${previous.risk.riskPercent}% → ${next.risk.riskPercent}% a trade`);
  if (previous.risk.minPlannedR !== next.risk.minPlannedR)
    changes.push(next.risk.minPlannedR === null ? 'No minimum reward' : `Minimum reward ${next.risk.minPlannedR} R`);
  if (previous.risk.maxTradesPerSession !== next.risk.maxTradesPerSession)
    changes.push(
      next.risk.maxTradesPerSession === null
        ? 'No daily trade limit'
        : `At most ${plural(next.risk.maxTradesPerSession, 'trade')} a day`,
    );
  if (!same(previous.targets, next.targets))
    changes.push(
      `Targets: ${next.targets.map((target, index) => describeTarget(target, index, next.targets.length).replace(/^Target \d+: /, '')).join('; ') || 'none'}`,
    );
  if (!same(previous.management, next.management)) changes.push('Management changed');
  const customBefore = previous.checklist.filter((item) => item.source === 'custom');
  const customAfter = next.checklist.filter((item) => item.source === 'custom');
  if (!same(customBefore, customAfter))
    changes.push(`Own checklist items: ${customBefore.length} → ${customAfter.length}`);
  if (previous.examples.length !== next.examples.length)
    changes.push(`Examples: ${previous.examples.length} → ${next.examples.length}`);
  else if (!same(previous.examples, next.examples)) changes.push('Examples edited');
  return changes;
}
