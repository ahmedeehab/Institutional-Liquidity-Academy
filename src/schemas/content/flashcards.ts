/** concepts/<id>/flashcards.yaml */

import * as z from '../zod';
import { FLASHCARD_TYPES, type FlashcardItem, type FlashcardsFile } from '@/engines/content';
import type { Assert, Same } from '../assert';
import {
  ContentStatusSchema,
  DifficultySchema,
  ExampleArchetypeSchema,
  IdSchema,
  MarketConditionSchema,
  MarkdownSchema,
  NonNegativeIntSchema,
  OverlayLayerIdSchema,
  TimeframeIdSchema,
} from '../primitives';

const CursorRuleSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('before-event'), eventSpecId: z.string(), bars: NonNegativeIntSchema }),
  z.strictObject({ type: z.literal('after-event'), eventSpecId: z.string(), bars: NonNegativeIntSchema }),
  z.strictObject({ type: z.literal('at-end') }),
]);

const CardFaceSchema = z.strictObject({
  markdown: MarkdownSchema,
  scenario: z
    .strictObject({
      recipeId: IdSchema,
      seeds: z.array(z.number().int()).min(1),
      timeframes: z.array(TimeframeIdSchema).min(1),
      cursor: CursorRuleSchema.nullable(),
      overlays: z.array(OverlayLayerIdSchema),
    })
    .nullable(),
});

export const FlashcardItemSchema = z
  .strictObject({
    id: IdSchema,
    type: z.enum(FLASHCARD_TYPES),
    deckIds: z.array(z.string()),
    front: CardFaceSchema,
    back: CardFaceSchema,
    conceptIds: z.array(IdSchema).min(1),
    archetype: ExampleArchetypeSchema.nullable(),
    condition: MarketConditionSchema.nullable(),
    timeframe: TimeframeIdSchema.nullable(),
    difficulty: DifficultySchema,
    tags: z.array(z.string()),
    siblingGroup: z.string().nullable(),
    status: ContentStatusSchema,
  })
  .superRefine((card, ctx) => {
    if (card.type === 'chart-recognition' && card.front.scenario === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['front', 'scenario'],
        message: 'chart-recognition cards need a scenario on the front',
      });
    }
  });

export const FlashcardsFileSchema = z.strictObject({ cards: z.array(FlashcardItemSchema) });

type _Card = Assert<Same<z.output<typeof FlashcardItemSchema>, FlashcardItem>>;
type _File = Assert<Same<z.output<typeof FlashcardsFileSchema>, FlashcardsFile>>;
