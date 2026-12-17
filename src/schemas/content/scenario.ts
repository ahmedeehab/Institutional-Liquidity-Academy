/** content/recipes/*.yaml and the overlay / modifier parts of conditions and archetypes. */

import * as z from '../zod';
import {
  LIQUIDITY_BUILD_PATTERNS,
  POI_TARGETS,
  RECIPE_ORIENTATIONS,
  REGIMES,
  RETRACE_TARGETS,
  TAKE_CANDLE_SHAPES,
  type ArchetypeModifier,
  type ConditionOverlay,
  type EngineeredEventSpec,
  type ScenarioRecipe,
} from '@/engines/scenario';
import type { Assert, Same } from '../assert';
import {
  AnnotationKindSchema,
  BaseLiquidityClassSchema,
  ClockTimeSchema,
  ExampleArchetypeSchema,
  FractionSchema,
  IdSchema,
  LiquidityClassSchema,
  LiquidityPoolTypeSchema,
  LiquiditySideSchema,
  LiquidityTierSchema,
  MarketConditionSchema,
  NewsImpactSchema,
  NonNegativeIntSchema,
  NumericRangeSchema,
  PdArrayTypeSchema,
  PdZoneSchema,
  PositiveIntSchema,
  TimeframeIdSchema,
  VerticalDirectionSchema,
} from '../primitives';

export const RegimeSchema = z.enum(REGIMES);

const RegimeSegmentSchema = z.strictObject({
  regime: RegimeSchema,
  timeframe: TimeframeIdSchema,
  bars: PositiveIntSchema,
  driftAtrPerBar: z.number().nullable(),
  volatilityMultiplier: z.number().positive().nullable(),
});

const ScenarioHorizonSchema = z.strictObject({
  contextTimeframe: TimeframeIdSchema,
  contextBars: PositiveIntSchema,
  focusTimeframe: TimeframeIdSchema,
  focusBars: PositiveIntSchema,
  focusPlacement: z.enum(['end', 'middle']),
});

export const EventAnchorSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('session'),
    sessionId: z.string(),
    offsetMinutes: z.number().int(),
    dayOffset: z.number().int(),
  }),
  z.strictObject({ type: z.literal('clock'), time: ClockTimeSchema, dayOffset: z.number().int() }),
  z.strictObject({
    type: z.literal('after-event'),
    eventId: z.string(),
    bars: NonNegativeIntSchema,
    timeframe: TimeframeIdSchema,
  }),
  z.strictObject({ type: z.literal('focus-bar'), index: NonNegativeIntSchema }),
]);

const LiquidityTargetRefSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('event-output'), eventId: z.string() }),
  z.strictObject({ type: z.literal('fresh'), side: LiquiditySideSchema }),
  z.strictObject({
    type: z.literal('pool'),
    poolType: LiquidityPoolTypeSchema,
    timeframe: TimeframeIdSchema,
    which: z.enum(['nearest', 'oldest', 'strongest']),
  }),
  z.strictObject({
    type: z.literal('pd-array'),
    arrayType: PdArrayTypeSchema,
    timeframe: TimeframeIdSchema,
    which: z.enum(['nearest', 'most-recent']),
  }),
]);

const eventBase = {
  id: z.string().min(1),
  anchor: EventAnchorSchema,
  timeframe: TimeframeIdSchema,
  label: z.string().nullable(),
};

export const EngineeredEventSpecSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...eventBase,
    type: z.literal('build-liquidity'),
    pattern: z.enum(LIQUIDITY_BUILD_PATTERNS),
    side: LiquiditySideSchema,
    tier: LiquidityTierSchema,
    zone: PdZoneSchema.nullable(),
    touches: PositiveIntSchema,
    toleranceAtr: z.number().min(0),
    durationBars: PositiveIntSchema,
    // Inducement fields (Phase 6): optional in input so earlier recipes stay valid.
    inducement: z.boolean().default(false),
    offsetAtr: NumericRangeSchema.nullable().default(null),
    frontOf: z.enum(POI_TARGETS).nullable().default(null),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('take-liquidity'),
    target: LiquidityTargetRefSchema,
    resolution: LiquidityClassSchema,
    hybridSequence: z.array(BaseLiquidityClassSchema).min(2).nullable(),
    penetrationAtr: NumericRangeSchema,
    closesBeyond: NumericRangeSchema,
    resolveWithinBars: PositiveIntSchema,
    // Price action fields (generator 1.6): optional in input so recipes written before them stay valid.
    candle: z.enum(TAKE_CANDLE_SHAPES).nullable().default(null),
    rejectionBlock: z.boolean().default(false),
    imbalance: z.boolean().default(false),
    poi: z.enum(POI_TARGETS).nullable().default(null),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('displacement'),
    direction: VerticalDirectionSchema,
    strengthAtr: z.number().positive(),
    candles: PositiveIntSchema,
    leaveFvg: z.boolean(),
    breakStructure: z.enum(['none', 'internal', 'external']),
    volumeImbalance: z.boolean().default(false),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('retrace'),
    into: z.enum(RETRACE_TARGETS),
    depth: FractionSchema,
    respect: z.boolean(),
    propulsion: z.boolean().default(false),
    decoy: z.boolean().default(false),
    overlap: z.enum(['fvg']).nullable().default(null),
    entryAt: z.enum(['edge', 'ce', 'deep']).nullable().default(null),
    pick: z.enum(['first']).nullable().default(null),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('deliver'),
    target: LiquidityTargetRefSchema,
    bars: PositiveIntSchema,
    efficiency: FractionSchema,
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('inducement'),
    count: PositiveIntSchema,
    side: LiquiditySideSchema,
    nearArray: PdArrayTypeSchema.nullable(),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('consolidate'),
    bars: PositiveIntSchema,
    heightAtr: z.number().positive(),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('smt-divergence'),
    extreme: z.enum(['high', 'low']),
    leader: z.enum(['primary', 'correlated']),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal('opening-gap'),
    direction: VerticalDirectionSchema,
    sizeAtr: z.number().positive(),
  }),
]);

