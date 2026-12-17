/**
 * Typed in-app event bus (Blueprint §6.5). Events are in-tab only; their side effects are database
 * writes, so other tabs see the results through live queries. A failing listener never stops the others.
 */

import type { AppEvent, AppEventMap, AppEventName, EventBus } from './events';
import { logger } from './diagnostics';

const log = logger('events');

type Handler = (event: AppEvent) => void;

export function createEventBus(clock: () => number = Date.now): EventBus {
  const handlers = new Map<AppEventName, Set<Handler>>();

  return {
    emit<K extends AppEventName>(name: K, payload: AppEventMap[K]) {
      const event: AppEvent<K> = { name, payload, at: clock() };
      const listeners = handlers.get(name);
      if (!listeners) return;
      for (const handler of [...listeners]) {
        try {
          handler(event);
        } catch (error) {
          log.error(`listener for ${name} failed`, { error: error instanceof Error ? error.message : String(error) });
        }
      }
    },
    on<K extends AppEventName>(name: K, handler: (event: AppEvent<K>) => void) {
      let listeners = handlers.get(name);
      if (!listeners) {
        listeners = new Set();
        handlers.set(name, listeners);
      }
      const wrapped = handler as Handler;
      listeners.add(wrapped);
      return () => {
        listeners.delete(wrapped);
      };
    },
  };
}

/** The application's single bus. */
export const appEvents: EventBus = createEventBus();
