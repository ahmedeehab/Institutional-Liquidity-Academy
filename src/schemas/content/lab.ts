/** content/lab/labs.yaml: the Interactive Learning Lab's five labs and three levels. */

import * as z from '../zod';
import { LAB_IDS, LAB_LEVELS } from '@/engines/lab/types';
import { MarkdownSchema, SemverSchema } from '../primitives';

const LabDefinitionSchema = z.strictObject({
  id: z.enum(LAB_IDS),
  title: z.string().min(1).max(40),
  /** One word for buttons ("Map", "Classify"). */
  verb: z.string().min(1).max(16),
  /** One line for cards. */
  summary: z.string().min(1).max(100),
  /** What the learner does (Markdown). */
  instructions: MarkdownSchema.min(1),
  /** How the round is scored (Markdown); keep it in step with src/engines/lab/score.ts. */
  scoring: MarkdownSchema.min(1),
  tip: MarkdownSchema.min(1),
});

const LabLevelSchema = z.strictObject({
  id: z.enum(LAB_LEVELS),
  title: z.string().min(1).max(30),
  summary: z.string().min(1).max(100),
});

export const LabsFileSchema = z
  .strictObject({
    version: SemverSchema,
    labs: z.array(LabDefinitionSchema),
    levels: z.array(LabLevelSchema),
  })
  .superRefine((file, context) => {
    const ids = file.labs.map((lab) => lab.id);
    for (const id of LAB_IDS)
      if (ids.filter((candidate) => candidate === id).length !== 1)
        context.addIssue({ code: 'custom', path: ['labs'], message: `lab "${id}" must appear exactly once` });
    const levels = file.levels.map((level) => level.id);
    for (const id of LAB_LEVELS)
      if (levels.filter((candidate) => candidate === id).length !== 1)
        context.addIssue({ code: 'custom', path: ['levels'], message: `level "${id}" must appear exactly once` });
  });

export type LabsFile = z.output<typeof LabsFileSchema>;
