/** Journal entries: newest first, filtered with the statistics engine's TradeFilter, keyset-paginated. */

import type { ProfileId, SimSessionId } from '@/engines/core';
import type { TradeFilter } from '@/engines/statistics';
import { decodeCursor, encodeCursor, isAfterCursorDesc, type KeysetCursor } from '../pagination';
import type { JournalEntryRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { DbError } from '../errors';
import { stampDelete, stampWrite } from '../record-meta';
import { createStampedCrud, guard, liveOnly, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { JournalRepository, PageRequest } from './types';

/** The message of the conflict `saveWithAttachments` reports. */
export const JOURNAL_CONFLICT = 'The entry was changed or deleted in another tab or window.';

/** A filter that matches every entry. */
export const EMPTY_TRADE_FILTER: TradeFilter = {
  from: null,
  to: null,
  kinds: [],
  instruments: [],
  playbookIds: [],
  sessions: [],
  classifications: [],
  conditions: [],
  directions: [],
  tags: [],
  mistakes: [],
  text: null,
};

function anyOf<T>(wanted: readonly T[], values: readonly T[]): boolean {
  return wanted.length === 0 || values.some((value) => wanted.includes(value));
}

/**
 * Whether a live entry passes every set field of the filter (empty lists match everything). Sessions match the session
 * chosen on the entry; the journal pages match with the journal engine's filter, which also reads the clock's session.
 * Kept free of the engine so the repositories, which every page loads, stay small.
 */
export function matchesTradeFilter(entry: JournalEntryRecord, filter: TradeFilter): boolean {
  if (entry.deletedAt !== null) return false;
  if (filter.from !== null && entry.openedAt < filter.from) return false;
  if (filter.to !== null && entry.openedAt > filter.to) return false;
  if (filter.kinds.length > 0 && !filter.kinds.includes(entry.kind)) return false;
  if (filter.instruments.length > 0 && !filter.instruments.includes(entry.instrument)) return false;
  if (filter.playbookIds.length > 0 && (entry.playbookId === null || !filter.playbookIds.includes(entry.playbookId)))
    return false;
  if (
    filter.sessions.length > 0 &&
    (entry.context.session === null || !filter.sessions.includes(entry.context.session))
  )
    return false;
  if (
    filter.classifications.length > 0 &&
    (entry.classification === null || !filter.classifications.includes(entry.classification))
  )
    return false;
  if (!anyOf(filter.conditions, entry.context.conditions)) return false;
  if (filter.directions.length > 0 && !filter.directions.includes(entry.direction)) return false;
  if (!anyOf(filter.tags, entry.tags)) return false;
  if (!anyOf(filter.mistakes, entry.mistakes)) return false;
  const needle = filter.text?.trim().toLowerCase();
  if (needle) {
    const haystack = [entry.instrument, entry.notes, entry.review.notes, entry.review.lessonsLearned, ...entry.tags]
      .join('\n')
      .toLowerCase();
    if (!needle.split(/\s+/).every((word) => haystack.includes(word))) return false;
  }
  return true;
}

function newestFirst(db: IlaDatabase, profileId: ProfileId, filter: TradeFilter, cursor: KeysetCursor | null) {
  const lower = filter.from ?? MIN_KEY;
  const upper = cursor ? Math.min(cursor.key, filter.to ?? Number.MAX_SAFE_INTEGER) : (filter.to ?? MAX_KEY);
  return db.journalEntries
    .where('[profileId+openedAt]')
    .between([profileId, lower], [profileId, upper], true, true)
    .reverse()
    .filter((entry) => matchesTradeFilter(entry, filter) && isAfterCursorDesc(entry.openedAt, entry.id, cursor));
}

export function createJournalRepository(db: IlaDatabase, clock: Clock): JournalRepository {
  const crud = createStampedCrud(db.journalEntries, clock);
  const mirrored = (entry: JournalEntryRecord): JournalEntryRecord => ({
    ...entry,
    classification: entry.context.triggerClassification,
  });
  return {
    ...crud,
    // The classification index mirrors the trigger in the entry's context, so it can never drift.
    put: (entry) => crud.put(mirrored(entry)),
    bulkPut: (entries) => crud.bulkPut(entries.map(mirrored)),
    list: (profileId: ProfileId, filter: TradeFilter, page: PageRequest) =>
      guard(async () => {
        const cursor = decodeCursor(page.cursor);
        const candidates = await newestFirst(db, profileId, filter, cursor)
          .limit(page.limit + 1)
          .toArray();
        const items = candidates.slice(0, page.limit);
        const last = items[items.length - 1];
        return {
          items,
          nextCursor: candidates.length > page.limit && last ? encodeCursor({ key: last.openedAt, id: last.id }) : null,
          total: null,
        };
      }),
    count: (profileId: ProfileId, filter: TradeFilter) => guard(() => newestFirst(db, profileId, filter, null).count()),
    listAll: (profileId: ProfileId) =>
      guard(async () =>
        liveOnly(
          await db.journalEntries
            .where('[profileId+openedAt]')
            .between([profileId, MIN_KEY], [profileId, MAX_KEY])
            .reverse()
            .toArray(),
        ),
      ),
    findBySimTrade: (profileId: ProfileId, sessionId: SimSessionId, tradeId: string) =>
      guard(() =>
        db.journalEntries
          .where('[profileId+openedAt]')
          .between([profileId, MIN_KEY], [profileId, MAX_KEY])
          .filter(
            (entry) =>
              entry.deletedAt === null &&
              entry.source.type === 'simulator' &&
              entry.source.simSessionId === sessionId &&
              entry.source.tradeId === tradeId,
          )
          .first(),
      ),
    saveWithAttachments: (entry, changes, expectedRev) =>
      guard(() =>
        db.transaction('rw', db.journalEntries, db.attachments, async () => {
          const existing = await db.journalEntries.get(entry.id);
          const moved =
            expectedRev === null
              ? existing !== undefined
              : existing?.rev !== expectedRev || existing.deletedAt !== null;
          if (moved) throw new DbError('constraint', JOURNAL_CONFLICT);
          await db.journalEntries.put(stampWrite(mirrored(entry), existing, clock()));
          if (changes.remove.length > 0) await db.attachments.bulkDelete(changes.remove);
          if (changes.add.length > 0) await db.attachments.bulkAdd(changes.add);
          for (const [id, caption] of Object.entries(changes.captions)) await db.attachments.update(id, { caption });
          return entry.id;
        }),
      ),
    bySimSession: (profileId: ProfileId, sessionId: SimSessionId) =>
      guard(() =>
        db.journalEntries
          .where('[profileId+openedAt]')
          .between([profileId, MIN_KEY], [profileId, MAX_KEY])
          .filter(
            (entry) =>
              entry.deletedAt === null && entry.source.type === 'simulator' && entry.source.simSessionId === sessionId,
          )
          .toArray(),
      ),
    removeWithAttachments: (id) =>
      guard(() =>
        db.transaction('rw', db.journalEntries, db.attachments, async () => {
          const existing = await db.journalEntries.get(id);
          if (existing?.deletedAt !== null) return;
          await db.journalEntries.put(stampDelete({ ...existing, attachmentIds: [] }, clock()));
          await db.attachments.where('[ownerType+ownerId]').equals(['journal-entry', id]).delete();
        }),
      ),
  };
}