export const NewsEventSpecSchema = z.strictObject({
  id: z.string().min(1),
  anchor: EventAnchorSchema,
  title: z.string(),
  impact: NewsImpactSchema,
  jumpAtr: z.number().min(0),
  whipsaw: z.boolean(),
  spreadMultiplier: z.number().positive(),
  volatilityHalfLifeBars: PositiveIntSchema,
});

const ScenarioConstraintSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('equal-levels'), eventId: z.string(), toleranceAtr: z.number().min(0) }),
  z.strictObject({ type: z.literal('closes-inside'), eventId: z.string(), timeframe: TimeframeIdSchema }),
  z.strictObject({ type: z.literal('max-penetration'), eventId: z.string(), maxAtr: z.number().min(0) }),
  z.strictObject({ type: z.literal('leaves-fvg'), eventId: z.string(), timeframe: TimeframeIdSchema }),
  z.strictObject({ type: z.literal('reaches-target'), eventId: z.string(), withinBars: PositiveIntSchema }),
  z.strictObject({
    type: z.literal('condition-holds'),
    condition: MarketConditionSchema,
    window: z.enum(['context', 'focus']),
  }),
]);

export const ScenarioRecipeSchema = z
  .strictObject({
    id: IdSchema,
    title: z.string().min(1),
    version: PositiveIntSchema,
    description: z.string().nullable(),
    conceptIds: z.array(IdSchema),
    orientation: z.enum(RECIPE_ORIENTATIONS),
    instrumentProfile: z.string().min(1),
    horizon: ScenarioHorizonSchema,
    regimeScript: z.array(RegimeSegmentSchema).min(1),
    sessionProfileId: z.string().min(1),
    events: z.array(EngineeredEventSpecSchema),
    news: z.array(NewsEventSpecSchema),
    correlated: z
      .strictObject({
        symbol: z.string().min(1),
        correlation: z.number().min(-1).max(1),
        volatilityRatio: z.number().positive(),
      })
      .nullable(),
    constraints: z.array(ScenarioConstraintSchema),
    labels: z.array(AnnotationKindSchema),
    structure: z.boolean().default(false),
    htf: z.enum(['with', 'against']).nullable().default(null),
  })
  .superRefine((recipe, ctx) => {
    const ids = new Set<string>();
    recipe.events.forEach((event, index) => {
      if (ids.has(event.id)) {
        ctx.addIssue({ code: 'custom', path: ['events', index, 'id'], message: `duplicate event id "${event.id}"` });
      }
      ids.add(event.id);
      if (event.anchor.type === 'after-event' && !ids.has(event.anchor.eventId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['events', index, 'anchor'],
          message: `anchor refers to "${event.anchor.eventId}", which is not an earlier event`,
        });
      }
    });
    recipe.constraints.forEach((constraint, index) => {
      if ('eventId' in constraint && !ids.has(constraint.eventId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['constraints', index],
          message: `unknown event "${constraint.eventId}"`,
        });
      }
    });
  });

export const ConditionOverlaySchema = z.strictObject({
  condition: MarketConditionSchema,
  regimeWeights: z.partialRecord(RegimeSchema, z.number().min(0)),
  volatility: z.strictObject({
    multiplier: z.number().positive(),
    clustering: FractionSchema,
    atrPercentile: NumericRangeSchema.nullable(),
  }),
  trendEfficiency: NumericRangeSchema.nullable(),
  news: z.array(NewsEventSpecSchema),
  sessionEmphasis: z.array(z.string()),
  correlation: z.strictObject({ correlation: z.number().min(-1).max(1), injectDivergence: z.boolean() }).nullable(),
  gapsPerDay: z.number().min(0),
  spreadMultiplier: z.number().positive(),
});

export const ArchetypeModifierSchema = z.strictObject({
  archetype: ExampleArchetypeSchema,
  noise: z.strictObject({ wickMultiplier: z.number().positive(), bodyJitterAtr: z.number().min(0) }),
  extraInducements: NonNegativeIntSchema,
  extraLiquidityTargets: NonNegativeIntSchema,
  failConfirmation: z.boolean(),
  trapOppositeSide: z.boolean(),
  overlappingZones: z.boolean(),
  timeframeDepth: PositiveIntSchema,
});

type _Event = Assert<Same<z.output<typeof EngineeredEventSpecSchema>, EngineeredEventSpec>>;
type _Recipe = Assert<Same<z.output<typeof ScenarioRecipeSchema>, ScenarioRecipe>>;
type _Overlay = Assert<Same<z.output<typeof ConditionOverlaySchema>, ConditionOverlay>>;
type _Modifier = Assert<Same<z.output<typeof ArchetypeModifierSchema>, ArchetypeModifier>>;
