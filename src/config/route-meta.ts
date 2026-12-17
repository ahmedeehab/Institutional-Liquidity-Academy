/**
 * What each route is for (Blueprint §3): titles, descriptions, icons and the parent used for
 * breadcrumbs. Pages, breadcrumbs, the command palette and route stubs all read this table.
 */

import type { IconName } from './icons';
import type { RouteId } from './routes';

export const DESTINATION_IDS = ['home', 'learn', 'practice', 'trade-lab', 'journal'] as const;
/** The five primary destinations of the navigation (Blueprint §4). */
export type DestinationId = (typeof DESTINATION_IDS)[number];

export interface RouteMeta {
  title: string;
  description: string;
  icon: IconName;
  /** Breadcrumb parent; null for top-level routes. */
  parent: RouteId | null;
  /** The primary destination highlighted in the navigation; null for utilities. */
  destination: DestinationId | null;
  /** Listed in the command palette (routes that need an id or parameters are not). */
  inPalette: boolean;
}

export const ROUTE_META: Record<RouteId, RouteMeta> = {
  dashboard: {
    title: 'Home',
    description: 'Today’s goal and streak, what to work on next, and the way into each part of the academy.',
    icon: 'home',
    parent: null,
    destination: 'home',
    inPalette: true,
  },
  onboarding: {
    title: 'Welcome',
    description: 'Create your local profile and choose how the academy looks and keeps time.',
    icon: 'onboarding',
    parent: null,
    destination: null,
    inPalette: false,
  },
  learn: {
    title: 'Learn',
    description:
      'The six libraries, the Learning lab, the comparisons and the glossary, and the ten tracks of the curriculum.',
    icon: 'learn',
    parent: null,
    destination: 'learn',
    inPalette: true,
  },
  track: {
    title: 'Track',
    description: 'The modules of a track, shown as a path with their dependencies.',
    icon: 'track',
    parent: 'learn',
    destination: 'learn',
    inPalette: false,
  },
  module: {
    title: 'Module',
    description: 'Objectives, lessons and the module assessment.',
    icon: 'module',
    parent: 'track',
    destination: 'learn',
    inPalette: false,
  },
  lesson: {
    title: 'Lesson',
    description: 'A lesson, section by section, with checkpoints and live examples.',
    icon: 'lesson',
    parent: 'module',
    destination: 'learn',
    inPalette: false,
  },
  moduleAssessment: {
    title: 'Module assessment',
    description: 'The exam that completes a module, scored by concept, archetype and condition.',
    icon: 'assessment',
    parent: 'module',
    destination: 'learn',
    inPalette: false,
  },
  concepts: {
    title: 'Liquidity library',
    description: 'The 48 concepts of the Engineered Liquidity Framework, filtered by family and classification.',
    icon: 'library',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  priceAction: {
    title: 'Price action library',
    description:
      'Market structure, candle behaviour, price delivery arrays and price patterns, each read through the liquidity it takes.',
    icon: 'price-action',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  inducement: {
    title: 'Inducement library',
    description:
      'How inducement is engineered: the structure that defines it, the pools that carry it, the points of interest it guards and the traders it traps.',
    icon: 'inducement',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  sessions: {
    title: 'Sessions, SMT and timeframes',
    description:
      'The clock and the correlated market: the Asian, London and New York sessions, killzones, the midnight open and Judas swing, SMT divergence and continuation, and how liquidity nests, stacks, aligns and conflicts across timeframes.',
    icon: 'sessions',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  entryModels: {
    title: 'Entry models',
    description:
      'Twenty complete trade models: the core ICT models, entries at each PD array, the session and time models, and reversal and continuation models, each with its window, timeframes, checklist, stop and targets.',
    icon: 'entry-models',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  aPlusModels: {
    title: 'A+ trade models',
    description:
      'Twenty trade models that meet the house A+ rubric: higher-timeframe reversals, trend continuations, killzone models and confluence stacks, each example graded factor by factor.',
    icon: 'a-plus-models',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  aPlusChecklist: {
    title: 'Pre-trade checklist',
    description:
      'Grade your own setup with the house A+ rubric: twelve factors, seven gates and the grade they add up to.',
    icon: 'checklist',
    parent: 'aPlusModels',
    destination: 'learn',
    inPalette: true,
  },
  lab: {
    title: 'Learning lab',
    description:
      'Hands-on exercises on generated markets: map the liquidity, read the take, call the draw, plan the trade and grade the setup, each scored against what the market really did.',
    icon: 'lab',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  labGuide: {
    title: 'Lab',
    description: 'How the lab works and how it scores, and a run to start: the concepts, the level and the market.',
    icon: 'lab',
    parent: 'lab',
    destination: 'learn',
    inPalette: false,
  },
  labPlay: {
    title: 'Lab run',
    description: 'A lab run, round by round: answer on the chart, then see the market’s answer.',
    icon: 'lab',
    parent: 'lab',
    destination: 'learn',
    inPalette: false,
  },
  labRun: {
    title: 'Run review',
    description: 'A finished run, round by round, with each market regenerated as you played it.',
    icon: 'lab',
    parent: 'lab',
    destination: 'learn',
    inPalette: false,
  },
  concept: {
    title: 'Concept',
    description: 'A concept’s definition, mechanics, classification, conditions and examples.',
    icon: 'concept',
    parent: 'concepts',
    destination: 'learn',
    inPalette: false,
  },
  conceptTab: {
    title: 'Concept',
    description: 'One view of a concept.',
    icon: 'concept',
    parent: 'concept',
    destination: 'learn',
    inPalette: false,
  },
  compare: {
    title: 'Compare',
    description: 'The six classification pairs and the lookalikes from every library, compared across ten dimensions.',
    icon: 'compare',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  comparePair: {
    title: 'Comparison',
    description: 'Two classes, or two concepts that look alike on a chart, side by side across ten dimensions.',
    icon: 'compare',
    parent: 'compare',
    destination: 'learn',
    inPalette: false,
  },
  conditions: {
    title: 'Market conditions',
    description: 'The fourteen market conditions and how each concept behaves in them.',
    icon: 'conditions',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  condition: {
    title: 'Market condition',
    description: 'How every concept behaves in one market condition.',
    icon: 'conditions',
    parent: 'conditions',
    destination: 'learn',
    inPalette: false,
  },
  glossary: {
    title: 'Glossary',
    description: 'Terms, abbreviations and aliases, with notes where educators disagree.',
    icon: 'glossary',
    parent: 'learn',
    destination: 'learn',
    inPalette: true,
  },
  term: {
    title: 'Glossary term',
    description: 'A term, its aliases and related concepts.',
    icon: 'glossary',
    parent: 'glossary',
    destination: 'learn',
    inPalette: false,
  },
  practice: {
    title: 'Practice',
    description: 'Quizzes, flashcards, drills and the daily quiz, with links to the Learning Lab and the simulator.',
    icon: 'practice',
    parent: null,
    destination: 'practice',
    inPalette: true,
  },
  quizzes: {
    title: 'Quizzes',
    description: 'Daily and custom quizzes from every library, with every attempt kept for review.',
    icon: 'quiz',
    parent: 'practice',
    destination: 'practice',
    inPalette: true,
  },
  quizPlay: {
    title: 'Quiz',
    description: 'Answer a quiz one question at a time.',
    icon: 'quiz',
    parent: 'quizzes',
    destination: 'practice',
    inPalette: false,
  },
  quizResult: {
    title: 'Quiz result',
    description: 'Review an attempt with links to what to study next.',
    icon: 'quiz',
    parent: 'quizzes',
    destination: 'practice',
    inPalette: false,
  },
  flashcards: {
    title: 'Flashcards',
    description: 'Spaced-repetition decks for every library, scheduled by FSRS, with a cram mode.',
    icon: 'flashcards',
    parent: 'practice',
    destination: 'practice',
    inPalette: true,
  },
  flashcardReview: {
    title: 'Review',
    description: 'A spaced-repetition review session.',
    icon: 'flashcards',
    parent: 'flashcards',
    destination: 'practice',
    inPalette: false,
  },
  drills: {
    title: 'Drills',
    description: 'Focused pattern-recognition drills on generated charts, with your best scores.',
    icon: 'drills',
    parent: 'practice',
    destination: 'practice',
    inPalette: true,
  },
  drillPlay: {
    title: 'Drill',
    description: 'A pattern-recognition drill in the Learning Lab.',
    icon: 'drills',
    parent: 'drills',
    destination: 'practice',
    inPalette: false,
  },
  chart: {
    title: 'Chart Lab',
    description:
      'Any concept generated in any condition and archetype, with liquidity overlays, timeframes and a step-by-step replay.',
    icon: 'trade-lab',
    parent: null,
    destination: 'trade-lab',
    inPalette: true,
  },
  replay: {
    title: 'Replay',
    description: 'Step through a generated market or your own data bar by bar, with the future hidden.',
    icon: 'replay',
    parent: 'chart',
    destination: 'trade-lab',
    inPalette: true,
  },
  simulator: {
    title: 'Simulator',
    description: 'Free replay, guided scenarios, prop-firm challenges, gauntlets and backtests on a simulated account.',
    icon: 'simulator',
    parent: 'chart',
    destination: 'trade-lab',
    inPalette: true,
  },
  simulatorSession: {
    title: 'Simulator session',
    description: 'Trade a generated market with a simulated account and prop-firm rules.',
    icon: 'simulator',
    parent: 'simulator',
    destination: 'trade-lab',
    inPalette: false,
  },
  simulatorDebrief: {
    title: 'Debrief',
    description: 'Process scores, key moments and the ground truth of a finished session.',
    icon: 'debrief',
    parent: 'simulator',
    destination: 'trade-lab',
    inPalette: false,
  },
  journal: {
    title: 'Journal',
    description: 'Every trade and idea, as a list or a calendar, with filters.',
    icon: 'journal',
    parent: null,
    destination: 'journal',
    inPalette: true,
  },
  journalEntry: {
    title: 'Journal entry',
    description: 'Record or review a trade: plan, execution, outcome and psychology.',
    icon: 'entry',
    parent: 'journal',
    destination: 'journal',
    inPalette: false,
  },
  journalAnalytics: {
    title: 'Journal analytics',
    description: 'Statistics and insights from your journal, with sample sizes shown.',
    icon: 'analytics',
    parent: 'journal',
    destination: 'journal',
    inPalette: true,
  },
  journalImport: {
    title: 'Import trades',
    description: 'Bring in a trade history from your platform’s CSV export, with saved column mappings.',
    icon: 'journal',
    parent: 'journal',
    destination: 'journal',
    inPalette: true,
  },
  journalReview: {
    title: 'Journal review',
    description: 'A daily or weekly review of your trades, with the liquidity questions.',
    icon: 'entry',
    parent: 'journal',
    destination: 'journal',
    inPalette: false,
  },
  journalPrint: {
    title: 'Print the journal',
    description: 'Your journal entries laid out for paper or PDF.',
    icon: 'journal',
    parent: 'journal',
    destination: 'journal',
    inPalette: false,
  },
  playbooks: {
    title: 'Playbooks',
    description: 'Your rule-based setups and starter templates.',
    icon: 'playbooks',
    parent: 'journal',
    destination: 'journal',
    inPalette: true,
  },
  playbookEdit: {
    title: 'Playbook builder',
    description: 'Compose a setup from rules, checklists and risk settings.',
    icon: 'playbooks',
    parent: 'playbooks',
    destination: 'journal',
    inPalette: false,
  },
  playbookView: {
    title: 'Playbook',
    description: 'A playbook’s rules, checklist, examples, statistics and scans.',
    icon: 'playbooks',
    parent: 'playbooks',
    destination: 'journal',
    inPalette: false,
  },
  playbookPrint: {
    title: 'Print a playbook',
    description: 'A playbook laid out for paper or PDF.',
    icon: 'playbooks',
    parent: 'playbookView',
    destination: 'journal',
    inPalette: false,
  },
  progress: {
    title: 'Progress',
    description:
      'Mastery by concept, quiz and lab history, simulator and journal statistics, streaks and achievements.',
    icon: 'progress',
    parent: 'dashboard',
    destination: 'home',
    inPalette: true,
  },
  artifacts: {
    title: 'Artifacts',
    description:
      'Generate, customize, preview, export and share PDF guides, checklists, flashcard packs, reports and playbooks.',
    icon: 'artifacts',
    parent: 'dashboard',
    destination: 'home',
    inPalette: true,
  },
  artifactLibrary: {
    title: 'Artifact library',
    description: 'Every artifact you have generated or imported: search, open, export, duplicate or delete.',
    icon: 'library',
    parent: 'artifacts',
    destination: 'home',
    inPalette: true,
  },
  artifactTemplates: {
    title: 'Artifact templates',
    description:
      'The 31 templates: concept and model guides, checklists, study notes, flashcards, reports, playbooks and packages.',
    icon: 'templates',
    parent: 'artifacts',
    destination: 'home',
    inPalette: true,
  },
  artifactBuilder: {
    title: 'Artifact builder',
    description: 'Choose the concepts, parts, period and look, then generate, preview and export.',
    icon: 'builder',
    parent: 'artifacts',
    destination: 'home',
    inPalette: false,
  },
  artifactView: {
    title: 'Artifact',
    description:
      'Preview an artifact, export it as PDF, HTML, Markdown, CSV, JSON or ZIP, share it, and see its revisions.',
    icon: 'artifacts',
    parent: 'artifactLibrary',
    destination: 'home',
    inPalette: false,
  },
  artifactHistory: {
    title: 'Artifact history',
    description: 'Every generation, revision, restore, import and export, newest first.',
    icon: 'history',
    parent: 'artifacts',
    destination: 'home',
    inPalette: true,
  },
  artifactExports: {
    title: 'Export manager',
    description: 'Export several artifacts at once, download any past export again, and import artifact packages.',
    icon: 'exports',
    parent: 'artifacts',
    destination: 'home',
    inPalette: true,
  },
  search: {
    title: 'Search',
    description: 'Search concepts, lessons, terms and your own records, offline.',
    icon: 'search',
    parent: null,
    destination: null,
    inPalette: false,
  },
  profile: {
    title: 'Profile',
    description: 'Local profiles on this device and their achievements.',
    icon: 'profile',
    parent: null,
    destination: null,
    inPalette: true,
  },
  settings: {
    title: 'Settings',
    description: 'Appearance, time zone, goals, trading and risk defaults, charts, backups and privacy.',
    icon: 'settings',
    parent: null,
    destination: null,
    inPalette: true,
  },
  settingsData: {
    title: 'Data and storage',
    description: 'Backup, restore, imports, storage usage and reset.',
    icon: 'data',
    parent: 'settings',
    destination: null,
    inPalette: true,
  },
  about: {
    title: 'About',
    description: 'Version, licences and charting attribution.',
    icon: 'about',
    parent: null,
    destination: null,
    inPalette: true,
  },
  disclaimer: {
    title: 'Risk disclaimer',
    description: 'Educational use only: not financial advice, and simulated results are not real results.',
    icon: 'disclaimer',
    parent: null,
    destination: null,
    inPalette: true,
  },
  offline: {
    title: 'Offline',
    description: 'You are offline and this page has not been saved on this device yet.',
    icon: 'offline',
    parent: null,
    destination: null,
    inPalette: false,
  },
};

/** The chain of routes from the top level down to `id`, e.g. learn → track → module. */
export function routeAncestry(id: RouteId): RouteId[] {
  const chain: RouteId[] = [];
  let current: RouteId | null = id;
  const seen = new Set<RouteId>();
  while (current && !seen.has(current)) {
    seen.add(current);
    chain.unshift(current);
    current = ROUTE_META[current].parent;
  }
  return chain;
}
