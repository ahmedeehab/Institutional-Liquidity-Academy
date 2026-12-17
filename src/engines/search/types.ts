/**
 * Search engine: offline full-text search over content and user data (Blueprint §19).
 */

import type { ConceptFamily, LiquidityClass, MarketCondition, ProfileId, TimeframeId, UtcMs } from '../core';

export const SEARCH_DOC_TYPES = [
  'concept',
  'lesson',
  'term',
  'comparison',
  'condition',
  'playbook-template',
  'journal-entry',
  'note',
  'playbook',
  'user-card',
  'bookmark',
] as const;
export type SearchDocType = (typeof SEARCH_DOC_TYPES)[number];

export interface SearchFacets {
  family: ConceptFamily | null;
  classification: LiquidityClass | null;
  conditions: MarketCondition[];
  timeframes: TimeframeId[];
}

export interface SearchDocument {
  /** Unique across both indexes, e.g. "concept:liquidity-sweeps". */
  id: string;
  type: SearchDocType;
  title: string;
  aliases: string[];
  headings: string[];
  summary: string;
  body: string;
  tags: string[];
  facets: SearchFacets;
  href: string;
  updatedAt: UtcMs;
  /** Set for user documents only. */
  profileId: ProfileId | null;
}

export interface SearchQuery {
  text: string;
  types: SearchDocType[] | null;
  facets: Partial<SearchFacets>;
  limit: number;
  profileId: ProfileId | null;
}

export interface SearchHit {
  id: string;
  type: SearchDocType;
  title: string;
  href: string;
  score: number;
  /** Matched terms per field, for highlighting. */
  match: Record<string, string[]>;
  snippet: string | null;
}

export interface FacetCount {
  value: string;
  count: number;
}

export interface SearchResults {
  query: SearchQuery;
  groups: { type: SearchDocType; hits: SearchHit[] }[];
  facets: Record<keyof SearchFacets, FacetCount[]>;
  /** Exact alias match promoted to the top, e.g. "IFVG". */
  exactMatch: SearchHit | null;
  tookMs: number;
}

/** Alias groups, built from glossary aliases, e.g. ["stop hunt", "liquidity sweep", "turtle soup"]. */
export type SynonymGroups = string[][];

export interface IndexConfig {
  fields: (keyof SearchDocument)[];
  storeFields: (keyof SearchDocument)[];
  boosts: Partial<Record<keyof SearchDocument, number>>;
  fuzzy: number;
  prefix: boolean;
  /** Tokens kept whole, e.g. "BSL", "FVG", "CHoCH". */
  protectedTokens: string[];
}
