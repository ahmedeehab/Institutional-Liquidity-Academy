/**
 * Playbooks (Blueprint §18.5): a header record with an autosaved draft, and immutable numbered versions that trades
 * and journal entries point at. Drafts are saved against the revision the builder loaded, so two tabs editing one
 * playbook cannot overwrite each other's work (the second is told to reload).
 */

import type { PlaybookId, PlaybookVersionId, ProfileId } from '@/engines/core';
import type { PlaybookDefinition } from '@/engines/playbook/types';
import { newId } from '@/lib/ids';
import { DbError } from '../errors';
import { newRecordMeta, stampWrite } from '../record-meta';
import type { PlaybookRecord, PlaybookVersionRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { createStampedCrud, guard, liveOnly, MAX_KEY, MIN_KEY, type Clock } from './shared';
import type { ImportedPlaybook, NewPlaybook, PlaybookRepository } from './types';

/** The message of the conflict a draft or version save reports. */
export const PLAYBOOK_CONFLICT = 'The playbook was changed in another tab or window.';

export function createPlaybookRepository(db: IlaDatabase, clock: Clock): PlaybookRepository {
  /** The stored playbook, checked against the revision the caller loaded. */
  async function current(id: PlaybookId, expectedRev: number | undefined): Promise<PlaybookRecord> {
    const playbook = await db.playbooks.get(id);
    if (playbook?.deletedAt !== null) throw new DbError('not-found', `Playbook ${id} not found`);
    if (expectedRev !== undefined && playbook.rev !== expectedRev) throw new DbError('constraint', PLAYBOOK_CONFLICT);
    return playbook;
  }

  async function write(next: PlaybookRecord, previous: PlaybookRecord): Promise<PlaybookRecord> {
    const stamped = stampWrite(next, previous, clock());
    await db.playbooks.put(stamped);
    return stamped;
  }

  const fresh = (input: Omit<NewPlaybook, 'draft'> & { draft: PlaybookDefinition | null }): PlaybookRecord => ({
    id: newId(),
    profileId: input.profileId,
    name: input.name,
    status: 'draft',
    currentVersion: 0,
    currentVersionId: null,
    templateId: input.templateId,
    tags: input.tags,
    draft: input.draft,
    ...newRecordMeta(clock()),
  });

  return {
    ...createStampedCrud(db.playbooks, clock),
    list: (profileId: ProfileId) =>
      guard(async () =>
        liveOnly(
          await db.playbooks
            .where('[profileId+updatedAt]')
            .between([profileId, MIN_KEY], [profileId, MAX_KEY])
            .reverse()
            .toArray(),
        ),
      ),
    listAll: (profileId: ProfileId) =>
      guard(() =>
        db.playbooks.where('[profileId+updatedAt]').between([profileId, MIN_KEY], [profileId, MAX_KEY]).toArray(),
      ),
    create: (input) =>
      guard(async () => {
        const record = fresh(input);
        await db.playbooks.add(record);
        return record;
      }),
    saveDraft: (id, draft, expectedRev) =>
      guard(() =>
        db.transaction('rw', db.playbooks, async () => {
          const playbook = await current(id, expectedRev);
          return write({ ...playbook, name: draft.meta.name || playbook.name, tags: draft.meta.tags, draft }, playbook);
        }),
      ),
    discardDraft: (id, expectedRev) =>
      guard(() =>
        db.transaction('rw', db.playbooks, db.playbookVersions, async () => {
          const playbook = await current(id, expectedRev);
          if (playbook.currentVersion === 0)
            throw new DbError('invalid', 'A playbook without a version keeps its draft.');
          const version = playbook.currentVersionId
            ? await db.playbookVersions.get(playbook.currentVersionId)
            : undefined;
          return write(
            {
              ...playbook,
              draft: null,
              name: version?.definition.meta.name ?? playbook.name,
              tags: version?.definition.meta.tags ?? playbook.tags,
            },
            playbook,
          );
        }),
      ),
    saveVersion: (id, changelog, expectedRev) =>
      guard(() =>
        db.transaction('rw', db.playbooks, db.playbookVersions, async () => {
          const playbook = await current(id, expectedRev);
          if (!playbook.draft) throw new DbError('invalid', 'There are no unsaved changes to save as a version.');
          const version: PlaybookVersionRecord = {
            id: newId(),
            playbookId: id,
            profileId: playbook.profileId,
            version: playbook.currentVersion + 1,
            definition: playbook.draft,
            changelog,
            createdAt: clock(),
          };
          await db.playbookVersions.add(version);
          const stored = await write(
            {
              ...playbook,
              name: playbook.draft.meta.name,
              tags: playbook.draft.meta.tags,
              status: playbook.status === 'draft' ? 'active' : playbook.status,
              currentVersion: version.version,
              currentVersionId: version.id,
              draft: null,
            },
            playbook,
          );
          return { playbook: stored, version };
        }),
      ),
    setStatus: (id, status) =>
      guard(() =>
        db.transaction('rw', db.playbooks, async () => {
          const playbook = await current(id, undefined);
          if (playbook.status !== status) await write({ ...playbook, status }, playbook);
        }),
      ),
    duplicate: (id, name) =>
      guard(() =>
        db.transaction('rw', db.playbooks, db.playbookVersions, async () => {
          const playbook = await current(id, undefined);
          const source: PlaybookDefinition | undefined =
            playbook.draft ??
            (playbook.currentVersionId
              ? (await db.playbookVersions.get(playbook.currentVersionId))?.definition
              : undefined);
          if (!source) throw new DbError('not-found', `Playbook ${id} has nothing to copy`);
          const record = fresh({
            profileId: playbook.profileId,
            name,
            templateId: playbook.templateId,
            tags: playbook.tags,
            draft: { ...source, meta: { ...source.meta, name }, examples: [...source.examples] },
          });
          await db.playbooks.add(record);
          return record;
        }),
      ),
    importPlaybook: (profileId, imported: ImportedPlaybook) =>
      guard(() =>
        db.transaction('rw', db.playbooks, db.playbookVersions, async () => {
          const record = fresh({
            profileId,
            name: imported.name,
            templateId: imported.templateId,
            tags: imported.tags,
            draft: imported.draft,
          });
          const ordered = [...imported.versions].sort((a, b) => a.version - b.version);
          const versions: PlaybookVersionRecord[] = ordered.map((item, index) => ({
            id: newId(),
            playbookId: record.id,
            profileId,
            version: index + 1,
            definition: item.definition,
            changelog: item.changelog,
            createdAt: item.createdAt,
          }));
          const last = versions.at(-1);
          const stored: PlaybookRecord = {
            ...record,
            status: last ? 'active' : 'draft',
            currentVersion: last?.version ?? 0,
            currentVersionId: last?.id ?? null,
          };
          if (!last && !imported.draft) throw new DbError('invalid', 'The file holds no version and no draft.');
          if (versions.length > 0) await db.playbookVersions.bulkAdd(versions);
          await db.playbooks.add(stored);
          return stored;
        }),
      ),
    version: (id: PlaybookVersionId) => guard(() => db.playbookVersions.get(id)),
    versions: (id: PlaybookId) =>
      guard(async () =>
        (await db.playbookVersions.where('[playbookId+version]').between([id, MIN_KEY], [id, MAX_KEY]).toArray()).sort(
          (a, b) => a.version - b.version,
        ),
      ),
  };
}
