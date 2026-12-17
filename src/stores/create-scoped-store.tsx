'use client';

/**
 * Per-instance stores (Blueprint §6.3): anything that can appear twice on screen (a chart workspace,
 * a quiz, a review session) gets its own store through a context provider instead of a global.
 */

import { createContext, use, useState, type ReactNode } from 'react';
import { createStore, useStore, type StateCreator, type StoreApi } from 'zustand';

export interface ScopedStore<T, P> {
  Provider: (props: { initial: P; children: ReactNode }) => ReactNode;
  /** Selects from the nearest provider's store; throws outside a provider. */
  useScopedStore: <U>(selector: (state: T) => U) => U;
  /** The raw store API, for imperative subscriptions (e.g. driving a chart without re-renders). */
  useScopedStoreApi: () => StoreApi<T>;
}

export function createScopedStore<T, P>(name: string, init: (initial: P) => StateCreator<T>): ScopedStore<T, P> {
  const Context = createContext<StoreApi<T> | null>(null);

  function Provider({ initial, children }: { initial: P; children: ReactNode }) {
    const [store] = useState(() => createStore<T>()(init(initial)));
    return <Context value={store}>{children}</Context>;
  }

  function useScopedStoreApi(): StoreApi<T> {
    const store = use(Context);
    if (!store) throw new Error(`${name} store used outside its provider`);
    return store;
  }

  function useScopedStore<U>(selector: (state: T) => U): U {
    return useStore(useScopedStoreApi(), selector);
  }

  return { Provider, useScopedStore, useScopedStoreApi };
}
