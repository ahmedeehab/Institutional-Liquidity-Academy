/** content/rulebook/rulebook.v<N>.yaml */

import * as z from '../zod';
import type { Rulebook } from '@/engines/core';
import type { Assert, Same } from '../assert';
import {
  AssetClassSchema,
  FractionSchema,
  IsoDateSchema,
  LiquidityTierSchema,
  NonNegativeIntSchema,
  PercentSchema,
  PositiveIntSchema,
  SemverSchema,
  TimeframeIdSchema,
} from '../primitives';

const AtrSchema = z.number().min(0);

const SwingParamsSchema = z.strictObject({ left: PositiveIntSchema, right: PositiveIntSchema });

const DetectionParamsSchema = z.strictObject({
  atrPeriod: PositiveIntSchema,
  swings: z.record(TimeframeIdSchema, SwingParamsSchema),
  zigzagAtr: z.strictObject({ intermediate: AtrSchema, major: AtrSchema }),
  equalLevels: z.strictObject({ toleranceAtr: AtrSchema, minSeparationBars: NonNegativeIntSchema }),
  trendline: z.strictObject({ minTouches: z.number().int().min(2), toleranceAtr: AtrSchema }),
  range: z.strictObject({ minBars: PositiveIntSchema, maxHeightAtr: AtrSchema }),
  displacement: z.strictObject({ minBodyAtr: AtrSchema, closeInOuterFraction: FractionSchema }),
  fvg: z.strictObject({ minGapAtr: AtrSchema }),
  orderBlock: z.strictObject({ zoneFrom: z.enum(['body', 'wick']), requireStructureBreak: z.boolean() }),
  liquidityVoid: z.strictObject({ minBars: PositiveIntSchema, maxOverlapFraction: FractionSchema }),
  roundNumberStep: z.partialRecord(AssetClassSchema, z.number().positive()),
});

const ClassificationParamsSchema = z.strictObject({
  windowBars: PositiveIntSchema,
  mssWindowBars: PositiveIntSchema,
  displacementWindowBars: PositiveIntSchema,
  sweep: z.strictObject({
    minPenetrationAtr: AtrSchema,
    maxPenetrationAtr: AtrSchema,
    maxBarsToReject: PositiveIntSchema,
    requireDisplacementOrMss: z.boolean(),
    tiers: z.array(LiquidityTierSchema).min(1),
  }),
  grab: z.strictObject({
    maxPenetrationAtr: AtrSchema,
    maxBars: PositiveIntSchema,
    tiers: z.array(LiquidityTierSchema).min(1),
  }),
  reclaim: z.strictObject({
    minClosesBeyond: PositiveIntSchema,
    maxClosesBeyond: PositiveIntSchema,
    maxBarsToReturn: PositiveIntSchema,
    requireRetestHold: z.boolean(),
  }),
  breakout: z.strictObject({
    minClosesBeyond: PositiveIntSchema,
    requireDisplacement: z.boolean(),
    noReturnWithinBars: PositiveIntSchema,
    farSideRetestCounts: z.boolean(),
  }),
  hybrid: z.strictObject({ maxSequenceGapBars: PositiveIntSchema }),
  ambiguityMargin: FractionSchema,
});

const LiquidityScoreWeightsSchema = z.strictObject({
  touches: z.number().min(0),
  equality: z.number().min(0),
  age: z.number().min(0),
  htfSignificance: z.number().min(0),
  sessionSignificance: z.number().min(0),
  roundNumber: z.number().min(0),
  stacking: z.number().min(0),
});

const ConditionThresholdsSchema = z.strictObject({
  efficiencyLookbackBars: PositiveIntSchema,
  trendingMinEfficiency: FractionSchema,
  sidewaysMaxEfficiency: FractionSchema,
  volatileMinAtrPercentile: PercentSchema,
  volatileMaxEfficiency: FractionSchema,
  highVolatilityMinAtrPercentile: PercentSchema,
  lowVolatilityMaxAtrPercentile: PercentSchema,
  atrShortPeriod: PositiveIntSchema,
  atrLongPeriod: PositiveIntSchema,
  atrPercentileLookbackBars: PositiveIntSchema,
  compressionMaxAtrRatio: z.number().positive(),
  compressionMinBars: PositiveIntSchema,
  expansionMinAtrRatio: z.number().positive(),
  trendMeanPeriod: PositiveIntSchema,
  newsWindowMinutes: PositiveIntSchema,
  sessionOpenMinutes: PositiveIntSchema,
  crisisMinAtrPercentile: PercentSchema,
  divergenceMinCorrelation: z.number().min(-1).max(1),
});

const RulebookOverrideSchema = z.strictObject({
  detection: DetectionParamsSchema.pick({
    equalLevels: true,
    displacement: true,
    fvg: true,
    trendline: true,
    range: true,
  })
    .partial()
    .optional(),
  classification: ClassificationParamsSchema.pick({ sweep: true, grab: true, reclaim: true, breakout: true })
    .partial()
    .optional(),
});

export const RulebookSchema = z
  .strictObject({
    version: SemverSchema,
    effectiveFrom: IsoDateSchema,
    notes: z.string().nullable(),
    detection: DetectionParamsSchema,
    classification: ClassificationParamsSchema,
    liquidityScore: LiquidityScoreWeightsSchema,
    conditions: ConditionThresholdsSchema,
    instrumentOverrides: z.partialRecord(z.string(), RulebookOverrideSchema),
  })
  .superRefine((rulebook, ctx) => {
    const sweep = rulebook.classification.sweep;
    if (sweep.minPenetrationAtr > sweep.maxPenetrationAtr) {
      ctx.addIssue({
        code: 'custom',
        path: ['classification', 'sweep'],
        message: 'minPenetrationAtr exceeds maxPenetrationAtr',
      });
    }
    const reclaim = rulebook.classification.reclaim;
    if (reclaim.minClosesBeyond > reclaim.maxClosesBeyond) {
      ctx.addIssue({
        code: 'custom',
        path: ['classification', 'reclaim'],
        message: 'minClosesBeyond exceeds maxClosesBeyond',
      });
    }
  });

type _Rulebook = Assert<Same<z.output<typeof RulebookSchema>, Rulebook>>;
