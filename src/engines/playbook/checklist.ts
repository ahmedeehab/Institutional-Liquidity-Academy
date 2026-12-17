/**
 * The checklist (Blueprint §18.1): generated from the rules and the trade settings, plus the trader's own items. Rule
 * items are rewritten whenever their rule changes; their ids hash the rule, so a journal's ticks on a version stay
 * attached to the same rule, and an unchanged rule keeps its id across versions.
 */

import {
  describeEntry,
  describeNegated,
  describeRisk,
  describeRule,
  describeRuleLines,
  describeTargets,
  lowerFirst,
  type ConceptTitle,
} from './describe';
import { nodeAt } from './tree';
import type { ChecklistItem, PlaybookDefinition, PlaybookRule } from './types';

/** FNV-1a, 32-bit, in base 36: short, stable ids from text. */
export function hashText(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** The checklist items the rules and settings give, in playbook order. */
export function ruleChecklist(definition: PlaybookDefinition, conceptTitle?: ConceptTitle): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const used = new Set<string>();
  const push = (key: string, text: string, rulePath: string) => {
    let id = `rule:${hashText(key)}`;
    for (let suffix = 2; used.has(id); suffix++) id = `rule:${hashText(key)}-${suffix}`;
    used.add(id);
    items.push({ id, text, source: 'rule', rulePath });
  };
  const treeItems = (section: string, tree: PlaybookRule) => {
    for (const line of describeRuleLines(tree, conceptTitle)) {
      const node = nodeAt(tree, line.path);
      push(`${section}:${JSON.stringify(node)}`, line.text, `${section}/${line.path}`);
    }
  };

  for (const section of ['context', 'time', 'liquidity', 'trigger'] as const) treeItems(section, definition[section]);
  push(
    `entry.model:${definition.entry.model}:${definition.entry.orderType}`,
    `Entry: ${lowerFirst(describeEntry(definition))}`,
    'entry.model',
  );
  treeItems('entry', definition.entry.rule);

  const [stop, risk, ...rest] = describeRisk(definition);
  push(`risk.stop:${JSON.stringify(definition.risk.stop)}`, stop!, 'risk.stop');
  push(`risk.percent:${definition.risk.riskPercent}`, risk!, 'risk.riskPercent');
  for (const line of rest)
    push(`risk:${line}`, line, line.startsWith('Only') ? 'risk.minPlannedR' : 'risk.maxTradesPerSession');
  if (definition.targets.length > 0)
    push(`targets:${JSON.stringify(definition.targets)}`, describeTargets(definition.targets), 'targets');

  // The invalidation reads as what must not have happened.
  const invalidation = definition.invalidation;
  const cancels = invalidation.op === 'any' || invalidation.op === 'all' ? invalidation.children : [invalidation];
  cancels.forEach((node, index) => {
    const text =
      node.op === 'leaf'
        ? describeNegated(node.leaf, conceptTitle)
        : `Not: ${lowerFirst(describeRule(node, conceptTitle))}`;
    push(`invalidation:${JSON.stringify(node)}`, text, `invalidation/${index}`);
  });
  return items;
}

/** The checklist with its rule items rewritten from the definition and the trader's own items kept, after them. */
export function syncChecklist(definition: PlaybookDefinition, conceptTitle?: ConceptTitle): ChecklistItem[] {
  return [
    ...ruleChecklist(definition, conceptTitle),
    ...definition.checklist.filter((item) => item.source === 'custom'),
  ];
}

/** Whether a stored checklist differs from what the rules now give (the builder rewrites it on every edit). */
export function checklistOutOfDate(definition: PlaybookDefinition, conceptTitle?: ConceptTitle): boolean {
  const next = syncChecklist(definition, conceptTitle);
  return JSON.stringify(next) !== JSON.stringify(definition.checklist);
}

/** Share of a checklist met (0–100), counting unticked items as not met; null when nothing was ticked at all. */
export function checklistShare(
  items: readonly ChecklistItem[],
  ticks: Readonly<Record<string, boolean>>,
): number | null {
  if (items.length === 0 || !items.some((item) => ticks[item.id] === true)) return null;
  return Math.round((items.filter((item) => ticks[item.id] === true).length / items.length) * 100);
}
