/** concepts/<id>/questions.yaml, drills/*.yaml, assessments/*.yaml and quiz definitions. */

import * as z from '../zod';
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPES,
  QUIZ_MODES,
  type AssessmentDefinition,
  type DrillDefinition,
  type QuestionItem,
  type QuestionTemplate,
  type QuestionsFile,
  type QuizDefinition,
} from '@/engines/content';
import { SETUP_GRADES } from '@/engines/grading/types';
import type { Assert, Same } from '../assert';
import {
  BaseLiquidityClassSchema,
  ContentStatusSchema,
  DifficultySchema,
  ExampleArchetypeSchema,
  FractionSchema,
  GeometrySchema,
  IdSchema,
  LiquidityClassSchema,
  MarketConditionSchema,
  MarkdownSchema,
  NonNegativeIntSchema,
  OverlayLayerIdSchema,
  PercentSchema,
  PositiveIntSchema,
  ScenarioRefSchema,
  TimeframeIdSchema,
} from '../primitives';
import { QuizBlueprintSchema } from './shared';

const QuestionTypeSchema = z.enum(QUESTION_TYPES);

const QuestionOptionSchema = z.strictObject({
  id: z.string().min(1),
  text: MarkdownSchema.min(1),
  feedback: MarkdownSchema.nullable(),
});

const GroundTruthPathSchema = z.discriminatedUnion('select', [
  z.strictObject({
    select: z.literal('event'),
    eventSpecId: z.string(),
    field: z.enum(['resolution', 'geometry', 'annotation']),
  }),
  z.strictObject({ select: z.literal('annotation-role'), role: z.string(), field: z.enum(['geometry', 'id']) }),
  z.strictObject({ select: z.literal('narrative-order') }),
]);

const AnswerSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('single-choice'), optionId: z.string() }),
  z.strictObject({ type: z.literal('multi-select'), optionIds: z.array(z.string()).min(1) }),
  z.strictObject({ type: z.literal('true-false'), value: z.boolean(), justificationOptionId: z.string().nullable() }),
  z.strictObject({
    type: z.literal('classify-event'),
    class: LiquidityClassSchema,
    hybridSequence: z.array(BaseLiquidityClassSchema).nullable(),
  }),
  z.strictObject({ type: z.literal('grade-setup'), grade: z.enum(SETUP_GRADES) }),
  z.strictObject({ type: z.literal('chart-tap'), geometry: GeometrySchema }),
  z.strictObject({ type: z.literal('chart-draw'), geometry: GeometrySchema }),
  z.strictObject({ type: z.literal('sequence-order'), order: z.array(z.string()).min(2) }),
  z.strictObject({ type: z.literal('match-pairs'), pairs: z.array(z.tuple([z.string(), z.string()])).min(2) }),
  z.strictObject({ type: z.literal('numeric'), value: z.number() }),
  z.strictObject({
    type: z.literal('scenario-predict'),
    targetAnnotationId: z.string(),
    invalidationPrice: z.number(),
  }),
  z.strictObject({ type: z.literal('compare-dimension'), optionId: z.string() }),
  z.strictObject({ type: z.literal('error-spot'), mistakeIds: z.array(z.string()).min(1) }),
  z.strictObject({ type: z.literal('from-ground-truth'), path: GroundTruthPathSchema }),
]);

const AnswerToleranceSchema = z.strictObject({
  bars: NonNegativeIntSchema.nullable(),
  atr: z.number().min(0).nullable(),
  absolute: z.number().min(0).nullable(),
  relative: FractionSchema.nullable(),
  minIoU: FractionSchema.nullable(),
});

const CursorRuleSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('before-event'), eventSpecId: z.string(), bars: NonNegativeIntSchema }),
  z.strictObject({ type: z.literal('after-event'), eventSpecId: z.string(), bars: NonNegativeIntSchema }),
  z.strictObject({ type: z.literal('at-end') }),
]);

const QuestionMediaSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('scenario'),
    scenario: ScenarioRefSchema,
    timeframes: z.array(TimeframeIdSchema).min(1),
    cursor: CursorRuleSchema.nullable(),
    overlays: z.array(OverlayLayerIdSchema),
  }),
  z.strictObject({ type: z.literal('asset'), asset: z.string().min(1), alt: z.string().min(1) }),
]);

const QuestionTagsSchema = z.strictObject({
  conceptIds: z.array(IdSchema).min(1),
  archetype: ExampleArchetypeSchema.nullable(),
  condition: MarketConditionSchema.nullable(),
  timeframe: TimeframeIdSchema.nullable(),
  classification: LiquidityClassSchema.nullable(),
  difficulty: DifficultySchema,
  cognitiveLevel: z.enum(COGNITIVE_LEVELS),
});

const QuestionHintSchema = z.strictObject({ text: MarkdownSchema.min(1), penalty: FractionSchema });

