/**
 * Route registry (Blueprint §3): every route pattern and the query parameters each route reads.
 */

import type { LabId, LabLevel } from '@/engines/lab/types';
import type {
  AttemptId,
  ComparisonPairId,
  ConceptId,
  DeckId,
  DrillId,
  EntryId,
  ExampleArchetype,
  LessonId,
  LibraryId,
  LookalikePairId,
  MarketCondition,
  ModuleId,
  PlaybookId,
  QuizId,
  SimSessionId,
  TermId,
  TrackId,
} from '@/engines/core';

export const ROUTES = {
  dashboard: '/',
  onboarding: '/onboarding',
  learn: '/learn',
  track: '/learn/[track]',
  module: '/learn/[track]/[module]',
  lesson: '/learn/[track]/[module]/[lesson]',
  moduleAssessment: '/learn/[track]/[module]/assessment',
  concepts: '/concepts',
  priceAction: '/price-action',
  inducement: '/inducement',
  sessions: '/sessions',
  entryModels: '/entry-models',
  aPlusModels: '/a-plus-models',
  aPlusChecklist: '/a-plus-models/checklist',
  lab: '/lab',
  labGuide: '/lab/[lab]',
  labPlay: '/lab/play',
  labRun: '/lab/run',
  concept: '/concepts/[concept]',
  conceptTab: '/concepts/[concept]/[tab]',
  compare: '/compare',
  comparePair: '/compare/[pair]',
  conditions: '/conditions',
  condition: '/conditions/[condition]',
  glossary: '/glossary',
  term: '/glossary/[term]',
  practice: '/practice',
  quizzes: '/practice/quizzes',
  quizPlay: '/practice/quizzes/play',
  quizResult: '/practice/quizzes/result',
  flashcards: '/practice/flashcards',
  flashcardReview: '/practice/flashcards/review',
  drills: '/practice/drills',
  drillPlay: '/practice/drills/play',
  chart: '/chart',
  replay: '/replay',
  simulator: '/simulator',
  simulatorSession: '/simulator/session',
  simulatorDebrief: '/simulator/debrief',
  journal: '/journal',
  journalEntry: '/journal/entry',
  journalAnalytics: '/journal/analytics',
  journalImport: '/journal/import',
  journalReview: '/journal/review',
  journalPrint: '/journal/print',
  playbooks: '/playbooks',
  playbookEdit: '/playbooks/edit',
  playbookView: '/playbooks/view',
  playbookPrint: '/playbooks/print',
  progress: '/progress',
  artifacts: '/artifacts',
  artifactLibrary: '/artifacts/library',
  artifactTemplates: '/artifacts/templates',
  artifactBuilder: '/artifacts/builder',
  artifactView: '/artifacts/view',
  artifactHistory: '/artifacts/history',
  artifactExports: '/artifacts/exports',
  search: '/search',
  profile: '/profile',
  settings: '/settings',
  settingsData: '/settings/data',
  about: '/about',
  disclaimer: '/disclaimer',
  offline: '/offline',
} as const;
export type RouteId = keyof typeof ROUTES;

/** The index page of each concept library (concept pages themselves share /concepts/<id>). */
export const LIBRARY_INDEX_ROUTES = {
  liquidity: 'concepts',
  'price-action': 'priceAction',
  inducement: 'inducement',
  sessions: 'sessions',
  'entry-models': 'entryModels',
  'a-plus-models': 'aPlusModels',
} as const satisfies Record<LibraryId, RouteId>;

export const ROUTE_GROUPS = ['shell', 'workspace', 'focus', 'none'] as const;
export type RouteGroup = (typeof ROUTE_GROUPS)[number];

export const CONCEPT_TABS = [
  'mechanics',
  'classification',
  'conditions',
  'examples',
  'mtf',
  'compare',
  'practice',
] as const;
export type ConceptTab = (typeof CONCEPT_TABS)[number];

/** Path segments of dynamic routes (prerendered from the content manifest). */
export interface RoutePathParams {
  track: { track: TrackId };
  module: { track: TrackId; module: ModuleId };
  lesson: { track: TrackId; module: ModuleId; lesson: LessonId };
  moduleAssessment: { track: TrackId; module: ModuleId };
  concept: { concept: ConceptId };
  conceptTab: { concept: ConceptId; tab: ConceptTab };
  /** A class pair, or two lookalike concepts (`<a>-vs-<b>`). */
  comparePair: { pair: ComparisonPairId | LookalikePairId };
  condition: { condition: MarketCondition };
  term: { term: TermId };
  labGuide: { lab: LabId };
}

/** The journal's URL query: its tab, the filter and sort, the open entry and the calendar's month. */
export type JournalQuery = Partial<
  Record<
    | 'view'
    | 'q'
    | 'from'
    | 'to'
    | 'kind'
    | 'instrument'
    | 'playbook'
    | 'session'
    | 'class'
    | 'condition'
    | 'dir'
    | 'tag'
    | 'mistake'
    | 'status'
    | 'review'
    | 'outcome'
    | 'window'
    | 'timing'
    | 'stop'
    | 'version'
    | 'sort'
    | 'entry'
    | 'month',
    string
  >
