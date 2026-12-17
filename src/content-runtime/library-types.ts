/**
 * Compiled library content: what scripts/content/build.ts writes to src/generated/content (read by the concept,
 * comparison, condition, glossary and lab pages at build time) and the lab chunks it writes to public/generated/lab
 * (read by the lab player in the browser).
 */

import type {
  ConceptFamily,
  DomainId,
  LibraryId,
  LookalikePairId,
  ExampleArchetype,
  InstitutionalIntent,
  LiquidityClass,
  MarketCondition,
  ReliabilityTier,
  Rulebook,
  TimeframeId,
} from '@/engines/core';
import type {
  ArchetypeDefinition,
  ComparisonMatrixFile,
  Concept,
  ContentNode,
  Domain,
  ExampleSlot,
  FlashcardItem,
  GlossaryTerm,
  MarketConditionDefinition,
  PlaybookTemplate,
  QuestionItem,
} from '@/engines/content';
import type { GradingRubric, ModelGrading, SetupGrade } from '@/engines/grading/types';
import type { LabId, LabLevel } from '@/engines/lab/types';
import type { ScenarioInputs } from '@/engines/scenario/examples';
import type { ScenarioRecipe } from '@/engines/scenario';
import type { CoverageReport } from './types';
import type { GuideChunkIndex } from './guide-types';

/** Markdown fields compiled to render trees, keyed by field path (e.g. "mechanics.entry"). */
export type CompiledMarkdown = Record<string, ContentNode[]>;

/** How an entry model is executed (Entry Models library): its prose lives in `md` under `model.*`. */
export interface EntryModelProfile {
  /** The timeframe for bias, the one the setup forms on, and the one the entry is taken on. */
  timeframes: { bias: string; setup: string; entry: string };
  /** A resting limit in the zone, a confirmation on the entry timeframe first, or a market order on a close. */
  entryType: 'limit' | 'confirmation' | 'market';
  /** Number of checklist steps (`model.checklist.0` …). */
  checklist: number;
  /** Typical reward to risk, in R. */
  rr: [number, number];
}

/** A+ Trade Models: the model's own requirements on top of the house rubric, and how its curated examples grade. */
export interface CompiledModelGrading extends ModelGrading {
  /** Grade of each curated example, by archetype; null when the example has no trade plan. */
  curated: Partial<Record<ExampleArchetype, SetupGrade | null>>;
}

export interface CompiledConceptBundle {
  concept: Concept;
  md: CompiledMarkdown;
  recipe: ScenarioRecipe;
  questions: QuestionItem[];
  cards: FlashcardItem[];
  /** Entry Models and A+ Trade Models: how the model is executed. */
  model?: EntryModelProfile;
  /** A+ Trade Models only: how the model is graded. */
  grading?: CompiledModelGrading;
}

/** What a library card needs; no Markdown, so it can ship to the client cheaply. */
export interface ConceptCard {
  id: string;
  slug: string;
  title: string;
  aliases: string[];
  family: ConceptFamily;
  /** The library that shows the concept (null for families no library shows yet). */
  library: LibraryId | null;
  domainIds: DomainId[];
  summary: string;
  classification: LiquidityClass;
  hybridSequence: string[] | null;
  intent: InstitutionalIntent;
  probabilityTier: ReliabilityTier;
  reliabilityTier: ReliabilityTier;
  volatilityRegime: 'low' | 'normal' | 'high' | 'any';
  difficulty: number;
  estimatedMinutes: number;
  prerequisites: string[];
  related: string[];
  /** Reliability tier in each market condition, for the library heat strip. */
  conditionTiers: Record<MarketCondition, ReliabilityTier>;
  exampleCount: number;
  questionCount: number;
  cardCount: number;
  /** The Learning Lab exercises the concept supports: those its recipe allows and most of its curated examples build. */
  labs: LabId[];
}

/**
 * Two concepts that look alike on a chart, compared side by side on the ten comparison dimensions. The cells come
 * from each concept's own content (intent, mechanics, failures, candle and structure behaviour); the verdict, compiled
 * at md[`lookalike.<id>.verdict`], says how to tell them apart.
 */
export interface LookalikePair {
  id: LookalikePairId;
  a: string;
  b: string;
}

