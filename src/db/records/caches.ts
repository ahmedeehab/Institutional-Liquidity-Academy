/**
 * Least-recently-used caches for generated scenarios and analysis results (150 MB shared cap).
 */

import type { HexHash, RecipeId, Seed, TimeframeId, UtcMs } from '@/engines/core';

export interface ScenarioCacheRecord {
  key: HexHash;
  recipeId: RecipeId;
  seed: Seed;
  generatorVersion: string;
  rulebookVersion: string;
  /** Compressed ScenarioBundle. */
  bundle: ArrayBuffer;
  sizeBytes: number;
  createdAt: UtcMs;
  lastAccessed: UtcMs;
}

export interface AnalysisCacheRecord {
  key: HexHash;
  sourceKey: string;
  timeframe: TimeframeId;
  rulebookVersion: string;
  configHash: HexHash;
  /** Compressed DetectionResult plus classifications. */
  results: ArrayBuffer;
  sizeBytes: number;
  createdAt: UtcMs;
  lastAccessed: UtcMs;
}
