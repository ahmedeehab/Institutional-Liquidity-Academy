/** A playbook file (Blueprint §18.5 JSON export and import), checked before anything is stored. */

import * as z from './zod';
import { PLAYBOOK_EXPORT_FORMAT, PLAYBOOK_EXPORT_VERSION, type PlaybookExport } from '@/engines/playbook/types';
import type { Assert, Same } from './assert';
import { PlaybookDefinitionSchema } from './content/reference';

export const PlaybookExportSchema = z.strictObject({
  format: z.literal(PLAYBOOK_EXPORT_FORMAT),
  version: z.literal(PLAYBOOK_EXPORT_VERSION),
  exportedAt: z.string().max(40),
  registryVersion: z.string().max(20),
  playbook: z.strictObject({
    name: z.string().trim().min(1).max(80),
    status: z.string().max(20),
    tags: z.array(z.string().max(40)).max(20),
    templateId: z.string().max(80).nullable(),
  }),
  versions: z
    .array(
      z.strictObject({
        version: z.number().int().positive(),
        changelog: z.string().max(1000),
        createdAt: z.string().max(40),
        definition: PlaybookDefinitionSchema,
      }),
    )
    .max(200),
  draft: PlaybookDefinitionSchema.nullable(),
});

type _Export = Assert<Same<z.output<typeof PlaybookExportSchema>, PlaybookExport>>;
