/** content/domains/*.yaml, content/tracks/<track>/track.yaml, module.yaml and lesson front matter. */

import * as z from '../zod';
import {
  LESSON_TYPES,
  SECTION_KINDS,
  TRACK_LEVELS,
  type Domain,
  type LessonFrontMatter,
  type Module,
  type Track,
} from '@/engines/content';
import type { Assert, Same } from '../assert';
import {
  ContentStatusSchema,
  DomainIdSchema,
  ExampleArchetypeSchema,
  IdSchema,
  MarkdownSchema,
  NonNegativeIntSchema,
  PercentSchema,
  PositiveIntSchema,
  SlugSchema,
} from '../primitives';
import { QuizBlueprintSchema, UnlockRuleSchema } from './shared';

export const DomainSchema = z.strictObject({
  id: DomainIdSchema,
  title: z.string().min(1),
  description: MarkdownSchema,
  order: NonNegativeIntSchema,
  icon: z.string().min(1),
});

export const TrackSchema = z.strictObject({
  id: IdSchema,
  slug: SlugSchema,
  title: z.string().min(1),
  level: z.enum(TRACK_LEVELS),
  description: MarkdownSchema,
  outcomes: z.array(z.string().min(1)).min(1),
  moduleIds: z.array(IdSchema).min(1),
  prerequisites: z.array(IdSchema),
  estimatedHours: z.number().positive(),
  badge: z.strictObject({ id: IdSchema, title: z.string().min(1), icon: z.string().min(1) }),
  order: NonNegativeIntSchema,
  status: ContentStatusSchema,
});

export const ModuleSchema = z
  .strictObject({
    id: IdSchema,
    trackId: IdSchema,
    slug: SlugSchema,
    title: z.string().min(1),
    objectives: z.array(z.string().min(1)).min(1),
    conceptIds: z.array(IdSchema).min(1),
    lessonIds: z.array(IdSchema).min(1),
    assessment: z.strictObject({
      quizId: IdSchema.nullable(),
      blueprint: QuizBlueprintSchema.nullable(),
      passScore: PercentSchema,
      requiredArchetypes: z.array(ExampleArchetypeSchema),
      minConditions: NonNegativeIntSchema,
    }),
    unlock: UnlockRuleSchema.nullable(),
    estimatedMinutes: PositiveIntSchema,
    order: NonNegativeIntSchema,
    status: ContentStatusSchema,
  })
  .superRefine((module, ctx) => {
    if ((module.assessment.quizId === null) === (module.assessment.blueprint === null)) {
      ctx.addIssue({ code: 'custom', path: ['assessment'], message: 'set exactly one of quizId or blueprint' });
    }
  });

export const LessonFrontMatterSchema = z.strictObject({
  id: IdSchema,
  slug: SlugSchema,
  title: z.string().min(1),
  type: z.enum(LESSON_TYPES),
  conceptIds: z.array(IdSchema),
  objectives: z.array(z.string().min(1)).min(1),
  estimatedMinutes: PositiveIntSchema,
  practice: z.strictObject({ quizIds: z.array(IdSchema), deckIds: z.array(z.string()), drillIds: z.array(IdSchema) }),
  archetypesCovered: z.array(ExampleArchetypeSchema),
  sections: z.array(z.strictObject({ id: IdSchema, kind: z.enum(SECTION_KINDS) })).min(1),
  order: NonNegativeIntSchema,
  status: ContentStatusSchema,
});

type _Domain = Assert<Same<z.output<typeof DomainSchema>, Domain>>;
type _Track = Assert<Same<z.output<typeof TrackSchema>, Track>>;
type _Module = Assert<Same<z.output<typeof ModuleSchema>, Module>>;
type _Lesson = Assert<Same<z.output<typeof LessonFrontMatterSchema>, LessonFrontMatter>>;
