/**
 * content/glossary/terms.yaml, conditions/*.yaml, archetypes/*.yaml, comparisons/base-matrix.yaml
 * and playbook-templates/*.yaml.
 */

import * as z from '../zod';
import { COMPARISON_PAIR_IDS } from '@/engines/core';
import type {
  ArchetypeDefinition,
  ComparisonMatrixFile,
  GlossaryFile,
  MarketConditionDefinition,
  PlaybookTemplate,
} from '@/engines/content';
import { ORDER_TYPES } from '@/engines/execution/types';
import {
  ENTRY_MODELS,
  FEATURE_KEYS,
  FEATURE_OPERATORS,
  STOP_ANCHORS,
  type FeatureCondition,
  type PlaybookDefinition,
} from '@/engines/playbook/types';
import type { Assert, Same } from '../assert';
import {
  ComparisonPairIdSchema,
  ContentStatusSchema,
  ExampleArchetypeSchema,
  FractionSchema,
  IdSchema,
  MarketConditionSchema,
  MarkdownSchema,
  PercentSchema,
  PositiveIntSchema,
  ScenarioRefSchema,
  TimeframeIdSchema,
  booleanTreeSchema,
} from '../primitives';
import { ArchetypeModifierSchema, ConditionOverlaySchema } from './scenario';
import { ComparisonMatrixSchema } from './shared';

// ---- Glossary ---------------------------------------------------------------------------------------

const GlossaryTermSchema = z.strictObject({
  id: IdSchema,
  term: z.string().min(1),
  aliases: z.array(z.string()),
  abbreviation: z.string().nullable(),
  definition: MarkdownSchema.min(1),
  relatedConceptIds: z.array(IdSchema),
  relatedTermIds: z.array(IdSchema),
  disambiguation: z.strictObject({ note: MarkdownSchema.min(1), houseDefinition: MarkdownSchema.min(1) }).nullable(),
});

export const GlossaryFileSchema = z.strictObject({ terms: z.array(GlossaryTermSchema) }).superRefine((file, ctx) => {
  const seen = new Map<string, string>();
  file.terms.forEach((term, index) => {
    for (const name of [term.term, ...term.aliases].map((value) => value.toLowerCase())) {
      const owner = seen.get(name);
      if (owner !== undefined && owner !== term.id) {
        ctx.addIssue({
          code: 'custom',
          path: ['terms', index],
          message: `"${name}" is already used by term "${owner}"`,
        });
      }
      seen.set(name, term.id);
    }
  });
});

// ---- Conditions and archetypes ----------------------------------------------------------------------

export const MarketConditionDefinitionSchema = z
  .strictObject({
    id: MarketConditionSchema,
    title: z.string().min(1),
    summary: z.string().min(1),
    description: MarkdownSchema,
    teachingNotes: MarkdownSchema,
    overlay: ConditionOverlaySchema,
  })
  .refine((definition) => definition.overlay.condition === definition.id, {
    message: 'overlay.condition must equal the definition id',
    path: ['overlay', 'condition'],
  });

export const ArchetypeDefinitionSchema = z
  .strictObject({
    id: ExampleArchetypeSchema,
    title: z.string().min(1),
    summary: z.string().min(1),
    description: MarkdownSchema,
    modifier: ArchetypeModifierSchema,
  })
  .refine((definition) => definition.modifier.archetype === definition.id, {
    message: 'modifier.archetype must equal the definition id',
    path: ['modifier', 'archetype'],
  });

// ---- Comparisons ----------------------------------------------------------------------------------------

export const ComparisonMatrixFileSchema = z
  .strictObject({
    version: PositiveIntSchema,
    matrices: z.record(ComparisonPairIdSchema, ComparisonMatrixSchema),
  })
  .superRefine((file, ctx) => {
    for (const pair of COMPARISON_PAIR_IDS) {
      if (file.matrices[pair].pair !== pair) {
        ctx.addIssue({
          code: 'custom',
          path: ['matrices', pair, 'pair'],
          message: 'matrix pair does not match its key',
        });
      }
    }
  });

// ---- Playbook templates and files ----------------------------------------------------------------------

const FeatureValueSchema = z.union([z.boolean(), z.number(), z.array(z.string()), z.tuple([z.number(), z.number()])]);

