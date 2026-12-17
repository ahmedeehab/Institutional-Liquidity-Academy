/**
 * Lookalike comparisons (content/comparisons/lookalikes.yaml): two concepts that look alike on a chart, compared on
 * the ten comparison dimensions. Every cell comes from the concept's own content: its intent, candle and structure
 * profiles, mechanics and failure characteristics. Where a concept says nothing of its own on a dimension, its class's
 * text from the class comparison matrix stands in, and the cell says so. Server only (reads the compiled content).
 */

import { conceptBundle, conceptCard, libraryIndex } from '@/content-runtime/library.server';
import type { CompiledConceptBundle, ConceptCard, LookalikePair } from '@/content-runtime/library-types';
import {
  COMPARISON_DIMENSIONS,
  COMPARISON_PAIRS,
  LIBRARY_FAMILIES,
  LIBRARY_IDS,
  type BaseLiquidityClass,
  type ComparisonDimension,
  type ConceptFamily,
  type LibraryId,
} from '@/engines/core';
import type { ContentNode } from '@/engines/content';

export interface LookalikeCell {
  nodes: ContentNode[];
  /** Failure signals with their explanations (the failure-conditions dimension). */
  failures?: { signal: string; nodes: ContentNode[] }[];
  /** 'class' when the concept has no text of its own on the dimension and its class profile stands in. */
  source: 'concept' | 'class';
  sourceClass: BaseLiquidityClass;
}

export interface LookalikeSide {
  card: ConceptCard;
  bundle: CompiledConceptBundle;
  cells: Record<ComparisonDimension, LookalikeCell>;
}

export interface LookalikeComparison {
  pair: LookalikePair;
  title: string;
  verdict: ContentNode[];
  a: LookalikeSide;
  b: LookalikeSide;
}

/** Where each dimension comes from in a compiled concept bundle. */
const CONCEPT_KEYS: Partial<Record<ComparisonDimension, string>> = {
  'smart-money-objective': 'intentNote',
  'candle-behavior': 'profile.candle',
  'structure-behavior': 'profile.structure',
  confirmation: 'mechanics.confirmation',
  invalidation: 'mechanics.invalidation',
  entry: 'mechanics.entry',
  'stop-placement': 'mechanics.stop',
  'target-logic': 'mechanics.targets',
};

/** The class whose profile stands in for a concept: its primary class, or the first step of a hybrid. */
function baseClass(bundle: CompiledConceptBundle): BaseLiquidityClass {
  const { primary, hybridSequence } = bundle.concept.classification;
  return primary === 'hybrid' ? (hybridSequence?.[0] ?? 'sweep') : primary;
}

function classText(cls: BaseLiquidityClass, dimension: ComparisonDimension): ContentNode[] {
  const md = libraryIndex().md;
  for (const pair of COMPARISON_PAIRS) {
    if (pair.a === cls) return md[`compare.${pair.id}.${dimension}.a`] ?? [];
    if (pair.b === cls) return md[`compare.${pair.id}.${dimension}.b`] ?? [];
  }
  return [];
}

function side(conceptId: string): LookalikeSide | null {
  const card = conceptCard(conceptId);
  const bundle = conceptBundle(conceptId);
  if (!card || !bundle) return null;
  const sourceClass = baseClass(bundle);
  const cell = (dimension: ComparisonDimension): LookalikeCell => {
    if (dimension === 'failure-conditions') {
      const failures = bundle.concept.classification.failureCharacteristics.map((failure, index) => ({
        signal: failure.signal,
        nodes: bundle.md[`failure.${index}`] ?? [],
      }));
      if (failures.length > 0) return { nodes: [], failures, source: 'concept', sourceClass };
    } else {
      const key = CONCEPT_KEYS[dimension];
      const nodes = key ? bundle.md[key] : undefined;
      if (nodes && nodes.length > 0) return { nodes, source: 'concept', sourceClass };
    }
    return { nodes: classText(sourceClass, dimension), source: 'class', sourceClass };
  };
  const cells = Object.fromEntries(COMPARISON_DIMENSIONS.map((dimension) => [dimension, cell(dimension)])) as Record<
    ComparisonDimension,
    LookalikeCell
  >;
  return { card, bundle, cells };
}

export function lookalikePairs(): LookalikePair[] {
  return libraryIndex().lookalikes;
}

/** The lookalike pairs a concept takes part in. */
export function lookalikesOf(conceptId: string): LookalikePair[] {
  return lookalikePairs().filter((pair) => pair.a === conceptId || pair.b === conceptId);
}

export function lookalikeComparison(pairId: string): LookalikeComparison | null {
  const pair = lookalikePairs().find((item) => item.id === pairId);
  if (!pair) return null;
  const a = side(pair.a);
  const b = side(pair.b);
  if (!a || !b) return null;
  return {
    pair,
    title: `${a.card.title} vs ${b.card.title}`,
    verdict: libraryIndex().md[`lookalike.${pair.id}.verdict`] ?? [],
    a,
    b,
  };
}

/**
 * Every lookalike comparison, grouped for the compare page under the family of its more specific concept: the later
 * a concept's library comes in LIBRARY_IDS, the more specific it is (an A+ model over the entry model it upgrades, an
 * inducement concept over a liquidity concept). Groups follow the library order, then the family order.
 */
export function lookalikeGroups(): { family: ConceptFamily; items: LookalikeComparison[] }[] {
  const comparisons = lookalikePairs()
    .map((pair) => lookalikeComparison(pair.id))
    .filter((item) => item !== null);
  const rank = (library: LibraryId | null) => (library ? LIBRARY_IDS.indexOf(library) : -1);
  const familyOf = (item: LookalikeComparison): ConceptFamily =>
    rank(item.b.card.library) > rank(item.a.card.library) ? item.b.card.family : item.a.card.family;
  return LIBRARY_IDS.flatMap((library) => LIBRARY_FAMILIES[library])
    .map((family) => ({ family, items: comparisons.filter((item) => familyOf(item) === family) }))
    .filter((group) => group.items.length > 0);
}
