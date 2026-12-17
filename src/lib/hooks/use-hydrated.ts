'use client';

import { useSyncExternalStore } from 'react';

const noop = () => undefined;
const subscribe = () => noop;

/** False during server rendering and hydration, true afterwards. Use to defer browser-only UI. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
