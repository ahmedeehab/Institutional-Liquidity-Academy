/** Schemas reused across several content files. */

import * as z from '../zod';
import { EVIDENCE_STRATA, type EvidenceBinding } from '@/engines/evidence';
import { MASTERY_LEVELS } from '@/engines/mastery';
import type { ComparisonOverride, ComparisonMatrix } from '@/engines/comparison';
import type { UnlockRule } from '@/engines/paths';
import { QUESTION_TYPES, type QuizBlueprint } from '@/engines/content';
import type { DeckSettings } from '@/engines/srs';
import type { Assert, Same } from '../assert';
import {
  BaseLiquidityClassSchema,
  ComparisonDimensionSchema,
  ComparisonPairIdSchema,
  ExampleArchetypeSchema,
  FractionSchema,
  IdSchema,
  MarkdownSchema,
  NonNegativeIntSchema,
  PercentSchema,
  PositiveIntSchema,
  ReliabilityTierSchema,
  TimeframeIdSchema,
  booleanTreeSchema,
} from '../primitives';

export const OutcomeConditionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('reach-target-before-invalidation'),
    target: z.enum(['opposing-pool', 'next-external-pool', 'engineered-target']),
    invalidation: z.enum(['beyond-extreme', 'structure']),
  }),
  z.strictObject({ type: z.literal('reach-r-multiple'), r: z.number().positive() }),
  z.strictObject({ type: z.literal('continuation-atr'), atr: z.number().positive() }),
]);

export const EvidenceBindingSchema = z.strictObject({
  authorTier: ReliabilityTierSchema,
  outcome: z.strictObject({
    success: OutcomeConditionSchema,
    horizonBars: PositiveIntSchema,
    timeframe: z.union([TimeframeIdSchema, z.literal('reference')]),
  }),
  strata: z.array(z.enum(EVIDENCE_STRATA)),
  minSample: PositiveIntSchema,
});

export const ComparisonOverrideSchema = z.strictObject({
  pair: ComparisonPairIdSchema,
  dimension: ComparisonDimensionSchema,
  a: MarkdownSchema.nullable(),
  b: MarkdownSchema.nullable(),
  note: MarkdownSchema.nullable(),
});

const ComparisonCellSchema = z.strictObject({
  dimension: ComparisonDimensionSchema,
  a: MarkdownSchema.min(1),
  b: MarkdownSchema.min(1),
  ruleRefs: z.array(z.string()),
  exampleSlotIds: z.array(IdSchema),
});

export const ComparisonMatrixSchema = z
  .strictObject({
    pair: ComparisonPairIdSchema,
    a: BaseLiquidityClassSchema,
    b: BaseLiquidityClassSchema,
    summary: MarkdownSchema,
    cells: z.record(ComparisonDimensionSchema, ComparisonCellSchema),
  })
  .superRefine((matrix, ctx) => {
    if (matrix.pair !== `${matrix.a}-vs-${matrix.b}`) {
      ctx.addIssue({
        code: 'custom',
        path: ['pair'],
        message: `pair "${matrix.pair}" does not match ${matrix.a} and ${matrix.b}`,
      });
    }
    for (const [dimension, cell] of Object.entries(matrix.cells)) {
      if (cell.dimension !== dimension) {
        ctx.addIssue({ code: 'custom', path: ['cells', dimension], message: 'cell dimension does not match its key' });
      }
    }
  });

const UnlockPredicateSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('lesson-completed'), lessonId: IdSchema }),
  z.strictObject({ type: z.literal('module-passed'), moduleId: IdSchema }),
  z.strictObject({ type: z.literal('track-completed'), trackId: IdSchema }),
  z.strictObject({ type: z.literal('quiz-passed'), quizId: IdSchema, minScore: PercentSchema }),
  z.strictObject({ type: z.literal('mastery-at-least'), conceptId: IdSchema, level: z.enum(MASTERY_LEVELS) }),
  z.strictObject({
    type: z.literal('sim-process-at-least'),
    conceptId: IdSchema,
    minScore: PercentSchema,
    minTrades: PositiveIntSchema,
  }),
  z.strictObject({ type: z.literal('tested-out'), conceptId: IdSchema }),
]);

export const UnlockRuleSchema = booleanTreeSchema(UnlockPredicateSchema);

export const QuizBlueprintSchema = z.strictObject({
  conceptIds: z.array(IdSchema).min(1),
  counts: z.partialRecord(z.enum(QUESTION_TYPES), NonNegativeIntSchema),
  difficulty: z.partialRecord(z.enum(['1', '2', '3', '4', '5']), FractionSchema),
  requiredArchetypes: z.array(ExampleArchetypeSchema),
  minConditions: NonNegativeIntSchema,
  templateIds: z.array(IdSchema),
});

export const DeckSettingsSchema = z.strictObject({
  newPerDay: NonNegativeIntSchema,
  reviewLimit: NonNegativeIntSchema,
  desiredRetention: z.number().min(0.7).max(0.99),
  maximumIntervalDays: PositiveIntSchema,
  learningStepsMinutes: z.array(z.number().positive()),
  relearningStepsMinutes: z.array(z.number().positive()),
  buryNewSiblings: z.boolean(),
  maxSameConceptInARow: PositiveIntSchema,
  enableFuzz: z.boolean(),
});

type _Evidence = Assert<Same<z.output<typeof EvidenceBindingSchema>, EvidenceBinding>>;
type _Override = Assert<Same<z.output<typeof ComparisonOverrideSchema>, ComparisonOverride>>;
type _Matrix = Assert<Same<z.output<typeof ComparisonMatrixSchema>, ComparisonMatrix>>;
type _Unlock = Assert<Same<z.output<typeof UnlockRuleSchema>, UnlockRule>>;
type _Blueprint = Assert<Same<z.output<typeof QuizBlueprintSchema>, QuizBlueprint>>;
type _Deck = Assert<Same<z.output<typeof DeckSettingsSchema>, DeckSettings>>;
