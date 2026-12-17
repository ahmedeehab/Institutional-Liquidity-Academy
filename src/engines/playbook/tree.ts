/**
 * Rule trees: paths and immutable edits. A path is the list of child indexes from the section's root, joined with
 * dots ("" is the root, "1.0" the first child of the root's second child); a `not` has one child, at index 0.
 */

import type { BooleanTree } from '../core';
import type { FeatureCondition, PlaybookRule } from './types';

export type GroupOp = 'all' | 'any';

export const emptyRule = (op: GroupOp = 'all'): PlaybookRule => ({ op, children: [] });

export const leafNode = (condition: FeatureCondition): PlaybookRule => ({ op: 'leaf', leaf: condition });

const parse = (path: string): number[] => (path === '' ? [] : path.split('.').map(Number));
const join = (indexes: readonly number[]) => indexes.join('.');

function children(node: PlaybookRule): PlaybookRule[] {
  if (node.op === 'all' || node.op === 'any') return node.children;
  if (node.op === 'not') return [node.child];
  return [];
}

function withChildren(node: PlaybookRule, next: PlaybookRule[]): PlaybookRule {
  if (node.op === 'all' || node.op === 'any') return { op: node.op, children: next };
  if (node.op === 'not') return next[0] ? { op: 'not', child: next[0] } : emptyRule();
  return node;
}

export function nodeAt(tree: PlaybookRule, path: string): PlaybookRule | undefined {
  let node: PlaybookRule | undefined = tree;
  for (const index of parse(path)) node = node ? children(node)[index] : undefined;
  return node;
}

/** Applies `edit` to the node at `path`, rebuilding the nodes above it. */
function update(
  tree: PlaybookRule,
  indexes: readonly number[],
  edit: (node: PlaybookRule) => PlaybookRule,
): PlaybookRule {
  if (indexes.length === 0) return edit(tree);
  const [head, ...rest] = indexes as [number, ...number[]];
  const kids = children(tree);
  if (head < 0 || head >= kids.length) return tree;
  const next = kids.slice();
  next[head] = update(kids[head]!, rest, edit);
  return withChildren(tree, next);
}

export function replaceAt(tree: PlaybookRule, path: string, node: PlaybookRule): PlaybookRule {
  return update(tree, parse(path), () => node);
}

/** Adds a child to the group at `parentPath` (at the end, or at `index`). A leaf or `not` parent is left alone. */
export function insertChild(tree: PlaybookRule, parentPath: string, node: PlaybookRule, index?: number): PlaybookRule {
  return update(tree, parse(parentPath), (parent) => {
    if (parent.op !== 'all' && parent.op !== 'any') return parent;
    const next = parent.children.slice();
    next.splice(index ?? next.length, 0, node);
    return { op: parent.op, children: next };
  });
}

/** Removes the node at `path`; removing the root empties the tree. A `not` left without a child goes too. */
export function removeAt(tree: PlaybookRule, path: string): PlaybookRule {
  const indexes = parse(path);
  if (indexes.length === 0) return emptyRule(tree.op === 'any' ? 'any' : 'all');
  const parentIndexes = indexes.slice(0, -1);
  const parent = nodeAt(tree, join(parentIndexes));
  if (parent?.op === 'not') return removeAt(tree, join(parentIndexes));
  const last = indexes[indexes.length - 1]!;
  return update(tree, parentIndexes, (node) =>
    node.op === 'all' || node.op === 'any'
      ? { op: node.op, children: node.children.filter((_, index) => index !== last) }
      : node,
  );
}

/** Wraps the node in a `not`, or unwraps it when it is one. */
export function toggleNot(tree: PlaybookRule, path: string): PlaybookRule {
  return update(tree, parse(path), (node) => (node.op === 'not' ? node.child : { op: 'not', child: node }));
}

export function setGroupOp(tree: PlaybookRule, path: string, op: GroupOp): PlaybookRule {
  return update(tree, parse(path), (node) =>
    node.op === 'all' || node.op === 'any' ? { op, children: node.children } : node,
  );
}

/** Puts the node inside a new group of its own (so conditions can be added beside it). */
export function wrapInGroup(tree: PlaybookRule, path: string, op: GroupOp): PlaybookRule {
  return update(tree, parse(path), (node) => ({ op, children: [node] }));
}

/** Moves a child within its group by `offset` places; out of range moves are ignored. */
export function moveChild(tree: PlaybookRule, path: string, offset: number): PlaybookRule {
  const indexes = parse(path);
  if (indexes.length === 0) return tree;
  const from = indexes[indexes.length - 1]!;
  return update(tree, indexes.slice(0, -1), (parent) => {
    if (parent.op !== 'all' && parent.op !== 'any') return parent;
    const to = from + offset;
    if (to < 0 || to >= parent.children.length) return parent;
    const next = parent.children.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    return { op: parent.op, children: next };
  });
}

export interface LeafAt {
  path: string;
  condition: FeatureCondition;
  /** Under an odd number of `not`s. */
  negated: boolean;
}

export function leavesOf(tree: PlaybookRule): LeafAt[] {
  const out: LeafAt[] = [];
  const walk = (node: PlaybookRule, indexes: number[], negated: boolean) => {
    if (node.op === 'leaf') out.push({ path: join(indexes), condition: node.leaf, negated });
    else if (node.op === 'not') walk(node.child, [...indexes, 0], !negated);
    else node.children.forEach((child, index) => walk(child, [...indexes, index], negated));
  };
  walk(tree, [], false);
  return out;
}

/** True when the tree holds no condition. */
export const isEmptyRule = (tree: PlaybookRule) => leavesOf(tree).length === 0;

/**
 * Tidies a tree: empty groups below the root and double negations go, and a group holding one child in a group of the
 * same kind is lifted. The root stays a group, so the builder always has somewhere to add a condition.
 */
export function normalizeRule(tree: PlaybookRule, rootOp: GroupOp = 'all'): PlaybookRule {
  const tidy = (node: PlaybookRule): PlaybookRule | null => {
    if (node.op === 'leaf') return node;
    if (node.op === 'not') {
      const child = tidy(node.child);
      if (!child) return null;
      return child.op === 'not' ? child.child : { op: 'not', child };
    }
    const kids = node.children.map(tidy).filter((child): child is PlaybookRule => child !== null);
    if (kids.length === 0) return null;
    const flat = kids.flatMap((child) =>
      child.op === node.op ? (child as { children: PlaybookRule[] }).children : [child],
    );
    return { op: node.op, children: flat };
  };
  const tidied = tidy(tree);
  if (!tidied) return emptyRule(tree.op === 'any' || tree.op === 'all' ? tree.op : rootOp);
  if (tidied.op === 'all' || tidied.op === 'any') return tidied;
  return { op: rootOp, children: [tidied] };
}

/** Maps every leaf of a tree (renames, value fixes); the shape stays. */
export function mapLeaves(tree: PlaybookRule, map: (condition: FeatureCondition, path: string) => FeatureCondition) {
  const walk = (node: PlaybookRule, indexes: number[]): BooleanTree<FeatureCondition> => {
    if (node.op === 'leaf') return { op: 'leaf', leaf: map(node.leaf, join(indexes)) };
    if (node.op === 'not') return { op: 'not', child: walk(node.child, [...indexes, 0]) };
    return { op: node.op, children: node.children.map((child, index) => walk(child, [...indexes, index])) };
  };
  return walk(tree, []);
}
