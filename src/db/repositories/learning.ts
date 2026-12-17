/** Learning records: progress events, mastery, lesson progress, quiz attempts, achievements and active time. */

import type { ConceptId, LessonId, ProfileId, UtcMs } from '@/engines/core';
import { compositeId } from '@/lib/ids';
import { decodeCursor, encodeCursor, isAfterCursorDesc } from '../pagination';
import type { AchievementRecord, ActivityDayRecord, QuizAttemptRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { createPlainCrud, guard, MAX_KEY, MIN_KEY } from './shared';
import type {
  AchievementRepository,
  ActivityRepository,
  LessonProgressRepository,
  MasteryRepository,
  PageRequest,
  ProgressRepository,
  QuizRepository,
} from './types';

export function createProgressRepository(db: IlaDatabase): ProgressRepository {
  return {
    append: (event) =>
      guard(async () => {
        await db.progressEvents.add(event);
      }),
    listSince: (profileId: ProfileId, since: UtcMs) =>
      guard(() =>
        db.progressEvents
          .where('[profileId+at]')
          .between([profileId, since], [profileId, MAX_KEY], true, true)
          .toArray(),
      ),
    byConcept: (profileId: ProfileId, conceptId: ConceptId) =>
      guard(async () => {
        const events = await db.progressEvents.where('conceptIds').equals(conceptId).toArray();
        return events.filter((event) => event.profileId === profileId).sort((a, b) => a.at - b.at);
      }),
    lastOf: (profileId, objectType, objectId) =>
      guard(async () => {
        const events = await db.progressEvents
          .where('[profileId+objectType+objectId]')
          .equals([profileId, objectType, objectId])
          .toArray();
        let last: (typeof events)[number] | undefined;
        for (const event of events) if (!last || event.at > last.at) last = event;
        return last;
      }),
  };
}

export function createMasteryRepository(db: IlaDatabase): MasteryRepository {
  return {
    get: (profileId, conceptId) => guard(() => db.mastery.get(compositeId(profileId, conceptId))),
    all: (profileId) =>
      guard(() =>
        db.mastery.where('[profileId+updatedAt]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray(),
      ),
    putMany: (records) =>
      guard(async () => {
        if (records.length > 0) await db.mastery.bulkPut(records);
      }),
  };
}

export function createLessonProgressRepository(db: IlaDatabase): LessonProgressRepository {
  return {
    get: (profileId: ProfileId, lessonId: LessonId) =>
      guard(() => db.lessonProgress.get(compositeId(profileId, lessonId))),
    put: (record) =>
      guard(async () => {
        await db.lessonProgress.put(record);
      }),
    byTrack: (profileId, trackId) =>
      guard(() => db.lessonProgress.where('[profileId+trackId]').equals([profileId, trackId]).toArray()),
  };
}

export function createQuizRepository(db: IlaDatabase): QuizRepository {
  return {
    ...createPlainCrud(db.quizAttempts),
    recent: (profileId: ProfileId, page: PageRequest) =>
      guard(async () => {
        const cursor = decodeCursor(page.cursor);
        const upper = cursor ? cursor.key : MAX_KEY;
        const candidates = await db.quizAttempts
          .where('[profileId+finishedAt]')
          .between([profileId, MIN_KEY], [profileId, upper], true, true)
          .reverse()
          .filter((attempt) => isAfterCursorDesc(attempt.finishedAt ?? 0, attempt.id, cursor))
          .limit(page.limit + 1)
          .toArray();
        const items = candidates.slice(0, page.limit);
        const last: QuizAttemptRecord | undefined = items[items.length - 1];
        const nextCursor =
          candidates.length > page.limit && last ? encodeCursor({ key: last.finishedAt ?? 0, id: last.id }) : null;
        return { items, nextCursor, total: null };
      }),
    all: (profileId: ProfileId) =>
      guard(async () => {
        // Neither index lists every attempt (an unfinished attempt has no finishedAt; an ad hoc quiz, no quizId), so
        // both are read and merged.
        const [byQuiz, byFinish] = await Promise.all([
          db.quizAttempts.where('[profileId+quizId]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray(),
          db.quizAttempts.where('[profileId+finishedAt]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray(),
        ]);
        const byId = new Map<string, QuizAttemptRecord>();
        for (const attempt of [...byQuiz, ...byFinish]) byId.set(attempt.id, attempt);
        return [...byId.values()].sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id));
      }),
    stats: (profileId, questionKeys) =>
      guard(async () => {
        const records = await db.questionStats.bulkGet(questionKeys.map((key) => compositeId(profileId, key)));
        return records.filter((record) => record !== undefined);
      }),
    putStats: (records) =>
      guard(async () => {
        if (records.length > 0) await db.questionStats.bulkPut(records);
      }),
  };
}

export function createAchievementRepository(db: IlaDatabase): AchievementRepository {
  return {
    list: (profileId) =>
      guard(() =>
        db.achievements.where('[profileId+unlockedAt]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray(),
      ),
    /** Idempotent: the first unlock time is kept. */
    unlock: (record) =>
      guard(async () => {
        await db.transaction('rw', db.achievements, async () => {
          if (!(await db.achievements.get(record.id))) await db.achievements.add(record);
        });
      }),
    unlockMany: (records) =>
      guard(() =>
        db.transaction('rw', db.achievements, async () => {
          if (records.length === 0) return [];
          const existing = await db.achievements.bulkGet(records.map((record) => record.id));
          const fresh: AchievementRecord[] = [];
          const seen = new Set<string>();
          records.forEach((record, index) => {
            if (existing[index] || seen.has(record.id)) return;
            seen.add(record.id);
            fresh.push(record);
          });
          if (fresh.length > 0) await db.achievements.bulkAdd(fresh);
          return fresh;
        }),
      ),
  };
}

export function createActivityRepository(db: IlaDatabase): ActivityRepository {
  return {
    get: (profileId, day) => guard(() => db.activity.get(compositeId(profileId, day))),
    range: (profileId, from, to) =>
      guard(() =>
        db.activity.where('[profileId+day]').between([profileId, from], [profileId, to], true, true).toArray(),
      ),
    all: (profileId) =>
      guard(() => db.activity.where('[profileId+day]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray()),
    add: ({ profileId, day, byArea, goalMinutes, at, since = at }) =>
      guard(() =>
        db.transaction('rw', db.activity, async () => {
          const id = compositeId(profileId, day);
          const current = await db.activity.get(id);
          const merged: ActivityDayRecord['byArea'] = { ...current?.byArea };
          let added = 0;
          for (const [area, ms] of Object.entries(byArea) as [keyof typeof merged, number | undefined][]) {
            if (!ms || ms <= 0 || !Number.isFinite(ms)) continue;
            merged[area] = (merged[area] ?? 0) + ms;
            added += ms;
          }
          const record: ActivityDayRecord = {
            id,
            profileId,
            day,
            activeMs: (current?.activeMs ?? 0) + added,
            byArea: merged,
            goalMinutes,
            firstAt: current ? Math.min(current.firstAt, since) : since,
            lastAt: current ? Math.max(current.lastAt, at) : at,
            updatedAt: at,
          };
          await db.activity.put(record);
          return record;
        }),
      ),
  };
}
