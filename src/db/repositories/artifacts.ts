/**
 * Artifacts (Phase 14): light artifact records for the library, one revision row per generated document, and the
 * export log. A save writes the record and its new revision in one transaction; the newest 25 revisions are kept.
 */

import type { ProfileId } from '@/engines/core';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import { DbError } from '../errors';
import { stampWrite } from '../record-meta';
import type { ArtifactExportRecord, ArtifactId, ArtifactRecord, ArtifactRevisionRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { createStampedCrud, guard, liveOnly, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { ArtifactRepository } from './types';

export const MAX_ARTIFACT_REVISIONS = 25;

export const revisionId = (artifactId: ArtifactId, revision: number) => `${artifactId}:${revision}`;

export function createArtifactRepository(db: IlaDatabase, clock: Clock): ArtifactRepository {
  const crud = createStampedCrud(db.artifacts, clock);
  const revisionsOf = (artifactId: ArtifactId) =>
    db.artifactRevisions.where('[artifactId+revision]').between([artifactId, MIN_KEY], [artifactId, MAX_KEY]);

  return {
    ...crud,
    list: (profileId: ProfileId) =>
      guard(async () =>
        liveOnly(
          await db.artifacts
            .where('[profileId+updatedAt]')
            .between([profileId, MIN_KEY], [profileId, MAX_KEY])
            .reverse()
            .toArray(),
        ),
      ),
    save: (record: ArtifactRecord, document: ArtifactDocument, note: string, words: number) =>
      guard(() =>
        db.transaction('rw', [db.artifacts, db.artifactRevisions], async () => {
          const existing = await db.artifacts.get(record.id);
          const owner = existing?.profileId;
          if (owner !== undefined && owner !== record.profileId)
            throw new DbError('constraint', `Artifact ${record.id} belongs to another profile`);
          const live = existing?.deletedAt === null ? existing : undefined;
          const revision = (live?.revision ?? 0) + 1;
          const at = clock();
          const history = [
            ...(live?.history ?? []),
            { revision, note, title: record.title, words, createdAt: at },
          ].slice(-MAX_ARTIFACT_REVISIONS);
          const stamped = stampWrite({ ...record, revision, history, deletedAt: null }, live, at);
          await db.artifacts.put(stamped);
          const entry: ArtifactRevisionRecord = {
            id: revisionId(record.id, revision),
            artifactId: record.id,
            profileId: record.profileId,
            revision,
            title: record.title,
            settings: record.settings,
            document,
            note,
            createdAt: at,
          };
          await db.artifactRevisions.put(entry);
          const keys = await revisionsOf(record.id).primaryKeys();
          if (keys.length > MAX_ARTIFACT_REVISIONS)
            await db.artifactRevisions.bulkDelete(keys.slice(0, keys.length - MAX_ARTIFACT_REVISIONS));
          return stamped;
        }),
      ),
    update: (record: ArtifactRecord) =>
      guard(async () => {
        const existing = await db.artifacts.get(record.id);
        if (existing?.deletedAt !== null) throw new DbError('not-found', `Artifact ${record.id} not found`);
        // Title, summary, tags and favourite only: the revisions stay as they are.
        const stamped = stampWrite(
          { ...existing, title: record.title, summary: record.summary, tags: record.tags, favorite: record.favorite },
          existing,
          clock(),
        );
        await db.artifacts.put(stamped);
        return stamped;
      }),
    document: (artifactId: ArtifactId, revision: number) =>
      guard(() => db.artifactRevisions.get(revisionId(artifactId, revision))),
    revisions: (artifactId: ArtifactId) => guard(async () => (await revisionsOf(artifactId).toArray()).reverse()),
    logExport: (
      entry: ArtifactExportRecord,
      stats: { pages: number | null; missingCharacters: number | null } | null,
    ) =>
      guard(() =>
        db.transaction('rw', [db.artifacts, db.artifactExports], async () => {
          await db.artifactExports.put(entry);
          const artifact = await db.artifacts.get(entry.artifactId);
          if (artifact?.deletedAt !== null) return;
          await db.artifacts.put({
            ...artifact,
            lastExportedAt: entry.createdAt,
            stats:
              stats && entry.revision === artifact.revision
                ? { ...artifact.stats, pages: stats.pages, missingCharacters: stats.missingCharacters }
                : artifact.stats,
          });
        }),
      ),
    exports: (profileId: ProfileId, limit: number) =>
      guard(() =>
        db.artifactExports
          .where('[profileId+createdAt]')
          .between([profileId, MIN_KEY], [profileId, MAX_KEY])
          .reverse()
          .limit(limit)
          .toArray(),
      ),
    exportsOf: (artifactId: ArtifactId) =>
      guard(async () =>
        (await db.artifactExports.where('artifactId').equals(artifactId).toArray()).sort(
          (a, b) => b.createdAt - a.createdAt,
        ),
      ),
  };
}
