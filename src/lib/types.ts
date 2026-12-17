/**
 * Utility contracts: storage status, diagnostics log, URL codecs.
 */

import type { UtcMs } from '@/engines/core';

export interface StorageStatus {
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  /** Installed to the Home Screen or as an app (affects Safari eviction). */
  installed: boolean;
  lastBackupAt: UtcMs | null;
  backupDue: boolean;
}

export type DiagnosticsLevel = 'debug' | 'info' | 'warn' | 'error';

/** Local ring buffer (last 1,000 entries); exported only when the user asks. */
export interface DiagnosticsEntry {
  at: UtcMs;
  level: DiagnosticsLevel;
  area: string;
  message: string;
  data: Record<string, unknown> | null;
}

/** Encodes view state into URL search params and back; parse never throws. */
export interface UrlCodec<T> {
  encode(value: T): URLSearchParams;
  decode(params: URLSearchParams): { ok: true; value: T } | { ok: false; errors: string[] };
}
