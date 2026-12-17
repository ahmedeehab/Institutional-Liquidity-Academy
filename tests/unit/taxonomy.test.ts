/**
 * The canonical vocabularies must match the counts in the specification.
 */

import { describe, expect, it } from 'vitest';
import {
  ADVANCED_LIQUIDITY_CONCEPTS,
  COMPARISON_DIMENSIONS,
  COMPARISON_PAIRS,
  COMPARISON_PAIR_IDS,
  CURRICULUM_TRACK_IDS,
  DOMAIN_IDS,
  ENGINEERED_LIQUIDITY_CONCEPTS,
  EXAMPLE_ARCHETYPES,
  FRAMEWORK_CONCEPT_IDS,
  LIQUIDITY_CLASSES,
  LIBRARY_FAMILIES,
  LIBRARY_IDS,
  LIQUIDITY_CREATION_MODELS,
  MANIPULATION_MODELS,
  CANDLE_BEHAVIOR_CONCEPTS,
  MARKET_STRUCTURE_CONCEPTS,
  PRICE_ACTION_CONCEPT_GROUPS,
  PRICE_ACTION_CONCEPT_IDS,
  PRICE_DELIVERY_ARRAY_CONCEPTS,
  PRICE_PATTERN_CONCEPTS,
  libraryOfFamily,
  lookalikePairId,
  parseLookalikePairId,
  MARKET_CONDITIONS,
  MTF_RELATIONSHIPS,
  TIMEFRAMES,
  TIMEFRAME_IDS,
} from '@/engines/core';

const unique = (values: readonly string[]) => new Set(values).size === values.length;

describe('specification vocabularies', () => {
  it('has the 56 framework concepts in four families', () => {
    expect(ENGINEERED_LIQUIDITY_CONCEPTS).toHaveLength(20);
    expect(LIQUIDITY_CREATION_MODELS).toHaveLength(12);
    expect(MANIPULATION_MODELS).toHaveLength(11);
    expect(ADVANCED_LIQUIDITY_CONCEPTS).toHaveLength(13);
    expect(FRAMEWORK_CONCEPT_IDS).toHaveLength(56);
    expect(unique(FRAMEWORK_CONCEPT_IDS)).toBe(true);
  });

  it('has the 37 price action concepts in four groups, apart from the framework', () => {
    expect(MARKET_STRUCTURE_CONCEPTS).toHaveLength(16);
    expect(CANDLE_BEHAVIOR_CONCEPTS).toHaveLength(8);
    expect(PRICE_DELIVERY_ARRAY_CONCEPTS).toHaveLength(6);
    expect(PRICE_PATTERN_CONCEPTS).toHaveLength(7);
    expect(PRICE_ACTION_CONCEPT_IDS).toHaveLength(37);
    expect(unique(PRICE_ACTION_CONCEPT_IDS)).toBe(true);
    expect(PRICE_ACTION_CONCEPT_IDS.filter((id) => (FRAMEWORK_CONCEPT_IDS as readonly string[]).includes(id))).toEqual(
      [],
    );
    expect(Object.values(PRICE_ACTION_CONCEPT_GROUPS).flat()).toEqual([...PRICE_ACTION_CONCEPT_IDS]);
  });

  it('assigns every library family to exactly one library', () => {
    const families = LIBRARY_IDS.flatMap((library) => [...LIBRARY_FAMILIES[library]]);
    expect(unique(families)).toBe(true);
    for (const library of LIBRARY_IDS)
      for (const family of LIBRARY_FAMILIES[library]) expect(libraryOfFamily(family)).toBe(library);
    expect(Object.keys(PRICE_ACTION_CONCEPT_GROUPS)).toEqual([...LIBRARY_FAMILIES['price-action']]);
    expect(libraryOfFamily('execution')).toBeNull();
  });

  it('round-trips lookalike pair ids', () => {
    expect(lookalikePairId('triangles', 'wedges')).toBe('triangles-vs-wedges');
    expect(parseLookalikePairId('break-of-structure-vs-change-of-character')).toEqual([
      'break-of-structure',
      'change-of-character',
    ]);
    expect(parseLookalikePairId('triangles')).toBeNull();
    for (const id of [...FRAMEWORK_CONCEPT_IDS, ...PRICE_ACTION_CONCEPT_IDS]) expect(id).not.toContain('-vs-');
  });

  it('has the spec counts for every other dimension', () => {
    expect(DOMAIN_IDS).toHaveLength(13);
    expect(MARKET_CONDITIONS).toHaveLength(14);
    expect(EXAMPLE_ARCHETYPES).toHaveLength(9);
    expect(TIMEFRAME_IDS).toHaveLength(8);
    expect(LIQUIDITY_CLASSES).toHaveLength(5);
    expect(COMPARISON_PAIRS).toHaveLength(6);
    expect(COMPARISON_DIMENSIONS).toHaveLength(10);
    expect(MTF_RELATIONSHIPS).toHaveLength(6);
    expect(CURRICULUM_TRACK_IDS).toHaveLength(10);
  });

  it('keeps comparison pair ids in step with the pair table', () => {
    expect(COMPARISON_PAIRS.map((pair) => pair.id)).toEqual([...COMPARISON_PAIR_IDS]);
    for (const pair of COMPARISON_PAIRS) expect(pair.id).toBe(`${pair.a}-vs-${pair.b}`);
  });

  it('orders timeframes from highest to lowest', () => {
    TIMEFRAME_IDS.forEach((id, index) => expect(TIMEFRAMES[id].rank).toBe(index));
  });
});