>;

/** Query parameters of static client routes (export-compatible, decision D7). */
export interface RouteQueryParams {
  /** Where to continue after the first profile is created (a path on this site, validated by `safeNextPath`). */
  onboarding: { next?: string };
  /** A quiz id, or "daily" / "custom". */
  quizPlay: { id: QuizId; scope: string; count: string; timed: '1'; seed: string };
  quizResult: { attempt: AttemptId };
  /** A deck id, or "all". */
  flashcardReview: { deck: DeckId; cram?: '1' };
  drillPlay: { id: DrillId };
  /** A saved session (sessions are created on the simulator's home). */
  simulatorSession: { id: SimSessionId };
  simulatorDebrief: { id: SimSessionId };
  /** The journal's view and filter (see `features/journal/lib/url.ts`). */
  journal: JournalQuery;
  journalAnalytics: JournalQuery;
  journalPrint: JournalQuery;
  /** An entry id, or "new" (with a kind and a local date to start from). */
  journalEntry: { id: EntryId; kind?: string; date?: string };
  /** A day ("2026-12-16") or an ISO week ("2026-W51") to review. */
  journalReview: { day: string; week: string };
  /** A playbook id, or "new". */
  playbookEdit: { id: PlaybookId; template?: string };
  /** A playbook id; a version number to show an older version. */
  playbookView: { id: PlaybookId; version?: string };
  /** A playbook id; a version number, or "draft". */
  playbookPrint: { id: PlaybookId; version?: string };
  search: { q: string };
  /** A template to start from (with concepts to preselect), or a saved artifact to change. */
  artifactBuilder: { template?: string; id?: string; concepts?: string };
  /** A saved artifact; a revision number to show an older revision. */
  artifactView: { id: string; revision?: string };
  /** The library's filter: a template or category, and a search. */
  artifactLibrary: { template?: string; q?: string };
  /** The progress page's view, and on the weekly and monthly view the period ("week" or "month") and its key. */
  progress: { view?: string; period?: string; key?: string };
  /**
   * A saved run to continue (`run`), or the settings of a new one: the lab, the scope ("all", "library:<id>" or
   * "concept:<id>"), the level, a fixed market condition, the number of rounds and the seed.
   */
  labPlay: {
    run: string;
    lab: LabId;
    scope: string;
    level: LabLevel;
    condition: MarketCondition;
    rounds: string;
    seed: string;
  };
  labRun: { id: string };
  /** A concept or library to preselect when starting a run. */
  labGuide: { concept: ConceptId; library: LibraryId };
  /** Example cell to open on the examples tab. */
  conceptTab: { archetype?: ExampleArchetype; condition?: MarketCondition; seed?: string };
}

export const ROUTE_GROUP_OF: Record<RouteId, RouteGroup> = {
  dashboard: 'shell',
  onboarding: 'focus',
  learn: 'shell',
  track: 'shell',
  module: 'shell',
  lesson: 'focus',
  moduleAssessment: 'focus',
  concepts: 'shell',
  priceAction: 'shell',
  inducement: 'shell',
  sessions: 'shell',
  entryModels: 'shell',
  aPlusModels: 'shell',
  aPlusChecklist: 'shell',
  lab: 'shell',
  labGuide: 'shell',
  labPlay: 'focus',
  labRun: 'focus',
  concept: 'shell',
  conceptTab: 'shell',
  compare: 'shell',
  comparePair: 'shell',
  conditions: 'shell',
  condition: 'shell',
  glossary: 'shell',
  term: 'shell',
  practice: 'shell',
  quizzes: 'shell',
  quizPlay: 'focus',
  quizResult: 'focus',
  flashcards: 'shell',
  flashcardReview: 'focus',
  drills: 'shell',
  drillPlay: 'focus',
  chart: 'workspace',
  replay: 'workspace',
  simulator: 'shell',
  simulatorSession: 'workspace',
  simulatorDebrief: 'workspace',
  journal: 'shell',
  journalEntry: 'shell',
  journalAnalytics: 'shell',
  journalImport: 'shell',
  journalReview: 'shell',
  journalPrint: 'focus',
  playbooks: 'shell',
  playbookEdit: 'shell',
  playbookView: 'shell',
  playbookPrint: 'focus',
  progress: 'shell',
  artifacts: 'shell',
  artifactLibrary: 'shell',
  artifactTemplates: 'shell',
  artifactBuilder: 'shell',
  artifactView: 'shell',
  artifactHistory: 'shell',
  artifactExports: 'shell',
  search: 'shell',
  profile: 'shell',
  settings: 'shell',
  settingsData: 'shell',
  about: 'shell',
  disclaimer: 'shell',
  offline: 'none',
};
