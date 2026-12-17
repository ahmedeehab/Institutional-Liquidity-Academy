/**
 * Keyset pagination: the cursor is the last item's sort key, so pages stay correct while records
 * are added or removed, and no page skips with offset scans.
 */

export interface KeysetCursor {
  /** Sort value of the last item on the previous page (e.g. openedAt). */
  key: number;
  /** Id of that item, to break ties between equal sort values. */
  id: string;
}

export function encodeCursor(cursor: KeysetCursor): string {
  return `${cursor.key}~${cursor.id}`;
}

export function decodeCursor(value: string | null): KeysetCursor | null {
  if (!value) return null;
  const separator = value.indexOf('~');
  if (separator <= 0) return null;
  const key = Number(value.slice(0, separator));
  const id = value.slice(separator + 1);
  return Number.isFinite(key) && id ? { key, id } : null;
}

/**
 * Whether an item comes after the cursor in descending (newest first) order:
 * smaller key, or the same key and a smaller id.
 */
export function isAfterCursorDesc(key: number, id: string, cursor: KeysetCursor | null): boolean {
  if (!cursor) return true;
  return key < cursor.key || (key === cursor.key && id < cursor.id);
}
