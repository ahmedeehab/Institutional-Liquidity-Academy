/**
 * Rulebook: versioned, measurable house definitions (decision D2).
 *
 * Detection, classification, scenario QA, quizzes and lesson text all read the same rulebook,
 * so the words a lesson uses and the thresholds the detector applies cannot drift apart.
 */

import type { InstrumentProfileId } from './ids';
import type { AssetClass } from './market';
import type { LiquidityTier } from './taxonomy';
import type { IsoDate } from './time';
import type { TimeframeId } from './timeframes';
import type { AtrMultiple, Fraction, Percent, Price } from './units';

export interface SwingParams {
  /** Bars to the left of a pivot. */
  left: number;
  /** Bars to the right of a pivot; the pivot is confirmed this many bars later. */
  right: number;
}

export interface DetectionParams {
  atrPeriod: number;
  swings: Record<TimeframeId, SwingParams>;
  /** ATR-threshold zigzag used to tier swings. */
  zigzagAtr: { intermediate: AtrMultiple; major: AtrMultiple };
  equalLevels: { toleranceAtr: AtrMultiple; minSeparationBars: number };
  trendline: { minTouches: number; toleranceAtr: AtrMultiple };
  range: { minBars: number; maxHeightAtr: AtrMultiple };
  displacement: {
    minBodyAtr: AtrMultiple;
    /** Close must sit in the outer fraction of the bar's range, e.g. 0.25. */
    closeInOuterFraction: Fraction;
  };
  fvg: { minGapAtr: AtrMultiple };
  orderBlock: { zoneFrom: 'body' | 'wick'; requireStructureBreak: boolean };
  liquidityVoid: { minBars: number; maxOverlapFraction: Fraction };
  /** Round-number spacing per asset class for the round-number pool type. */
  roundNumberStep: Partial<Record<AssetClass, Price>>;
}

export interface SweepRule {
  minPenetrationAtr: AtrMultiple;
  maxPenetrationAtr: AtrMultiple;
  maxBarsToReject: number;
  requireDisplacementOrMss: boolean;
  tiers: LiquidityTier[];
}

export interface GrabRule {
  maxPenetrationAtr: AtrMultiple;
  maxBars: number;
  tiers: LiquidityTier[];
}

export interface ReclaimRule {
  minClosesBeyond: number;
  maxClosesBeyond: number;
  maxBarsToReturn: number;
  requireRetestHold: boolean;
}

export interface BreakoutRule {
  minClosesBeyond: number;
  requireDisplacement: boolean;
  noReturnWithinBars: number;
  farSideRetestCounts: boolean;
}

export interface ClassificationParams {
  /** Window W in bars after penetration used to resolve an interaction. */
  windowBars: number;
  mssWindowBars: number;
  displacementWindowBars: number;
  sweep: SweepRule;
  grab: GrabRule;
  reclaim: ReclaimRule;
  breakout: BreakoutRule;
  hybrid: { maxSequenceGapBars: number };
  /** Confidence below this margin marks a label ambiguous. */
  ambiguityMargin: Fraction;
}

export interface LiquidityScoreWeights {
  touches: number;
  equality: number;
  age: number;
  htfSignificance: number;
  sessionSignificance: number;
  roundNumber: number;
  stacking: number;
}

/** Thresholds behind the 14 market-condition labels (Blueprint §13.6). */
export interface ConditionThresholds {
  efficiencyLookbackBars: number;
  trendingMinEfficiency: Fraction;
  sidewaysMaxEfficiency: Fraction;
  volatileMinAtrPercentile: Percent;
  volatileMaxEfficiency: Fraction;
  highVolatilityMinAtrPercentile: Percent;
  lowVolatilityMaxAtrPercentile: Percent;
  atrShortPeriod: number;
  atrLongPeriod: number;
  atrPercentileLookbackBars: number;
  compressionMaxAtrRatio: number;
  compressionMinBars: number;
  expansionMinAtrRatio: number;
  trendMeanPeriod: number;
  newsWindowMinutes: number;
  sessionOpenMinutes: number;
  crisisMinAtrPercentile: Percent;
  divergenceMinCorrelation: number;
}

export interface RulebookOverride {
  detection?: Partial<Pick<DetectionParams, 'equalLevels' | 'displacement' | 'fvg' | 'trendline' | 'range'>>;
  classification?: Partial<Pick<ClassificationParams, 'sweep' | 'grab' | 'reclaim' | 'breakout'>>;
}

export interface Rulebook {
  /** Semantic version, e.g. "1.0.0". */
  version: string;
  effectiveFrom: IsoDate;
  notes: string | null;
  detection: DetectionParams;
  classification: ClassificationParams;
  liquidityScore: LiquidityScoreWeights;
  conditions: ConditionThresholds;
  instrumentOverrides: Partial<Record<InstrumentProfileId, RulebookOverride>>;
}
