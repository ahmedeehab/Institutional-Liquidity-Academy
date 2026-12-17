/**
 * Build-time access to the compiled libraries (src/generated/content). Server components and generateStaticParams
 * only: it reads files, so never import it from a client component.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ComparisonPairId, LibraryId, MarketCondition } from '@/engines/core';
import type { ContentNode } from '@/engines/content';
import { scenarioInputsFrom, type ScenarioInputs } from '@/engines/scenario/examples';
import type { CompiledConceptBundle, ConceptCard, LibraryIndex } from './library-types';

const ROOT = join(process.cwd(), 'src', 'generated', 'content');

let index: LibraryIndex | null = null;
const bundles = new Map<string, CompiledConceptBundle>();

/** The library index: concept cards, conditions, archetypes, comparisons, glossary and rulebook. */
export function libraryIndex(): LibraryIndex {
  index ??= JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8')) as LibraryIndex;
  return index;
}

export function conceptBundle(conceptId: string): CompiledConceptBundle | null {
  const cached = bundles.get(conceptId);
  if (cached) return cached;
  if (!libraryIndex().concepts.some((card) => card.id === conceptId)) return null;
  const bundle = JSON.parse(readFileSync(join(ROOT, 'concepts', `${conceptId}.json`), 'utf8')) as CompiledConceptBundle;
  bundles.set(conceptId, bundle);
  return bundle;
}

export function conceptCards(): ConceptCard[] {
  return libraryIndex().concepts;
}

/** The concept cards of one library, in framework order. */
export function libraryCards(library: LibraryId): ConceptCard[] {
  return libraryIndex().concepts.filter((card) => card.library === library);
}

/** How many lookalike pairs include at least one concept of the library. */
export function libraryLookalikeCount(library: LibraryId): number {
  const ids = new Set(libraryCards(library).map((card) => card.id));
  return libraryIndex().lookalikes.filter((pair) => ids.has(pair.a) || ids.has(pair.b)).length;
}

export function conceptCard(conceptId: string): ConceptCard | null {
  return libraryIndex().concepts.find((card) => card.id === conceptId) ?? null;
}

/** Compiled Markdown from the index (conditions, archetypes, comparisons, glossary), or []. */
export function indexMarkdown(key: string): ContentNode[] {
  return libraryIndex().md[key] ?? [];
}

export function conditionDefinition(condition: MarketCondition) {
  return libraryIndex().conditions.find((definition) => definition.id === condition) ?? null;
}

export function comparisonMatrix(pair: ComparisonPairId) {
  return libraryIndex().comparisons.matrices[pair] ?? null;
}

/** Everything the client-side scenario generator needs besides the recipe. */
export function scenarioInputs(): ScenarioInputs {
  return scenarioInputsFrom(libraryIndex());
}
