/**
 * ChartContext deep links (Blueprint §4): URL search params ⇄ ChartContext.
 *
 *   /chart?src=scenario&recipe=eqh-sweep-ny-open&seed=4821&tf=H4,M15,M1&ov=liquidity,structure&t=1718022600&mode=replay
 */

import * as z from './zod';
import { WORKSPACE_MODES, type ChartContext } from '@/chart-engine/core/types';
import type { Assert, Same } from './assert';
import {
  ExampleArchetypeSchema,
  IdSchema,
  MarketConditionSchema,
  OverlayLayerIdSchema,
  TimeframeIdSchema,
  csvListSchema,
} from './primitives';

/** Raw params as read from URLSearchParams (all strings, all optional). */
export const ChartContextParamsSchema = z.object({
  src: z.enum(['scenario', 'dataset']),
  recipe: IdSchema.optional(),
  seed: z.coerce.number().int().optional(),
  cond: MarketConditionSchema.optional(),
  arch: ExampleArchetypeSchema.optional(),
  gv: z.string().optional(),
  ds: z.string().uuid().optional(),
  sym: z.string().optional(),
  tf: csvListSchema(TimeframeIdSchema).refine((list) => list.length >= 1 && list.length <= 4, '1 to 4 timeframes'),
  ov: csvListSchema(OverlayLayerIdSchema).optional(),
  /** Cursor in UTC seconds. */
  t: z.coerce.number().int().optional(),
  mode: z.enum(WORKSPACE_MODES).default('view'),
});

export const ChartContextSchema = ChartContextParamsSchema.transform((p, ctx): ChartContext => {
  let source: ChartContext['source'];
  if (p.src === 'scenario') {
    if (p.recipe === undefined || p.seed === undefined) {
      ctx.addIssue({ code: 'custom', message: 'scenario links need recipe and seed' });
      return z.NEVER;
    }
    source = {
      type: 'scenario',
      scenario: {
        recipeId: p.recipe,
        seed: p.seed,
        condition: p.cond ?? null,
        archetype: p.arch ?? null,
        generatorVersion: p.gv ?? null,
      },
    };
  } else {
    if (p.ds === undefined || p.sym === undefined) {
      ctx.addIssue({ code: 'custom', message: 'dataset links need ds and sym' });
      return z.NEVER;
    }
    source = { type: 'dataset', datasetId: p.ds, instrument: p.sym };
  }
  return {
    source,
    timeframes: p.tf,
    overlays: p.ov ?? ['liquidity', 'structure', 'sessions'],
    cursor: p.t === undefined ? null : p.t * 1000,
    mode: p.mode,
  };
});

type _Context = Assert<Same<z.output<typeof ChartContextSchema>, ChartContext>>;
