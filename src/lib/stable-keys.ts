/**
 * React keys for items that carry no id of their own (a playbook's targets, rule nodes, examples): each object gets
 * a key the first time it is shown, and an edit that rebuilds an item in place hands its key to the new object, so a
 * field being typed in stays mounted. Items that move or survive a removal keep their objects, and so their keys.
 */

const keys = new WeakMap<object, string>();
let issued = 0;

/** The item's key, issued on first use. */
export function stableKey(item: object): string {
  let key = keys.get(item);
  if (key === undefined) {
    issued += 1;
    key = `k${issued.toString(36)}`;
    keys.set(item, key);
  }
  return key;
}

/**
 * Before showing `next` in place of `previous`: each new object takes the key of the object it replaced at the same
 * place, unless that key is still in use among the new items (the old object moved rather than being replaced).
 */
export function carryKeys(previous: readonly object[], next: readonly object[]): void {
  const used = new Set<string>();
  for (const item of next) {
    const key = keys.get(item);
    if (key !== undefined) used.add(key);
  }
  next.forEach((item, position) => {
    if (keys.has(item)) return;
    const before = previous[position];
    const key = before === undefined ? undefined : keys.get(before);
    if (key !== undefined && !used.has(key)) {
      keys.set(item, key);
      used.add(key);
    }
  });
}

/** `carryKeys` through a tree, level by level (`children` lists a node's children). */
export function carryTreeKeys<T extends object>(previous: T, next: T, children: (node: T) => readonly T[]): void {
  if (previous === next) return;
  if (!keys.has(next)) {
    const key = keys.get(previous);
    if (key !== undefined) keys.set(next, key);
  }
  carryChildren(previous, next, children);
}

function carryChildren<T extends object>(previous: T, next: T, children: (node: T) => readonly T[]): void {
  const before = children(previous);
  const after = children(next);
  carryKeys(before, after);
  const shared = Math.min(before.length, after.length);
  for (let position = 0; position < shared; position++) {
    const old = before[position]!;
    const fresh = after[position]!;
    if (old !== fresh) carryChildren(old, fresh, children);
  }
}