export const QuestionItemSchema = z
  .strictObject({
    id: IdSchema,
    type: QuestionTypeSchema,
    status: ContentStatusSchema,
    version: PositiveIntSchema,
    stem: MarkdownSchema.min(1),
    media: QuestionMediaSchema.nullable(),
    options: z.array(QuestionOptionSchema),
    answer: AnswerSchema,
    tolerance: AnswerToleranceSchema.nullable(),
    explanation: MarkdownSchema.min(1),
    revealOverlays: z.array(OverlayLayerIdSchema),
    hints: z.array(QuestionHintSchema),
    tags: QuestionTagsSchema,
    points: PositiveIntSchema,
    timeLimitSec: PositiveIntSchema.nullable(),
  })
  .superRefine((item, ctx) => {
    if (item.answer.type !== 'from-ground-truth' && item.answer.type !== item.type) {
      ctx.addIssue({
        code: 'custom',
        path: ['answer', 'type'],
        message: `answer type "${item.answer.type}" does not match "${item.type}"`,
      });
    }
    if (item.answer.type === 'from-ground-truth' && item.media?.type !== 'scenario') {
      ctx.addIssue({ code: 'custom', path: ['media'], message: 'ground-truth answers need scenario media' });
    }
  });

const DistractorStrategySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('nearest-classes'), count: PositiveIntSchema }),
  z.strictObject({ type: z.literal('geometry-offsets'), count: PositiveIntSchema, offsetsAtr: z.array(z.number()) }),
  z.strictObject({ type: z.literal('authored'), options: z.array(QuestionOptionSchema).min(1) }),
  z.strictObject({ type: z.literal('none') }),
]);

export const QuestionTemplateSchema = z.strictObject({
  id: IdSchema,
  type: QuestionTypeSchema,
  status: ContentStatusSchema,
  version: PositiveIntSchema,
  recipeSelector: z.strictObject({
    conceptIds: z.array(IdSchema).min(1),
    archetypes: z.array(ExampleArchetypeSchema),
    conditions: z.array(MarketConditionSchema),
    timeframes: z.array(TimeframeIdSchema),
  }),
  cursor: CursorRuleSchema,
  prompt: z.string().min(1),
  answerFrom: GroundTruthPathSchema,
  distractors: DistractorStrategySchema,
  tolerance: AnswerToleranceSchema.nullable(),
  seedPolicy: z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('random') }),
    z.strictObject({ mode: z.literal('pinned'), seeds: z.array(z.number().int()).min(1) }),
  ]),
  explanation: MarkdownSchema.min(1),
  tags: QuestionTagsSchema.omit({ archetype: true, condition: true }),
  points: PositiveIntSchema,
  timeLimitSec: PositiveIntSchema.nullable(),
});

export const QuestionsFileSchema = z.strictObject({
  items: z.array(QuestionItemSchema),
  templates: z.array(QuestionTemplateSchema),
});

export const QuizDefinitionSchema = z.strictObject({
  id: IdSchema,
  title: z.string().min(1),
  description: MarkdownSchema,
  mode: z.enum(QUIZ_MODES),
  selection: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('fixed'), questionIds: z.array(IdSchema).min(1) }),
    z.strictObject({ type: z.literal('blueprint'), blueprint: QuizBlueprintSchema }),
  ]),
  scoring: z.strictObject({
    partialCredit: z.boolean(),
    hintPenalty: FractionSchema,
    timeLimitSec: PositiveIntSchema.nullable(),
    pointsByType: z.partialRecord(QuestionTypeSchema, PositiveIntSchema),
  }),
  passScore: PercentSchema,
  attemptsAllowed: PositiveIntSchema.nullable(),
  shuffle: z.boolean(),
  feedback: z.enum(['immediate', 'end']),
  status: ContentStatusSchema,
});

export const DrillDefinitionSchema = z.strictObject({
  id: IdSchema,
  title: z.string().min(1),
  description: MarkdownSchema,
  conceptIds: z.array(IdSchema).min(1),
  templateIds: z.array(IdSchema).min(1),
  items: PositiveIntSchema,
  timeLimitSec: PositiveIntSchema,
  scoring: z.enum(['accuracy', 'accuracy-and-speed']),
  status: ContentStatusSchema,
});

export const AssessmentDefinitionSchema = z
  .strictObject({
    id: IdSchema,
    kind: z.enum(['placement', 'track-exam', 'module-exam']),
    trackId: IdSchema.nullable(),
    moduleId: IdSchema.nullable(),
    quiz: QuizDefinitionSchema,
    testOutThreshold: FractionSchema.nullable(),
  })
  .superRefine((assessment, ctx) => {
    if (assessment.kind === 'placement' && assessment.testOutThreshold === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['testOutThreshold'],
        message: 'placement tests need a test-out threshold',
      });
    }
    if (assessment.kind === 'module-exam' && assessment.moduleId === null) {
      ctx.addIssue({ code: 'custom', path: ['moduleId'], message: 'module exams need a moduleId' });
    }
  });

type _Item = Assert<Same<z.output<typeof QuestionItemSchema>, QuestionItem>>;
type _Template = Assert<Same<z.output<typeof QuestionTemplateSchema>, QuestionTemplate>>;
type _File = Assert<Same<z.output<typeof QuestionsFileSchema>, QuestionsFile>>;
type _Quiz = Assert<Same<z.output<typeof QuizDefinitionSchema>, QuizDefinition>>;
type _Drill = Assert<Same<z.output<typeof DrillDefinitionSchema>, DrillDefinition>>;
type _Assessment = Assert<Same<z.output<typeof AssessmentDefinitionSchema>, AssessmentDefinition>>;
