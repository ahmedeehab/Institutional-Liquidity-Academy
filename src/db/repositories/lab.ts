/** Learning Lab runs. */

import type { ProfileId } from '@/engines/core';
import type { LabId } from '@/engines/lab';
import { DbError } from '../errors';
import { decodeCursor, encodeCursor, isAfterCursorDesc } from '../pagination';
import type { LabRunRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { createPlainCrud, guard, MAX_KEY, MIN_KEY } from './shared';
import type { LabRunRepository, PageRequest } from './types';

const newestFirst = (a: LabRunRecord, b: LabRunRecord) =>
  (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt) || b.id.localeCompare(a.id);

export function createLabRunRepository(db: IlaDatabase): LabRunRepository {
  return {
    ...createPlainCrud(db.labRuns),
    recent: (profileId: ProfileId, page: PageRequest) =>
      guard(async () => {
        const cursor = decodeCursor(page.cursor);
        const upper = cursor ? cursor.key : MAX_KEY;
        const candidates = await db.labRuns
          .where('[profileId+finishedAt]')
          .between([profileId, MIN_KEY], [profileId, upper], true, true)
          .reverse()
          .filter((run) => isAfterCursorDesc(run.finishedAt ?? 0, run.id, cursor))
          .limit(page.limit + 1)
          .toArray();
        const items = candidates.slice(0, page.limit);
        const last: LabRunRecord | undefined = items[items.length - 1];
        const nextCursor =
          candidates.length > page.limit && last ? encodeCursor({ key: last.finishedAt ?? 0, id: last.id }) : null;
        return { items, nextCursor, total: null };
      }),
    unfinished: (profileId: ProfileId) =>
      guard(async () =>
        (await db.labRuns.where('[profileId+status]').equals([profileId, 'in-progress']).toArray()).sort(newestFirst),
      ),
    all: (profileId: ProfileId) =>
      guard(async () =>
        (await db.labRuns.where('[profileId+lab]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray()).sort(
          (a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id),
        ),
      ),
    byLab: (profileId: ProfileId, lab: LabId) =>
      guard(async () =>
        (await db.labRuns.where('[profileId+lab]').equals([profileId, lab]).toArray())
          .filter((run) => run.status === 'finished')
          .sort(newestFirst),
      ),
    saveRound: (run: LabRunRecord, roundsBefore: number) =>
      guard(async () => {
        await db.transaction('rw', db.labRuns, async () => {
          const stored = await db.labRuns.get(run.id);
          if ((stored?.rounds.length ?? 0) !== roundsBefore)
            throw new DbError('constraint', `Lab run ${run.id} has moved on in another tab`);
          await db.labRuns.put(run);
        });
      }),
  };
}
