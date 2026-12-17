'use client';

import { useEffect, useRef } from 'react';

/**
 * Keeps a page's filter state in its URL query, so the back button and a shared link bring the filters back.
 *
 * The static HTML renders the unfiltered page, so the query is read once after mount (`restore`) rather than during
 * rendering; from then on every change of `values` is written with `replaceState`, which adds no history entries.
 * Empty values are left out of the URL. Parameters the hook does not own are kept.
 */
export function useQuerySync(values: Record<string, string>, restore: (params: URLSearchParams) => void): void {
  const restored = useRef(false);
  const restoreRef = useRef(restore);
  const key = JSON.stringify(values);

  useEffect(() => {
    restoreRef.current = restore;
  });

  useEffect(() => {
    if (!restored.current) {
      // First run: read the query. Restored values re-render the page and come back here to be written.
      restored.current = true;
      restoreRef.current(new URLSearchParams(window.location.search));
      return;
    }
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries(JSON.parse(key) as Record<string, string>)) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [key]);
}

/** A comma-separated list from the query, keeping only allowed values. */
export function queryList<T extends string>(params: URLSearchParams, name: string, allowed: readonly T[]): T[] {
  const raw = params.get(name);
  if (!raw) return [];
  const wanted = new Set(raw.split(','));
  return allowed.filter((value) => wanted.has(value));
}