export interface LibraryIndex {
  contentVersion: string;
  generatedAt: number;
  generatorVersion: string;
  rulebook: Rulebook;
  /** The house A+ rubric; each factor's rule is at md[`grading.factor.<id>`], each grade's meaning at md[`grading.grade.<grade>`]. */
  grading: GradingRubric | null;
  domains: Domain[];
  conditions: MarketConditionDefinition[];
  archetypes: ArchetypeDefinition[];
  comparisons: ComparisonMatrixFile;
  lookalikes: LookalikePair[];
  glossary: GlossaryTerm[];
  concepts: ConceptCard[];
  /** Compiled Markdown for conditions, archetypes, comparisons and glossary, keyed by path. */
  md: CompiledMarkdown;
  coverage: CoverageReport;
  /** Example slots per concept with their QA-passed seeds (for quizzes and pinned charts). */
  exampleSeeds: Record<string, Partial<Record<ExampleArchetype, number[]>>>;
  /** The Learning Lab: its labs and levels (instructions at md[`lab.<id>.instructions`], `.scoring`, `.tip`) and chunks. */
  lab: LabCatalog | null;
  /** Starter playbooks; each description is at md[`playbook-template.<id>.description`]. */
  playbookTemplates: PlaybookTemplate[];
  /** Runtime chunks for quizzes, flashcards, assessments and search (v1.0). */
  practice: PracticeChunkIndex | null;
  /** Artifact guide chunks (Phase 14); null before the first compile. */
  guides: GuideChunkIndex | null;
}

/**
 * Runtime content for the quiz, flashcard and assessment players, served from public/generated/practice/ under hashed
 * names: one file per library with every concept's questions, cards and their compiled Markdown, and the search index.
 */
export interface PracticeChunkIndex {
  libraries: Record<LibraryId, string>;
  search: string;
  counts: { questions: number; textQuestions: number; cards: number; searchEntries: number };
}

export interface PracticeConceptChunk {
  id: string;
  title: string;
  family: ConceptFamily;
  library: LibraryId;
  questions: QuestionItem[];
  cards: FlashcardItem[];
  /** Compiled Markdown of the questions and cards: `question.<id>.stem`, `.explanation`, `card.<id>.front`, `.back`. */
  md: CompiledMarkdown;
  /** What the Chart Lab needs to generate any cell of the concept. */
  recipe: ScenarioRecipe;
  mainTakeId: string | null;
  examples: ExampleSlot[];
  grading: ModelGrading | null;
}

export interface PracticeLibraryChunk {
  library: LibraryId;
  concepts: PracticeConceptChunk[];
}

export const SEARCH_ENTRY_TYPES = ['concept', 'lesson', 'term', 'comparison', 'condition', 'lab', 'page'] as const;
export type SearchEntryType = (typeof SEARCH_ENTRY_TYPES)[number];

/** One searchable item of the library (user data is added in the browser). */
export interface SearchEntry {
  id: string;
  type: SearchEntryType;
  title: string;
  aliases: string[];
  summary: string;
  keywords: string[];
  href: string;
}

export interface SearchChunk {
  entries: SearchEntry[];
}

export interface LabCatalog {
  version: string;
  labs: { id: LabId; title: string; verb: string; summary: string }[];
  levels: { id: LabLevel; title: string; summary: string }[];
  chunks: LabChunkIndex;
}

/**
 * Runtime content for the lab player, served from public/generated/lab/ under hashed names (cache forever): one file
 * of scenario inputs and the rubric, and one file of concepts per library.
 */
export interface LabChunkIndex {
  inputs: string;
  libraries: Record<LibraryId, string>;
}

export interface LabInputsChunk {
  contentVersion: string;
  generatorVersion: string;
  inputs: ScenarioInputs;
  rubric: GradingRubric | null;
}

/** What the lab player needs to generate and grade a concept's markets. */
export interface LabConceptChunk {
  id: string;
  title: string;
  library: LibraryId;
  family: ConceptFamily;
  classification: LiquidityClass;
  labs: LabId[];
  recipe: ScenarioRecipe;
  /** The main take's spec id: the take the classify and map labs are about. */
  mainTakeId: string | null;
  /** The chart timeframe for each archetype (the curated example's primary timeframe). */
  timeframes: Partial<Record<ExampleArchetype, TimeframeId>>;
  /** An A+ model's own gates and windows. */
  grading: ModelGrading | null;
}

export interface LabLibraryChunk {
  library: LibraryId;
  concepts: LabConceptChunk[];
}
