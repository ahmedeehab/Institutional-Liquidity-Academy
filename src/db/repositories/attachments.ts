/** Attachments: screenshots and chart snapshots, stored as blobs with a thumbnail, owned by an entry or note. */

import type { AttachmentId, ProfileId, Uuid } from '@/engines/core';
import type { AttachmentOwnerType, AttachmentRecord } from '../records';
import type { IlaDatabase } from '../schema';
import { guard } from './shared';
import type { AttachmentRepository } from './types';

export function createAttachmentRepository(db: IlaDatabase): AttachmentRepository {
  return {
    get: (id: AttachmentId) => guard(() => db.attachments.get(id)),
    forOwner: (ownerType: AttachmentOwnerType, ownerId: Uuid) =>
      guard(async () =>
        (await db.attachments.where('[ownerType+ownerId]').equals([ownerType, ownerId]).toArray()).sort(
          (a, b) => a.createdAt - b.createdAt,
        ),
      ),
    many: (ids: readonly AttachmentId[]) =>
      guard(async () => {
        const records = await db.attachments.bulkGet([...ids]);
        return records.filter((record): record is AttachmentRecord => record !== undefined);
      }),
    forProfile: (profileId: ProfileId, ownerType: AttachmentOwnerType) =>
      guard(() =>
        db.attachments
          .where('profileId')
          .equals(profileId)
          .filter((record) => record.ownerType === ownerType)
          .toArray(),
      ),
    add: (record: AttachmentRecord) =>
      guard(async () => {
        await db.attachments.add(record);
        return record.id;
      }),
    bulkAdd: (records: AttachmentRecord[]) =>
      guard(async () => {
        if (records.length > 0) await db.attachments.bulkAdd(records);
      }),
    setCaption: (id: AttachmentId, caption: string) =>
      guard(async () => {
        await db.attachments.update(id, { caption });
      }),
    remove: (id: AttachmentId) => guard(() => db.attachments.delete(id)),
  };
}
