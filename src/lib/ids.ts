/**
 * Identifiers (Blueprint §7, record conventions): UUID v4 for user records so they can sync later
 * without collisions; composite ids only for derived per-profile records.
 */

import type { ProfileId, Uuid } from '@/engines/core';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** A random UUID v4. Uses `crypto.randomUUID` where available (secure contexts) and falls back to getRandomValues. */
export function newId(): Uuid {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();

  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isUuid(value: unknown): value is Uuid {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** Id of a derived per-profile record, e.g. lesson progress: "profileId:lessonId". */
export function compositeId(profileId: ProfileId, key: string): string {
  return `${profileId}:${key}`;
}

/** Splits a composite id back into its profile and key; null when the id is not composite. */
export function parseCompositeId(id: string): { profileId: ProfileId; key: string } | null {
  const index = id.indexOf(':');
  if (index <= 0 || index === id.length - 1) return null;
  return { profileId: id.slice(0, index), key: id.slice(index + 1) };
}
