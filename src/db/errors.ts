/**
 * Storage errors with a stable code, so the UI can explain what happened and offer the right action.
 */

export const DB_ERROR_CODES = [
  /** IndexedDB is missing or disabled (some private modes, locked-down browsers). */
  'unavailable',
  /** Another tab holds an older version open and blocks the upgrade. */
  'blocked',
  /** The stored database is newer than this app (an older tab or build). */
  'version',
  /** The device or browser quota is full. */
  'quota',
  'not-found',
  /** A unique key or a transaction precondition failed. */
  'constraint',
  /** Data failed validation (imports and backups). */
  'invalid',
  /** The requested operation is not available yet. */
  'unsupported',
  'unknown',
] as const;

export type DbErrorCode = (typeof DB_ERROR_CODES)[number];

export class DbError extends Error {
  readonly code: DbErrorCode;
  override readonly cause: unknown;

  constructor(code: DbErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DbError';
    this.code = code;
    this.cause = cause;
  }
}

const MESSAGES: Record<DbErrorCode, string> = {
  unavailable: 'This browser is not letting the app store data. Private browsing can cause this.',
  blocked: 'Another tab of the academy is using an older version. Close other tabs and try again.',
  version: 'Your data was saved by a newer version of the academy. Reload to update.',
  quota: 'There is no storage space left. Free up space or export a backup and remove old data.',
  'not-found': 'The record was not found.',
  constraint: 'The change conflicts with existing data.',
  invalid: 'The data is not valid.',
  unsupported: 'This operation is not available yet.',
  unknown: 'Something went wrong while saving or loading data.',
};

/** A user-facing explanation for an error code. */
export function dbErrorMessage(code: DbErrorCode): string {
  return MESSAGES[code];
}

/** Maps Dexie and DOMException names to a DbError. */
export function toDbError(error: unknown): DbError {
  if (error instanceof DbError) return error;
  const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
  const message = error instanceof Error ? error.message : String(error);
  const inner =
    typeof error === 'object' && error !== null && 'inner' in error
      ? (error as { inner?: { name?: string } }).inner
      : undefined;
  const names = [name, inner?.name ?? ''];

  if (names.some((n) => n === 'QuotaExceededError')) return new DbError('quota', MESSAGES.quota, error);
  if (names.some((n) => n === 'VersionError')) return new DbError('version', MESSAGES.version, error);
  if (names.some((n) => n === 'BlockedError' || (n === 'DatabaseClosedError' && /blocked/i.test(message)))) {
    return new DbError('blocked', MESSAGES.blocked, error);
  }
  if (names.some((n) => n === 'MissingAPIError' || n === 'InvalidStateError' || n === 'SecurityError')) {
    return new DbError('unavailable', MESSAGES.unavailable, error);
  }
  if (names.some((n) => n === 'ConstraintError')) return new DbError('constraint', MESSAGES.constraint, error);
  if (names.some((n) => n === 'NotFoundError')) return new DbError('not-found', MESSAGES['not-found'], error);
  return new DbError('unknown', message || MESSAGES.unknown, error);
}
