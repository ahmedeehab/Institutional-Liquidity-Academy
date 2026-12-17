/** Backup manifest validation (restore runs this before touching the database). */

import * as z from './zod';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, type BackupManifest } from '@/db/backup/types';
import { BACKUP_TABLE_NAMES } from '@/db/records';
import type { Assert, Same } from './assert';
import { NonNegativeIntSchema, PositiveIntSchema, UuidSchema } from './primitives';

export const BackupManifestSchema = z.strictObject({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.literal(BACKUP_FORMAT_VERSION),
  createdAt: z.string().datetime({ offset: true }),
  appVersion: z.string().min(1),
  schemaVersion: PositiveIntSchema,
  contentVersion: z.string().min(1),
  profileIds: z.array(UuidSchema).min(1),
  tableCounts: z.partialRecord(z.enum(BACKUP_TABLE_NAMES), NonNegativeIntSchema),
  attachmentCount: NonNegativeIntSchema,
  datasetChunkCount: NonNegativeIntSchema,
});

type _Manifest = Assert<Same<z.output<typeof BackupManifestSchema>, BackupManifest>>;
