/**
 * Guide chunks (Phase 14): every concept's teaching content in the artifact document model, compiled once per library
 * and loaded by the artifact builder when a guide, a study note or a playbook book is generated. Each concept carries
 * its definition, institutional objective, smart money narrative, mechanics, conditions, timeframes, the ten study
 * examples, the worked risk example and a printable chart of its clean example.
 */

import type { ConceptFamily, LibraryId, MarketCondition, TimeframeId } from '@/engines/core';
import type { Block, ChartFigure, Inline } from '@/engines/artifacts/types';
import type { StudyGuide } from './study-types';

export interface GuideModel {
  bias: string;
  setup: string;
  entry: string;
  entryType: string;
  /** Typical reward to risk, in R. */
  rr: [number, number];
  window: Block[];
  checklist: Inline[][];
  stop: Block[];
  target: Block[];
}

export interface GuideGrading {
  upgradesId: string;
  upgradesTitle: string;
  windows: string[];
  /** Labels of the factors this model adds as gates. */
  requires: string[];
  curated: { label: string; grade: string | null }[];
}

export interface GuideConcept {
  id: string;
  title: string;
  library: LibraryId;
  libraryLabel: string;
  family: ConceptFamily;
  familyLabel: string;
  aliases: string[];
  summary: string;
  /** Classification, intent, tiers, difficulty, time, domains. */
  facts: { label: string; value: string }[];
  definition: Block[];
  intentLabel: string;
  objective: Block[];
  smartMoney: Block[];
  mechanics: { key: string; title: string; blocks: Block[] }[];
  profile: { candle: Block[]; structure: Block[] };
  failures: Block[][];
  keyPoints: Block[];
  misconceptions: Block[];
  relationships: { key: string; label: string; blocks: Block[] }[];
  conditions: { id: MarketCondition; label: string; tier: string; behaviour: Inline[]; risk: Inline[] }[];
  mtf: { timeframe: TimeframeId; role: string; blocks: Block[] }[];
  curated: { archetype: string; label: string; condition: string; timeframe: string; objective: string }[];
  study: StudyGuide;
  figure: { title: string; caption: string; figure: ChartFigure } | null;
  model: GuideModel | null;
  grading: GuideGrading | null;
  related: { id: string; title: string }[];
  prerequisites: { id: string; title: string }[];
  lookalikes: { title: string; verdict: Inline[] }[];
}

export interface GuideChunk {
  library: LibraryId;
  concepts: GuideConcept[];
}

/** What reports need about every concept (domains, prerequisites, class) and the house rubric, in one small file. */
export interface GuideCatalog {
  concepts: {
    id: string;
    title: string;
    library: LibraryId;
    domains: string[];
    prerequisites: string[];
    classification: string;
  }[];
  rubric: {
    version: string;
    factors: { id: string; group: string; label: string; weight: number; gate: boolean; rule: string }[];
    grades: { grade: string; minScore: number; maxMissedGates: number; meaning: string }[];
  } | null;
}

export interface GuideChunkIndex {
  libraries: Record<LibraryId, string>;
  /** The concept catalog and rubric for the artifact builder. */
  catalog: string;
  concepts: number;
  figures: number;
}
