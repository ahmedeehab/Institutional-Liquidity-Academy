/**
 * The study guide shapes shared by the builder (study-guide.ts: the concept pages at build time and the artifact guide
 * chunks), the page sections and the artifact templates. Types and constants only, so client code can import them.
 */

import type { ExampleArchetype, MarketCondition, ReliabilityTier, TimeframeId } from '@/engines/core';

/** The account the worked risk example sizes for. */
export const STUDY_ACCOUNT = { balance: 10_000, riskPercent: 1, currency: 'USD' } as const;

export const STUDY_EXAMPLE_KINDS = [
  'bullish',
  'bearish',
  'consolidation',
  'trending',
  'volatile',
  'failed',
  'trap',
  'multi-timeframe',
  'real-market',
  'risk',
] as const;
export type StudyExampleKind = (typeof STUDY_EXAMPLE_KINDS)[number];

export interface StudyExample {
  kind: StudyExampleKind;
  label: string;
  /** The example cell it opens, or null for the two sections on the page itself. */
  cell: { archetype: ExampleArchetype; condition: MarketCondition } | null;
  /** In-page anchor for the walkthrough and the risk example. */
  anchor: string | null;
  tier: ReliabilityTier | null;
  text: string;
}

export interface StudyRisk {
  instrument: string;
  timeframe: TimeframeId;
  direction: 'long' | 'short';
  entry: string;
  stop: string;
  target: string;
  stopDistance: string;
  stopTicks: number;
  reward: number;
  quantity: number;
  quantityUnit: string;
  riskAmount: number;
  rewardAmount: number;
  warnings: string[];
}

export interface StudyGuide {
  narrative: { instrument: string; timeframe: TimeframeId; condition: MarketCondition; steps: string[] } | null;
  examples: StudyExample[];
  /** Null when the clean example carries no trade plan: the concept is context traded through a model. */
  risk: StudyRisk | null;
  /** The session window the concept's main run is anchored to, if any. */
  window: string | null;
  /** The timeframes that matter, from the concept's own timeframe profile (highest first). */
  timeframes: { timeframe: TimeframeId; role: string; note: string }[];
}
