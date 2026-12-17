/** content/concepts/<id>/{concept.yaml, body.md, conditions.yaml, examples.yaml} */

import * as z from '../zod';
import { EXAMPLE_ARCHETYPES } from '@/engines/core';
import {
  MTF_ROLES,
  type ConceptBody,
  type ConceptConditionsFile,
  type ConceptExamplesFile,
  type ConceptFile,
} from '@/engines/content';
import type { Assert, Same } from '../assert';
import {
  BaseLiquidityClassSchema,
  ConceptFamilySchema,
  ContentStatusSchema,
  DifficultySchema,
  DomainIdSchema,
  ExampleArchetypeSchema,
  IdSchema,
  InstitutionalIntentSchema,
  IsoDateSchema,
  LiquidityClassSchema,
  MarketConditionSchema,
  MarkdownSchema,
  MtfRelationshipSchema,
  NumericRangeSchema,
  OverlayLayerIdSchema,
  PositiveIntSchema,
  ReliabilityTierSchema,
  SlugSchema,
  TimeframeIdSchema,
} from '../primitives';
import { ComparisonOverrideSchema, EvidenceBindingSchema } from './shared';

const ClassificationProfileSchema = z
  .strictObject({
    primary: LiquidityClassSchema,
    hybridSequence: z.array(BaseLiquidityClassSchema).min(2).nullable(),
    intent: InstitutionalIntentSchema,
    intentNote: MarkdownSchema,
    probability: EvidenceBindingSchema,
    reliability: EvidenceBindingSchema,
    volatilityProfile: z.strictObject({
      preferredRegime: z.enum(['low', 'normal', 'high', 'any']),
      penetrationAtr: NumericRangeSchema,
      resolutionBars: NumericRangeSchema,
      expansionAfterAtr: NumericRangeSchema,
    }),
    failureCharacteristics: z
      .array(z.strictObject({ signal: z.string().min(1), explanation: MarkdownSchema, ruleRef: z.string().nullable() }))
      .min(1),
  })
  .superRefine((profile, ctx) => {
    if ((profile.primary === 'hybrid') !== (profile.hybridSequence !== null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['hybridSequence'],
        message: 'hybridSequence is required for hybrids and only for hybrids',
      });
    }
  });

const MtfProfileSchema = z.strictObject({
  role: z.enum(MTF_ROLES),
  typicalDurationBars: NumericRangeSchema.nullable(),
  notes: MarkdownSchema,
});

const MtfRelationshipNoteSchema = z.strictObject({
  explanation: MarkdownSchema.min(1),
  exampleSlotId: IdSchema.nullable(),
});

const EditorialInfoSchema = z.strictObject({
  status: ContentStatusSchema,
  version: PositiveIntSchema,
  lastReviewed: IsoDateSchema.nullable(),
  reviewer: z.string().nullable(),
});

export const ConceptFileSchema = z.strictObject({
  id: IdSchema,
  slug: SlugSchema,
  title: z.string().min(1),
  aliases: z.array(z.string()),
  family: ConceptFamilySchema,
  domainIds: z.array(DomainIdSchema).min(1),
  summary: z.string().min(1).max(280),
  rulebookRefs: z.array(z.string()),
  classification: ClassificationProfileSchema,
  mtf: z.strictObject({
    profiles: z.record(TimeframeIdSchema, MtfProfileSchema),
    relationships: z.record(MtfRelationshipSchema, MtfRelationshipNoteSchema),
  }),
  comparisons: z.array(ComparisonOverrideSchema),
  prerequisites: z.array(IdSchema),
  related: z.array(IdSchema),
  difficulty: DifficultySchema,
  estimatedMinutes: PositiveIntSchema,
  editorial: EditorialInfoSchema,
});

/** Parsed from body.md headings by the compiler, then validated here. */
export const ConceptBodySchema = z.strictObject({
  definition: MarkdownSchema.min(1),
  institutionalIntent: MarkdownSchema.min(1),
  mechanics: z.strictObject({
    formation: MarkdownSchema.min(1),
    confirmation: MarkdownSchema.min(1),
    invalidation: MarkdownSchema.min(1),
    entry: MarkdownSchema.min(1),
    stop: MarkdownSchema.min(1),
    targets: MarkdownSchema.min(1),
    management: MarkdownSchema.min(1),
  }),
});

const ConditionBehaviorSchema = z.strictObject({
  behaviour: MarkdownSchema.min(1),
  parameterAdjustments: z.record(z.string(), z.number()),
  reliabilityTier: ReliabilityTierSchema,
  riskNotes: MarkdownSchema,
  exampleSlotIds: z.array(IdSchema),
});

/** Exhaustive: all 14 market conditions must be present. */
export const ConceptConditionsFileSchema = z.record(MarketConditionSchema, ConditionBehaviorSchema);

const NarrativeStepSpecSchema = z.strictObject({
  at: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('event'), eventId: z.string() }),
    z.strictObject({ type: z.literal('bar-offset'), bars: z.number().int() }),
  ]),
  text: MarkdownSchema.min(1),
  overlays: z.array(OverlayLayerIdSchema),
});

const ExampleSlotSchema = z.strictObject({
  id: IdSchema,
  archetype: ExampleArchetypeSchema,
  condition: MarketConditionSchema,
  recipeId: IdSchema,
  seeds: z.array(z.number().int()).min(1),
  primaryTimeframe: TimeframeIdSchema,
  timeframes: z.array(TimeframeIdSchema).min(1),
  objective: z.string().min(1),
  narrative: z.array(NarrativeStepSpecSchema),
  qaStatus: z.enum(['pending', 'passed', 'failed']),
});

/** Every concept ships the full complexity ladder: all nine archetypes (decision D5). */
export const ConceptExamplesFileSchema = z
  .strictObject({ examples: z.array(ExampleSlotSchema) })
  .superRefine((file, ctx) => {
    const present = new Set(file.examples.map((slot) => slot.archetype));
    for (const archetype of EXAMPLE_ARCHETYPES) {
      if (!present.has(archetype)) {
        ctx.addIssue({
          code: 'custom',
          path: ['examples'],
          message: `missing an example for archetype "${archetype}"`,
        });
      }
    }
    const ids = new Set<string>();
    file.examples.forEach((slot, index) => {
      if (ids.has(slot.id))
        ctx.addIssue({ code: 'custom', path: ['examples', index, 'id'], message: `duplicate slot id "${slot.id}"` });
      ids.add(slot.id);
    });
  });

type _ConceptFile = Assert<Same<z.output<typeof ConceptFileSchema>, ConceptFile>>;
type _ConceptBody = Assert<Same<z.output<typeof ConceptBodySchema>, ConceptBody>>;
type _Conditions = Assert<Same<z.output<typeof ConceptConditionsFileSchema>, ConceptConditionsFile>>;
type _Examples = Assert<Same<z.output<typeof ConceptExamplesFileSchema>, ConceptExamplesFile>>;
