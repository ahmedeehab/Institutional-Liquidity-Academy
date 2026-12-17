/**
 * Shared Zod building blocks derived from the canonical vocabularies in `@/engines/core`.
 */

import * as z from './zod';
import {
  ANNOTATION_KINDS,
  ASSET_CLASSES,
  BASE_LIQUIDITY_CLASSES,
  COMPARISON_DIMENSIONS,
  COMPARISON_PAIR_IDS,
  CONCEPT_FAMILIES,
  CONTENT_STATUSES,
  DOMAIN_IDS,
  EXAMPLE_ARCHETYPES,
  INSTITUTIONAL_INTENTS,
  LIQUIDITY_CLASSES,
  LIQUIDITY_POOL_TYPES,
  LIQUIDITY_SIDES,
  LIQUIDITY_TIERS,
  MARKER_SHAPES,
  MARKET_CONDITIONS,
  MTF_RELATIONSHIPS,
  NEWS_IMPACTS,
  OVERLAY_LAYER_IDS,
  PD_ARRAY_TYPES,
  PD_ZONES,
  RELIABILITY_TIERS,
  TIMEFRAME_IDS,
  type BooleanTree,
  type ChartPoint,
  type ClockTime,
  type Geometry,
  type ScenarioRef,
} from '@/engines/core';
import type { Assert, Same } from './assert';

// ---- Scalars -----------------------------------------------------------------------------------------

/** Stable kebab-case content id. */
export const IdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'expected a kebab-case id');
export const SlugSchema = IdSchema;
export const MarkdownSchema = z.string();
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
export const UuidSchema = z.string().uuid();
export const FractionSchema = z.number().min(0).max(1);
export const PercentSchema = z.number().min(0).max(100);
export const PositiveIntSchema = z.number().int().positive();
export const NonNegativeIntSchema = z.number().int().min(0);
export const SemverSchema = z.string().regex(/^\d+\.\d+\.\d+$/, 'expected semantic version x.y.z');

export const NumericRangeSchema = z
  .tuple([z.number(), z.number()])
  .refine(([min, max]) => min <= max, 'range minimum must not exceed maximum');

export const DifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

// ---- Vocabularies ------------------------------------------------------------------------------------

export const TimeframeIdSchema = z.enum(TIMEFRAME_IDS);
export const DomainIdSchema = z.enum(DOMAIN_IDS);
export const ConceptFamilySchema = z.enum(CONCEPT_FAMILIES);
export const MarketConditionSchema = z.enum(MARKET_CONDITIONS);
export const ExampleArchetypeSchema = z.enum(EXAMPLE_ARCHETYPES);
export const LiquidityClassSchema = z.enum(LIQUIDITY_CLASSES);
export const BaseLiquidityClassSchema = z.enum(BASE_LIQUIDITY_CLASSES);
export const InstitutionalIntentSchema = z.enum(INSTITUTIONAL_INTENTS);
export const ReliabilityTierSchema = z.enum(RELIABILITY_TIERS);
export const ComparisonPairIdSchema = z.enum(COMPARISON_PAIR_IDS);
export const ComparisonDimensionSchema = z.enum(COMPARISON_DIMENSIONS);
export const MtfRelationshipSchema = z.enum(MTF_RELATIONSHIPS);
export const LiquiditySideSchema = z.enum(LIQUIDITY_SIDES);
export const LiquidityTierSchema = z.enum(LIQUIDITY_TIERS);
export const PdZoneSchema = z.enum(PD_ZONES);
export const ContentStatusSchema = z.enum(CONTENT_STATUSES);
export const OverlayLayerIdSchema = z.enum(OVERLAY_LAYER_IDS);
export const LiquidityPoolTypeSchema = z.enum(LIQUIDITY_POOL_TYPES);
export const PdArrayTypeSchema = z.enum(PD_ARRAY_TYPES);
export const AnnotationKindSchema = z.enum(ANNOTATION_KINDS);
export const NewsImpactSchema = z.enum(NEWS_IMPACTS);
export const AssetClassSchema = z.enum(ASSET_CLASSES);
export const MarkerShapeSchema = z.enum(MARKER_SHAPES);
export const VerticalDirectionSchema = z.enum(['up', 'down']);

// ---- Composites ----------------------------------------------------------------------------------------

export const ClockTimeSchema = z.strictObject({
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
});

export const ChartPointSchema = z.strictObject({ time: z.number(), price: z.number() });

export const GeometrySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('level'), price: z.number(), from: z.number(), to: z.number().nullable() }),
  z.strictObject({
    type: z.literal('zone'),
    top: z.number(),
    bottom: z.number(),
    from: z.number(),
    to: z.number().nullable(),
    midline: z.number().nullable(),
  }),
  z.strictObject({
    type: z.literal('line'),
    a: ChartPointSchema,
    b: ChartPointSchema,
    extend: z.enum(['none', 'right', 'both']),
  }),
  z.strictObject({
    type: z.literal('marker'),
    point: ChartPointSchema,
    shape: MarkerShapeSchema,
    position: z.enum(['above', 'below', 'at']),
  }),
  z.strictObject({ type: z.literal('path'), points: z.array(ChartPointSchema) }),
  z.strictObject({ type: z.literal('band'), from: z.number(), to: z.number() }),
]);

export const ScenarioRefSchema = z.strictObject({
  recipeId: IdSchema,
  seed: z.number().int(),
  condition: MarketConditionSchema.nullable(),
  archetype: ExampleArchetypeSchema.nullable(),
  generatorVersion: z.string().nullable(),
});

/** Recursive all / any / not / leaf tree over any leaf schema. */
export function booleanTreeSchema<L extends z.ZodType>(leaf: L): z.ZodType<BooleanTree<z.output<L>>> {
  const tree: z.ZodType<BooleanTree<z.output<L>>> = z.lazy(() =>
    z.union([
      z.strictObject({ op: z.literal('all'), children: z.array(tree) }),
      z.strictObject({ op: z.literal('any'), children: z.array(tree) }),
      z.strictObject({ op: z.literal('not'), child: tree }),
      z.strictObject({ op: z.literal('leaf'), leaf }),
    ]),
  ) as z.ZodType<BooleanTree<z.output<L>>>;
  return tree;
}

/** Comma-separated attribute string → validated array, e.g. "H4,M15". */
export function csvListSchema<T extends z.ZodType>(item: T) {
  return z.preprocess(
    (value) =>
      typeof value === 'string'
        ? value
            .split(',')
            .map((part) => part.trim())
            .filter((part) => part.length > 0)
        : value,
    z.array(item),
  );
}

// ---- Compile-time agreement with the interfaces ------------------------------------------------------

type _ClockTime = Assert<Same<z.output<typeof ClockTimeSchema>, ClockTime>>;
type _ChartPoint = Assert<Same<z.output<typeof ChartPointSchema>, ChartPoint>>;
type _Geometry = Assert<Same<z.output<typeof GeometrySchema>, Geometry>>;
type _ScenarioRef = Assert<Same<z.output<typeof ScenarioRefSchema>, ScenarioRef>>;
