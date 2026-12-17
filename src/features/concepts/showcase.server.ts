/**
 * The generated example that shows a market condition: a liquidity concept that is highly reliable there, its curated
 * example for that condition when it has one, otherwise its clean example moved into the condition. Shared by the
 * condition pages and the condition lessons, so both show the same market. Server only.
 */

import { conceptCards } from '@/content-runtime/library.server';
import type { ExampleArchetype, MarketCondition, ReliabilityTier } from '@/engines/core';
import type { ExampleViewerProps } from './components/example-viewer';
import { conceptPageData, type ConceptPageData } from './server';

export interface ConditionShowcase {
  data: ConceptPageData;
  archetype: ExampleArchetype;
  slots: ExampleViewerProps['slots'];
}

const TIER_ORDER: Record<ReliabilityTier, number> = { high: 0, moderate: 1, low: 2 };

export function conditionShowcase(condition: MarketCondition): ConditionShowcase | null {
  // The most reliable liquidity concept in the condition, alphabetically first among equals.
  const [concept] = conceptCards()
    .filter((card) => card.library === 'liquidity')
    .sort(
      (a, b) =>
        TIER_ORDER[a.conditionTiers[condition]] - TIER_ORDER[b.conditionTiers[condition]] ||
        a.title.localeCompare(b.title),
    );
  const data = concept ? conceptPageData(concept.id) : null;
  if (!data) return null;
  const curated = data.bundle.concept.examples.find((slot) => slot.condition === condition);
  const archetype = curated?.archetype ?? 'clean';
  return {
    data,
    archetype,
    slots: data.bundle.concept.examples.map((slot) =>
      slot.archetype === archetype ? { ...slot, condition, seeds: curated ? slot.seeds : [] } : slot,
    ),
  };
}
