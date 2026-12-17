/**
 * The compiled Price Action Library: the 30 concepts in their families, their lookalike comparisons, glossary links,
 * and what their generated examples draw (patterns, delivery arrays, structure labels).
 */

import { describe, expect, it } from 'vitest';
import {
  COMPARISON_DIMENSIONS,
  PRICE_ACTION_CONCEPT_GROUPS,
  PRICE_ACTION_CONCEPT_IDS,
  type PdArrayType,
  type PricePatternId,
} from '@/engines/core';
import { lookalikeComparison, lookalikesOf } from '@/features/compare/lookalikes.server';
import { conceptBundle as bundle, libraryIndex as index, curatedExample } from '../helpers/library';

const PATTERNS: Partial<Record<string, PricePatternId>> = {
  'candle-anatomy': 'power-of-three',
  'rejection-wicks': 'pin-bar',
  'engulfing-candles': 'engulfing',
  'inside-bars': 'inside-bar',
  'outside-bars': 'outside-bar',
  'doji-indecision': 'doji',
  'star-reversals': 'star',
  'candle-range-theory': 'candle-range',
  'rejection-blocks': 'pin-bar',
  'head-and-shoulders': 'head-and-shoulders',
  'triple-tops-bottoms': 'triple-top',
  triangles: 'triangle',
  wedges: 'wedge',
  'flags-pennants': 'flag',
  quasimodo: 'quasimodo',
  'three-drives': 'three-drives',
};

const ARRAYS: Partial<Record<string, PdArrayType>> = {
  'balanced-price-range': 'bpr',
  'volume-imbalances': 'volume-imbalance',
  'opening-gaps': 'ndog',
  'rejection-blocks': 'rejection-block',
  'propulsion-blocks': 'propulsion-block',
  'consequent-encroachment': 'fvg',
};

describe('price action coverage', () => {
  it('compiles the 30 concepts into the price action library, each in its family', () => {
    const cards = index.concepts.filter((card) => card.library === 'price-action');
    expect(cards.map((card) => card.id).sort()).toEqual([...PRICE_ACTION_CONCEPT_IDS].sort());
    for (const [family, ids] of Object.entries(PRICE_ACTION_CONCEPT_GROUPS))
      for (const id of ids) expect(cards.find((card) => card.id === id)?.family, id).toBe(family);
  });

  it('describes candle and structure behaviour for every concept', () => {
    for (const id of PRICE_ACTION_CONCEPT_IDS) {
      const { md } = bundle(id);
      expect(md['profile.candle']?.length, id).toBeGreaterThan(0);
      expect(md['profile.structure']?.length, id).toBeGreaterThan(0);
    }
  });

  it('is reachable from the glossary: every concept is linked from at least one term', () => {
    const linked = new Set(index.glossary.flatMap((term) => term.relatedConceptIds));
    for (const id of PRICE_ACTION_CONCEPT_IDS) expect(linked.has(id), id).toBe(true);
  });
});

describe('lookalike comparisons', () => {
  it('compares every price action concept with at least one lookalike', () => {
    for (const id of PRICE_ACTION_CONCEPT_IDS) expect(lookalikesOf(id).length, id).toBeGreaterThan(0);
  });

  it('has unique pairs of two different, existing concepts, each with a verdict', () => {
    const ids = new Set(index.concepts.map((card) => card.id));
    const pairs = index.lookalikes;
    expect(new Set(pairs.map((pair) => pair.id)).size).toBe(pairs.length);
    expect(new Set(pairs.map((pair) => [pair.a, pair.b].sort().join('|'))).size).toBe(pairs.length);
    for (const pair of pairs) {
      expect(pair.a).not.toBe(pair.b);
      expect(ids.has(pair.a) && ids.has(pair.b), pair.id).toBe(true);
      expect(pair.id).toBe(`${pair.a}-vs-${pair.b}`);
      expect(index.md[`lookalike.${pair.id}.verdict`]?.length, pair.id).toBeGreaterThan(0);
    }
  });

  it('fills the ten dimensions from each concept’s own content, the class profile only for the liquidity objective', () => {
    for (const pair of index.lookalikes) {
      const comparison = lookalikeComparison(pair.id);
      expect(comparison, pair.id).not.toBeNull();
      for (const side of [comparison!.a, comparison!.b]) {
        for (const dimension of COMPARISON_DIMENSIONS) {
          const cell = side.cells[dimension];
          expect(cell.nodes.length + (cell.failures?.length ?? 0), `${pair.id} ${dimension}`).toBeGreaterThan(0);
          if (dimension !== 'liquidity-objective') expect(cell.source, `${side.card.id} ${dimension}`).toBe('concept');
        }
      }
    }
  });
});

describe('price action examples', () => {
  it('draws each candle formation and chart pattern on its clean example, and passes QA', () => {
    for (const [id, patternId] of Object.entries(PATTERNS)) {
      const scenario = curatedExample(id);
      expect(scenario.qa.passed, id).toBe(true);
      const drawn = scenario.groundTruth.annotations.filter((annotation) => annotation.kind === 'pattern');
      expect(
        drawn.some((annotation) => annotation.patternId === patternId),
        `${id} draws ${patternId}`,
      ).toBe(true);
    }
  });

  it('marks the delivery array each array concept is about', () => {
    for (const [id, arrayType] of Object.entries(ARRAYS)) {
      const scenario = curatedExample(id);
      const zones = scenario.groundTruth.annotations.filter((annotation) => annotation.kind === 'pd-array');
      expect(
        zones.some((annotation) => annotation.arrayType === arrayType),
        `${id} marks ${arrayType}`,
      ).toBe(true);
    }
  });

  it('labels swings and names structure breaks on structure examples', () => {
    const scenario = curatedExample('break-of-structure');
    const structure = scenario.groundTruth.annotations.filter((annotation) => annotation.kind === 'structure');
    const labels = structure.map((annotation) => annotation.labels.short);
    expect(labels).toContain('BOS');
    expect(labels.some((label) => ['HH', 'HL', 'LH', 'LL'].includes(label))).toBe(true);
    expect(curatedExample('market-structure-shift').groundTruth.annotations.map((a) => a.labels.short)).toContain(
      'MSS',
    );
  });
});
