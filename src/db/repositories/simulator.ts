/** Simulator sessions (headers) and their append-only event logs (Blueprint §6.6). */

import type { ProfileId, SimSessionId } from '@/engines/core';
import { DbError } from '../errors';
import { decodeCursor, encodeCursor, isAfterCursorDesc } from '../pagination';
import { stampDelete, stampWrite } from '../record-meta';
import type { IlaDatabase } from '../schema';
import { createStampedCrud, guard, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { PageRequest, SimSessionPatch, SimulatorRepository } from './types';

export function createSimulatorRepository(db: IlaDatabase, clock: Clock): SimulatorRepository {
  return {
    ...createStampedCrud(db.simSessions, clock),
    list: (profileId: ProfileId, page: PageRequest) =>
      guard(async () => {
        const cursor = decodeCursor(page.cursor);
        const upper = cursor ? cursor.key : MAX_KEY;
        const candidates = await db.simSessions
          .where('[profileId+createdAt]')
          .between([profileId, MIN_KEY], [profileId, upper], true, true)
          .reverse()
          .filter((session) => session.deletedAt === null && isAfterCursorDesc(session.createdAt, session.id, cursor))
          .limit(page.limit + 1)
          .toArray();
        const items = candidates.slice(0, page.limit);
        const last = items[items.length - 1];
        return {
          items,
          nextCursor:
            candidates.length > page.limit && last ? encodeCursor({ key: last.createdAt, id: last.id }) : null,
          total: null,
        };
      }),
    all: (profileId: ProfileId) =>
      guard(() =>
        db.simSessions
          .where('[profileId+createdAt]')
          .between([profileId, MIN_KEY], [profileId, MAX_KEY])
          .filter((session) => session.deletedAt === null)
          .toArray(),
      ),
    /** Appends events and advances each session's lastSeq in one transaction; sequence gaps are rejected. */
    appendEvents: (events, patch) =>
      guard(async () => {
        if (events.length === 0) return;
        await db.transaction('rw', db.simSessions, db.simEvents, async () => {
          const bySession = new Map<SimSessionId, typeof events>();
          for (const event of events) {
            const list = bySession.get(event.sessionId) ?? [];
            list.push(event);
            bySession.set(event.sessionId, list);
          }
          if (patch && bySession.size > 1)
            throw new DbError('invalid', 'A header patch goes with one session’s events');
          for (const [sessionId, list] of bySession) {
            const session = await db.simSessions.get(sessionId);
            if (!session) throw new DbError('not-found', `Simulator session ${sessionId} not found`);
            const sorted = [...list].sort((a, b) => a.seq - b.seq);
            let expected = session.lastSeq + 1;
            for (const event of sorted) {
              if (event.seq !== expected) {
                throw new DbError(
                  'constraint',
                  `Event ${event.seq} does not follow ${expected - 1} in session ${sessionId}`,
                );
              }
              expected += 1;
            }
            await db.simEvents.bulkAdd(sorted);
            await db.simSessions.put(stampWrite({ ...session, ...patch, lastSeq: expected - 1 }, session, clock()));
          }
        });
      }),
    eventsAfter: (sessionId: SimSessionId, seq: number) =>
      guard(() =>
        db.simEvents.where('[sessionId+seq]').between([sessionId, seq], [sessionId, MAX_KEY], false, true).toArray(),
      ),
    update: (sessionId: SimSessionId, patch: SimSessionPatch) =>
      guard(async () => {
        await db.transaction('rw', db.simSessions, async () => {
          const session = await db.simSessions.get(sessionId);
          if (session?.deletedAt !== null) throw new DbError('not-found', `Simulator session ${sessionId} not found`);
          await db.simSessions.put(stampWrite({ ...session, ...patch, lastSeq: session.lastSeq }, session, clock()));
        });
      }),
    remove: (sessionId: SimSessionId) =>
      guard(async () => {
        await db.transaction('rw', db.simSessions, db.simEvents, async () => {
          const session = await db.simSessions.get(sessionId);
          await db.simEvents.where('[sessionId+seq]').between([sessionId, MIN_KEY], [sessionId, MAX_KEY]).delete();
          if (session?.deletedAt === null) await db.simSessions.put(stampDelete(session, clock()));
        });
      }),
  };
}
