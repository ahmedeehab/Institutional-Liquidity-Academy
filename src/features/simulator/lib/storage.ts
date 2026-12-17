/**
 * Where sessions live: the active profile's database, or (with no profile) this tab's memory, where a session lasts
 * until the page reloads. A session is a header record plus its append-only event log; the header carries a
 * snapshot of the state, so a session resumes from the snapshot and the events after it.
 */

import { getRepositories } from '@/db/client';
import { DbError } from '@/db/errors';
import type { SimEventRecord, SimSessionRecord } from '@/db/records';
import type { SimSessionPatch } from '@/db/repositories/types';
import type { ProfileId, SimSessionId } from '@/engines/core';
import type { SimEventEnvelope, SimSessionConfig } from '@/engines/execution/events';
import { newId } from '@/lib/ids';

export interface StoredSession {
  record: SimSessionRecord;
  /** Events after the record's snapshot (all of them when it has none). */
  events: SimEventEnvelope[];
}

/** The stored log has moved past what this page knows: the session was played on in another tab or window. */
export class SessionConflictError extends Error {
  constructor() {
    super('The session was saved from another tab or window.');
    this.name = 'SessionConflictError';
  }
}

export interface SessionStorage {
  /** True when sessions survive a reload. */
  durable: boolean;
  create(config: SimSessionConfig): Promise<SimSessionId>;
  load(id: SimSessionId): Promise<StoredSession | null>;
  /**
   * Appends events with the header they lead to (snapshot, status, result) as one write. Rejects with
   * `SessionConflictError` when the first event does not follow the stored log.
   */
  save(events: SimEventEnvelope[], patch: SimSessionPatch): Promise<void>;
  /** Changes header fields only (the debrief's result). */
  update(id: SimSessionId, patch: SimSessionPatch): Promise<void>;
  list(limit?: number): Promise<SimSessionRecord[]>;
  remove(id: SimSessionId): Promise<void>;
}

function newRecord(profileId: ProfileId, config: SimSessionConfig, now: number): SimSessionRecord {
  return {
    id: newId(),
    profileId,
    mode: config.mode,
    name: config.name,
    config,
    status: 'running',
    lastSeq: 0,
    snapshot: null,
    result: null,
    endedAt: null,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
}

function startEvent(record: SimSessionRecord, now: number): SimEventRecord {
  return {
    id: newId(),
    sessionId: record.id,
    seq: 1,
    cursorTime: 0,
    recordedAt: now,
    event: { type: 'session-started', config: record.config },
  };
}

export function databaseStorage(profileId: ProfileId): SessionStorage {
  const repository = () => getRepositories().simulator;
  return {
    durable: true,
    async create(config) {
      const now = Date.now();
      const record = newRecord(profileId, config, now);
      await repository().put(record);
      await repository().appendEvents([startEvent(record, now)]);
      return record.id;
    },
    async load(id) {
      const record = await repository().get(id);
      if (record?.profileId !== profileId) return null;
      const events = await repository().eventsAfter(id, record.snapshot?.seq ?? 0);
      return { record, events };
    },
    async save(events, patch) {
      try {
        await repository().appendEvents(events, patch);
      } catch (error) {
        throw error instanceof DbError && error.code === 'constraint' ? new SessionConflictError() : error;
      }
    },
    update: (id, patch) => repository().update(id, patch),
    async list(limit = 50) {
      const page = await repository().list(profileId, { limit, cursor: null });
      return page.items;
    },
    remove: (id) => repository().remove(id),
  };
}

const memory = new Map<SimSessionId, { record: SimSessionRecord; events: SimEventEnvelope[] }>();

/** Sessions kept in this tab only (no profile is active). */
export function memoryStorage(): SessionStorage {
  return {
    durable: false,
    create(config) {
      const now = Date.now();
      const record = newRecord('guest', config, now);
      record.lastSeq = 1;
      memory.set(record.id, { record, events: [startEvent(record, now)] });
      return Promise.resolve(record.id);
    },
    load(id) {
      const entry = memory.get(id);
      if (!entry) return Promise.resolve(null);
      const after = entry.record.snapshot?.seq ?? 0;
      return Promise.resolve({
        record: structuredClone(entry.record),
        events: entry.events.filter((event) => event.seq > after),
      });
    },
    save(events, patch) {
      const first = events[0];
      if (!first) return Promise.resolve();
      const entry = memory.get(first.sessionId);
      if (!entry) return Promise.reject(new Error('The session is no longer in memory.'));
      if (
        events.some(
          (event, index) => event.sessionId !== first.sessionId || event.seq !== entry.record.lastSeq + 1 + index,
        )
      )
        return Promise.reject(new SessionConflictError());
      entry.events.push(...events);
      entry.record = {
        ...entry.record,
        ...structuredClone(patch),
        lastSeq: entry.record.lastSeq + events.length,
        updatedAt: Date.now(),
      };
      return Promise.resolve();
    },
    update(id, patch) {
      const entry = memory.get(id);
      if (entry) entry.record = { ...entry.record, ...structuredClone(patch), updatedAt: Date.now() };
      return Promise.resolve();
    },
    list(limit = 50) {
      return Promise.resolve(
        [...memory.values()]
          .map((entry) => entry.record)
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, limit),
      );
    },
    remove(id) {
      memory.delete(id);
      return Promise.resolve();
    },
  };
}

/** The storage for the profile state: the profile's database when one is active, else memory. */
export function sessionStorageFor(profileId: ProfileId | null): SessionStorage {
  return profileId ? databaseStorage(profileId) : memoryStorage();
}
