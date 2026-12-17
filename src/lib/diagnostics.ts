/**
 * Local diagnostics (Blueprint §1.7): a ring buffer of the last 1,000 entries, kept in memory and
 * exported only when the user asks. Nothing is ever sent anywhere.
 */

import type { DiagnosticsEntry, DiagnosticsLevel } from './types';

export const DIAGNOSTICS_CAPACITY = 1000;

type Listener = (entry: DiagnosticsEntry) => void;

export interface DiagnosticsLog {
  log(level: DiagnosticsLevel, area: string, message: string, data?: Record<string, unknown> | null): void;
  entries(): DiagnosticsEntry[];
  subscribe(listener: Listener): () => void;
  clear(): void;
  /** JSON document for "Download diagnostics": app version, environment and every entry. */
  export(): string;
}

export function createDiagnosticsLog(capacity = DIAGNOSTICS_CAPACITY, clock: () => number = Date.now): DiagnosticsLog {
  const buffer: (DiagnosticsEntry | undefined)[] = new Array<DiagnosticsEntry | undefined>(capacity);
  let next = 0;
  let size = 0;
  const listeners = new Set<Listener>();

  const entries = (): DiagnosticsEntry[] => {
    const start = size < capacity ? 0 : next;
    const result: DiagnosticsEntry[] = [];
    for (let i = 0; i < size; i += 1) {
      const entry = buffer[(start + i) % capacity];
      if (entry) result.push(entry);
    }
    return result;
  };

  return {
    log(level, area, message, data = null) {
      const entry: DiagnosticsEntry = { at: clock(), level, area, message, data };
      buffer[next] = entry;
      next = (next + 1) % capacity;
      size = Math.min(size + 1, capacity);
      if (process.env.NODE_ENV === 'development') {
        if (level === 'error') console.error(`[${area}] ${message}`, data ?? '');
        else if (level === 'warn') console.warn(`[${area}] ${message}`, data ?? '');
      }
      for (const listener of listeners) listener(entry);
    },
    entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    clear() {
      buffer.fill(undefined);
      next = 0;
      size = 0;
    },
    export() {
      const environment =
        typeof navigator === 'undefined'
          ? null
          : { userAgent: navigator.userAgent, language: navigator.language, online: navigator.onLine };
      return JSON.stringify(
        {
          app: 'institutional-liquidity-academy',
          version: process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev',
          exportedAt: new Date(clock()).toISOString(),
          environment,
          entries: entries(),
        },
        null,
        2,
      );
    },
  };
}

export const diagnostics: DiagnosticsLog = createDiagnosticsLog();

export interface Logger {
  debug(message: string, data?: Record<string, unknown>): void;
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
}

/** A logger bound to one area, e.g. `logger('db')`. */
export function logger(area: string, target: DiagnosticsLog = diagnostics): Logger {
  return {
    debug: (message, data) => target.log('debug', area, message, data ?? null),
    info: (message, data) => target.log('info', area, message, data ?? null),
    warn: (message, data) => target.log('warn', area, message, data ?? null),
    error: (message, data) => target.log('error', area, message, data ?? null),
  };
}
