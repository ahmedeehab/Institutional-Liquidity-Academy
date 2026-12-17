/**
 * Markdown directive attributes. remark-directive yields string attributes; these schemas parse them
 * into the typed `DirectiveAttributeMap` the renderer receives.
 *
 *   ::scenario{recipe="eqh-sweep-ny-open" seed="4821" tf="H4,M15" overlays="liquidity,structure"}
 */

import * as z from '../zod';
import { CALLOUT_TYPES, type DirectiveAttributeMap, type DirectiveName } from '@/engines/content';
import {
  BaseLiquidityClassSchema,
  IdSchema,
  MarketConditionSchema,
  OverlayLayerIdSchema,
  TimeframeIdSchema,
  csvListSchema,
} from '../primitives';

const intAttr = z.coerce.number().int();
const boolAttr = z.enum(['true', 'false']).transform((value) => value === 'true');

const scenario = z
  .object({
    recipe: IdSchema,
    seed: intAttr,
    tf: csvListSchema(TimeframeIdSchema),
    overlays: csvListSchema(OverlayLayerIdSchema).optional(),
    height: intAttr.optional(),
    cursor: z.string().optional(),
    narrative: z.string().optional(),
  })
  .transform((a): DirectiveAttributeMap['scenario'] => ({
    recipe: a.recipe,
    seed: a.seed,
    timeframes: a.tf,
    overlays: a.overlays ?? ['liquidity', 'structure'],
    height: a.height ?? null,
    cursorEvent: a.cursor ?? null,
    narrative: a.narrative ?? null,
  }));

const mtfStack = z
  .object({ recipe: IdSchema, seed: intAttr, tfs: csvListSchema(TimeframeIdSchema) })
  .transform((a): DirectiveAttributeMap['mtf-stack'] => ({ recipe: a.recipe, seed: a.seed, timeframes: a.tfs }));

const compare = z
  .object({ a: BaseLiquidityClassSchema, b: BaseLiquidityClassSchema, concept: IdSchema.optional() })
  .transform((a): DirectiveAttributeMap['compare'] => ({ a: a.a, b: a.b, concept: a.concept ?? null }));

const conditionMatrix = z
  .object({ concept: IdSchema, conditions: csvListSchema(MarketConditionSchema).optional() })
  .transform((a): DirectiveAttributeMap['condition-matrix'] => ({
    concept: a.concept,
    conditions: a.conditions ?? null,
  }));

const callout = z
  .object({ type: z.enum(CALLOUT_TYPES).default('note') })
  .transform((a): DirectiveAttributeMap['callout'] => ({ type: a.type }));

const checkpoint = z
  .object({ question: IdSchema, required: boolAttr.optional() })
  .transform((a): DirectiveAttributeMap['checkpoint'] => ({ question: a.question, required: a.required ?? true }));

const replayTask = z
  .object({
    recipe: IdSchema,
    seed: intAttr,
    stopAt: z.string().min(1),
    prompt: z.string().min(1),
    question: IdSchema.optional(),
  })
  .transform((a): DirectiveAttributeMap['replay-task'] => ({
    recipe: a.recipe,
    seed: a.seed,
    stopAt: a.stopAt,
    prompt: a.prompt,
    question: a.question ?? null,
  }));

const drawTask = z
  .object({
    recipe: IdSchema,
    seed: intAttr,
    target: z.string().min(1),
    tolerance: z.coerce.number().min(0),
    question: IdSchema.optional(),
  })
  .transform((a): DirectiveAttributeMap['draw-task'] => ({
    recipe: a.recipe,
    seed: a.seed,
    target: a.target,
    toleranceAtr: a.tolerance,
    question: a.question ?? null,
  }));

const keyTakeaways = z.object({}).transform((): DirectiveAttributeMap['key-takeaways'] => ({}));

const diagram = z
  .object({ asset: z.string().min(1), alt: z.string().min(1) })
  .transform((a): DirectiveAttributeMap['diagram'] => ({ asset: a.asset, alt: a.alt }));

const concept = z.object({ id: IdSchema }).transform((a): DirectiveAttributeMap['concept'] => ({ id: a.id }));
const term = z.object({ id: IdSchema }).transform((a): DirectiveAttributeMap['term'] => ({ id: a.id }));

/** One parser per directive; the `satisfies` clause fails compilation if a directive is missing. */
export const DIRECTIVE_ATTRIBUTE_SCHEMAS = {
  scenario,
  'mtf-stack': mtfStack,
  compare,
  'condition-matrix': conditionMatrix,
  callout,
  checkpoint,
  'replay-task': replayTask,
  'draw-task': drawTask,
  'key-takeaways': keyTakeaways,
  diagram,
  concept,
  term,
} satisfies { [K in DirectiveName]: z.ZodType<DirectiveAttributeMap[K]> };
