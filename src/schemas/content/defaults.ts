/**
 * content/defaults/library.yaml: authoring defaults for the concept shorthand (timeframe bands, role notes,
 * relationship notes and per-condition risk notes). "{noun}" in a template is replaced by the concept's noun.
 */

import * as z from '../zod';
import { MTF_ROLES } from '@/engines/content';
import {
  MarketConditionSchema,
  MarkdownSchema,
  MtfRelationshipSchema,
  NumericRangeSchema,
  TimeframeIdSchema,
} from '../primitives';

const MtfRoleSchema = z.enum(MTF_ROLES);

export const LibraryDefaultsSchema = z.strictObject({
  /** Band name → the role of every timeframe. */
  mtfBands: z.record(z.string().min(1), z.record(TimeframeIdSchema, MtfRoleSchema)),
  roleBars: z.record(MtfRoleSchema, NumericRangeSchema.nullable()),
  roleNotes: z.record(MtfRoleSchema, MarkdownSchema.min(1)),
  relationships: z.record(MtfRelationshipSchema, MarkdownSchema.min(1)),
  conditionRisks: z.record(MarketConditionSchema, MarkdownSchema.min(1)),
});

export type LibraryDefaults = z.infer<typeof LibraryDefaultsSchema>;