export const FeatureConditionSchema = z.strictObject({
  feature: z.enum(FEATURE_KEYS),
  operator: z.enum(FEATURE_OPERATORS),
  value: FeatureValueSchema,
});

export const PlaybookRuleSchema = booleanTreeSchema(FeatureConditionSchema);

const StopRuleSchema = z.strictObject({
  anchor: z.enum(STOP_ANCHORS),
  bufferTicks: z.number().min(0).nullable(),
  bufferAtr: z.number().min(0).nullable(),
});

const TargetRuleSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('internal-to-external'), fraction: FractionSchema }),
  z.strictObject({ kind: z.literal('opposing-pool'), fraction: FractionSchema }),
  z.strictObject({ kind: z.literal('fixed-r'), r: z.number().positive(), fraction: FractionSchema }),
  z.strictObject({ kind: z.literal('session-extreme'), fraction: FractionSchema }),
]);

const ManagementRuleSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('break-even'), atR: z.number().positive() }),
  z.strictObject({ kind: z.literal('partial'), atR: z.number().positive(), fraction: FractionSchema }),
  z.strictObject({
    kind: z.literal('trail'),
    method: z.enum(['structure', 'atr']),
    atrMultiple: z.number().positive().nullable(),
  }),
  z.strictObject({ kind: z.literal('time-stop'), bars: PositiveIntSchema, timeframe: TimeframeIdSchema }),
]);

export const PlaybookDefinitionSchema = z.strictObject({
  meta: z.strictObject({
    name: z.string().min(1).max(80),
    description: MarkdownSchema,
    instruments: z.array(z.string().max(24)).max(20),
    timeframes: z.array(TimeframeIdSchema),
    conceptIds: z.array(IdSchema).max(40),
    tags: z.array(z.string().max(40)).max(20),
  }),
  context: PlaybookRuleSchema,
  time: PlaybookRuleSchema,
  liquidity: PlaybookRuleSchema,
  trigger: PlaybookRuleSchema,
  entry: z.strictObject({
    model: z.enum(ENTRY_MODELS),
    orderType: z.enum(ORDER_TYPES),
    rule: PlaybookRuleSchema,
  }),
  risk: z.strictObject({
    stop: StopRuleSchema.nullable(),
    riskPercent: PercentSchema,
    maxTradesPerSession: PositiveIntSchema.nullable(),
    minPlannedR: z.number().positive().nullable(),
  }),
  targets: z.array(TargetRuleSchema).max(5),
  management: z.array(ManagementRuleSchema).max(8),
  invalidation: PlaybookRuleSchema,
  checklist: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(80),
        text: z.string().max(300),
        source: z.enum(['rule', 'custom']),
        rulePath: z.string().max(80).nullable(),
      }),
    )
    .max(80),
  examples: z
    .array(
      z.strictObject({
        type: z.enum(['scenario', 'journal-entry']),
        scenario: ScenarioRefSchema.nullable(),
        conceptId: IdSchema.nullable(),
        entryId: z.string().max(80).nullable(),
        caption: z.string().max(200),
        addedAt: z.number(),
      }),
    )
    .max(60),
});

export const PlaybookTemplateSchema = z.strictObject({
  id: IdSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  description: MarkdownSchema,
  conceptIds: z.array(IdSchema).min(1),
  definition: PlaybookDefinitionSchema,
  status: ContentStatusSchema,
});

type _Glossary = Assert<Same<z.output<typeof GlossaryFileSchema>, GlossaryFile>>;
type _Condition = Assert<Same<z.output<typeof MarketConditionDefinitionSchema>, MarketConditionDefinition>>;
type _Archetype = Assert<Same<z.output<typeof ArchetypeDefinitionSchema>, ArchetypeDefinition>>;
type _Comparisons = Assert<Same<z.output<typeof ComparisonMatrixFileSchema>, ComparisonMatrixFile>>;
type _Feature = Assert<Same<z.output<typeof FeatureConditionSchema>, FeatureCondition>>;
type _Definition = Assert<Same<z.output<typeof PlaybookDefinitionSchema>, PlaybookDefinition>>;
type _Template = Assert<Same<z.output<typeof PlaybookTemplateSchema>, PlaybookTemplate>>;
