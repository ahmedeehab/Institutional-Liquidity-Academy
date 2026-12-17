/**
 * Content runtime: the compiled manifest, chunk index, loader contract and compiler diagnostics.
 */

import type { LabId } from '@/engines/lab/types';
import type {
  ComparisonPairId,
  ConceptFamily,
  ConceptId,
  ContentStatus,
  DomainId,
  DrillId,
  ExampleArchetype,
  HexHash,
  LessonId,
  MarketCondition,
  ModuleId,
  QuestionTemplateId,
  QuizId,
  TermId,
  TrackId,
  UtcMs,
} from '@/engines/core';
import type {
  ArchetypeDefinition,
  AssessmentDefinition,
  CompiledLesson,
  Concept,
  ComparisonMatrixFile,
  DeckDefinition,
  Domain,
  DrillDefinition,
  FlashcardItem,
  GlossaryTerm,
  LessonType,
  MarketConditionDefinition,
  Module,
  PlaybookTemplate,
  QuestionItem,
  QuestionTemplate,
  QuizDefinition,
  Track,
  TrackLevel,
} from '@/engines/content';
import type { PathGraph } from '@/engines/paths';
import type { Rulebook } from '@/engines/core';
import type { ScenarioRecipe } from '@/engines/scenario';

export interface ChunkInfo {
  path: string;
  bytes: number;
  hash: HexHash;
}

export interface ManifestConcept {
  id: ConceptId;
  slug: string;
  title: string;
  family: ConceptFamily;
  domainIds: DomainId[];
  summary: string;
  aliases: string[];
  difficulty: number;
  status: ContentStatus;
  chunk: string;
}

export interface ManifestTrack {
  id: TrackId;
  slug: string;
  title: string;
  /** One-line summary for track cards, so the catalogue needs no track chunk. */
  summary: string;
  level: TrackLevel;
  order: number;
  moduleIds: ModuleId[];
  estimatedHours: number;
}

export interface ManifestModule {
  id: ModuleId;
  trackId: TrackId;
  slug: string;
  title: string;
  summary: string;
  order: number;
  lessonIds: LessonId[];
  conceptIds: ConceptId[];
}

export interface ManifestLesson {
  id: LessonId;
  moduleId: ModuleId;
  trackId: TrackId;
  slug: string;
  title: string;
  type: LessonType;
  order: number;
  estimatedMinutes: number;
  chunk: string;
}

export interface ManifestTerm {
  id: TermId;
  term: string;
  aliases: string[];
  chunk: string;
}

export interface CoverageSummary {
  concepts: number;
  published: number;
  conditionCells: { filled: number; required: number };
  archetypeSlots: { filled: number; required: number };
  mtfProfiles: { filled: number; required: number };
  questions: number;
  templates: number;
  cards: number;
  errors: number;
  warnings: number;
}

/**
 * The navigation manifest (src/generated/nav-manifest.json): the slice of the content manifest that client code
 * needs for breadcrumbs, the command palette and backups. It ships in every page's JavaScript, so it holds ids,
 * titles and the few fields navigation reads — never summaries, chunks or coverage. Build-time code reads the full
 * ContentManifest instead.
 */
export interface NavManifest {
  contentVersion: string;
  tracks: Pick<ManifestTrack, 'id' | 'title' | 'summary' | 'level' | 'order'>[];
  modules: Pick<ManifestModule, 'id' | 'trackId' | 'title' | 'order'>[];
  concepts: Pick<ManifestConcept, 'id' | 'title' | 'family' | 'aliases'>[];
  terms: Pick<ManifestTerm, 'id' | 'term'>[];
  /** The Learning Lab's labs, for breadcrumbs. */
  labs: { id: LabId; title: string }[];
}

/** src/generated/manifest.ts at build; drives generateStaticParams and navigation. */
export interface ContentManifest {
  contentVersion: string;
  generatedAt: UtcMs;
  rulebookVersion: string;
  generatorVersion: string;
  domains: Domain[];
  tracks: ManifestTrack[];
  modules: ManifestModule[];
  lessons: ManifestLesson[];
  concepts: ManifestConcept[];
  terms: ManifestTerm[];
  conditions: MarketCondition[];
  archetypes: ExampleArchetype[];
  comparisons: ComparisonPairId[];
  quizzes: QuizId[];
  drills: DrillId[];
  templates: QuestionTemplateId[];
  chunks: Record<string, ChunkInfo>;
  redirects: { from: string; to: string }[];
  coverage: CoverageSummary;
}

export type ContentChunk =
  | { type: 'concept'; concept: Concept }
  | { type: 'lesson'; lesson: CompiledLesson }
  | { type: 'track'; track: Track; modules: Module[] }
  | { type: 'glossary'; letter: string; terms: GlossaryTerm[] }
  | { type: 'questions'; conceptId: ConceptId; items: QuestionItem[]; templates: QuestionTemplate[] }
  | { type: 'cards'; conceptId: ConceptId; cards: FlashcardItem[] }
  | { type: 'decks'; decks: DeckDefinition[] }
  | { type: 'quizzes'; quizzes: QuizDefinition[]; drills: DrillDefinition[]; assessments: AssessmentDefinition[] }
  | { type: 'comparisons'; file: ComparisonMatrixFile }
  | { type: 'conditions'; definitions: MarketConditionDefinition[]; archetypes: ArchetypeDefinition[] }
  | { type: 'recipes'; recipes: ScenarioRecipe[] }
  | { type: 'playbook-templates'; templates: PlaybookTemplate[] }
  | { type: 'rulebook'; rulebook: Rulebook }
  | { type: 'path-graph'; graph: PathGraph };

export type ContentChunkType = ContentChunk['type'];

export interface ContentLoader {
  manifest(): ContentManifest;
  concept(id: ConceptId): Promise<Concept>;
  lesson(id: LessonId): Promise<CompiledLesson>;
  track(id: TrackId): Promise<{ track: Track; modules: Module[] }>;
  glossaryLetter(letter: string): Promise<GlossaryTerm[]>;
  questions(conceptId: ConceptId): Promise<{ items: QuestionItem[]; templates: QuestionTemplate[] }>;
  cards(conceptId: ConceptId): Promise<FlashcardItem[]>;
  chunk<T extends ContentChunkType>(type: T, key: string): Promise<Extract<ContentChunk, { type: T }>>;
  /** Warm the memory cache, e.g. the next lesson. */
  prefetch(chunkKey: string): void;
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface CompileDiagnostic {
  severity: DiagnosticSeverity;
  file: string;
  /** Path inside the file, e.g. "conditions.news.behaviour". */
  path: string;
  code: string;
  message: string;
}

export interface ConceptCoverageRow {
  conceptId: ConceptId;
  status: ContentStatus;
  conditions: number;
  archetypes: number;
  mtfProfiles: number;
  questions: number;
  cards: number;
  missing: string[];
}

export interface CoverageReport {
  generatedAt: UtcMs;
  summary: CoverageSummary;
  rows: ConceptCoverageRow[];
  diagnostics: CompileDiagnostic[];
}
