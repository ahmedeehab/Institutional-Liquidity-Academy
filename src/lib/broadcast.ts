/**
 * Cross-tab messages (Blueprint §1.2). Dexie live queries already propagate data changes;
 * this channel carries the rest: profile switches and service-worker updates.
 */

import type { ProfileId } from '@/engines/core';
import { BROADCAST_CHANNEL } from './storage-keys';

export type BroadcastMessage =
  | { type: 'profile.switched'; profileId: ProfileId }
  | { type: 'profile.updated'; profileId: ProfileId }
  | { type: 'sw.update-ready' }
  | { type: 'data.reset' };

export interface Broadcast {
  post(message: BroadcastMessage): void;
  subscribe(listener: (message: BroadcastMessage) => void): () => void;
  close(): void;
}

const noop = () => undefined;
const NOOP_BROADCAST: Broadcast = { post: noop, subscribe: () => noop, close: noop };

function isMessage(value: unknown): value is BroadcastMessage {
  return typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';
}

export function createBroadcast(name: string = BROADCAST_CHANNEL): Broadcast {
  if (typeof BroadcastChannel === 'undefined') return NOOP_BROADCAST;
  const channel = new BroadcastChannel(name);
  const listeners = new Set<(message: BroadcastMessage) => void>();
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (!isMessage(event.data)) return;
    for (const listener of listeners) listener(event.data);
  };
  return {
    post(message) {
      channel.postMessage(message);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close() {
      listeners.clear();
      channel.close();
    },
  };
}

let shared: Broadcast | null = null;

/** The app-wide channel, created on first use in the browser. */
export function appBroadcast(): Broadcast {
  if (typeof window === 'undefined') return NOOP_BROADCAST;
  shared ??= createBroadcast();
  return shared;
}
