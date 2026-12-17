/**
 * Seed content manifest: the curriculum skeleton taken from the specification (tracks, the 48
 * framework concepts, conditions, comparison pairs) plus one orientation module.
 *
 * Content routes are prerendered from the manifest, and a static export needs at least one page
 * per dynamic route. Until the content compiler writes `src/generated/manifest.ts` from `content/`,
 * this seed provides those pages. It has the same type, so swapping it out changes no route code.
 */

import {
  COMPARISON_PAIR_IDS,
  DOMAIN_IDS,
  EXAMPLE_ARCHETYPES,
  FRAMEWORK_CONCEPT_GROUPS,
  MARKET_CONDITIONS,
  type ConceptFamily,
  type DomainId,
} from '@/engines/core';
import type { Domain, TrackLevel } from '@/engines/content';
import { DOMAIN_LABELS } from '@/config/labels';
import { humanizeId } from '@/lib/strings';
import type { ContentManifest, ManifestConcept, ManifestLesson, ManifestModule, ManifestTrack } from './types';

const domains: Domain[] = DOMAIN_IDS.map((id, index) => ({
  id,
  title: DOMAIN_LABELS[id],
  description: '',
  order: index + 1,
  icon: 'learn',
}));

const TRACKS: [id: string, title: string, level: TrackLevel, summary: string][] = [
  [
    'market-mechanics-and-structure',
    'Market Mechanics and Structure',
    'foundation',
    'Stops as liquidity, swing structure, BOS, CHoCH and MSS, dealing ranges, premium and discount, displacement.',
  ],
  [
    'engineered-liquidity',
    'Engineered Liquidity',
    'intermediate',
    'The fifteen engineered-liquidity concepts, from equal highs and lows to session, internal and external liquidity.',
  ],
  [
    'liquidity-creation-models',
    'Liquidity Creation Models',
    'intermediate',
    'The ten creation models: generation, manufacturing, accumulation, distribution, attraction, delivery, migration, transfer, harvesting and conversion.',
  ],
  [
    'manipulation-and-classification',
    'Manipulation and Classification',
    'advanced',
    'The eleven manipulation models and the sweep, grab, reclaim and breakout classification system.',
  ],
  [
    'pd-arrays-and-advanced-liquidity',
    'PD Arrays and Advanced Liquidity',
    'advanced',
    'Transfers, cascades, cycling, algorithmic delivery, voids, fair value gaps, breakers, order blocks and mitigation blocks.',
  ],
  [
    'time-sessions-and-delivery-models',
    'Time, Sessions and Delivery Models',
    'advanced',
    'Sessions, killzones, opens and transitions, Power of Three, the Judas swing, Silver Bullet windows, daily and weekly profiles.',
  ],
  [
    'multi-timeframe-analysis',
    'Multi-Timeframe Analysis',
    'advanced',
    'A top-down routine from monthly to one-minute charts: nesting, alignment, stacking, chaining, conflict and confluence.',
  ],
  [
    'market-conditions',
    'Market Conditions',
    'advanced',
    'All fourteen market conditions, including correlation divergence (SMT) and liquidity crises.',
  ],
  [
    'execution-risk-and-psychology',
    'Execution, Risk and Psychology',
    'professional',
    'Entry models, stop logic, position sizing, R multiples, partials, drawdown control, prop-firm rules and playbooks.',
  ],
  [
    'capstone',
    'Capstone',
    'professional',
    'Recognition gauntlets, a multi-day challenge simulation and a playbook defence.',
  ],
];

const modules: ManifestModule[] = [
  {
    id: 'orientation',
    trackId: 'market-mechanics-and-structure',
    slug: 'orientation',
    title: 'Orientation',
    summary: 'How the academy is organized, how its examples are generated and how progress is measured.',
    order: 1,
    lessonIds: ['how-the-academy-works'],
    conceptIds: [],
  },
];

const lessons: ManifestLesson[] = [
  {
    id: 'how-the-academy-works',
    moduleId: 'orientation',
    trackId: 'market-mechanics-and-structure',
    slug: 'how-the-academy-works',
    title: 'How the academy works',
    type: 'walkthrough',
    order: 1,
    estimatedMinutes: 8,
    chunk: '',
  },
];

const tracks: ManifestTrack[] = TRACKS.map(([id, title, level, summary], index) => ({
  id,
  slug: id,
  title,
  summary,
  level,
  order: index + 1,
  moduleIds: modules.filter((module) => module.trackId === id).map((module) => module.id),
  estimatedHours: 0,
}));

const FAMILY_DOMAINS: Partial<Record<ConceptFamily, DomainId[]>> = {
  'engineered-liquidity': ['engineered-liquidity', 'liquidity-engineering'],
  'creation-model': ['liquidity-engineering', 'institutional-order-flow'],
  'manipulation-model': ['market-manipulation', 'smart-money-concepts'],
  'advanced-liquidity': ['institutional-delivery-models', 'ict-concepts'],
};

const FAMILY_DIFFICULTY: Partial<Record<ConceptFamily, number>> = {
  'engineered-liquidity': 2,
  'creation-model': 3,
  'manipulation-model': 3,
  'advanced-liquidity': 4,
};

const concepts: ManifestConcept[] = (
  Object.entries(FRAMEWORK_CONCEPT_GROUPS) as [ConceptFamily, readonly string[]][]
).flatMap(([family, ids]) =>
  ids.map((id) => ({
    id,
    slug: id,
    title: humanizeId(id),
    family,
    domainIds: FAMILY_DOMAINS[family] ?? [],
    summary: '',
    aliases: [],
    difficulty: FAMILY_DIFFICULTY[family] ?? 3,
    status: 'draft' as const,
    chunk: '',
  })),
);

export const SEED_MANIFEST: ContentManifest = {
  contentVersion: '0.0.0-seed',
  generatedAt: 0,
  rulebookVersion: '0',
  generatorVersion: '0',
  domains,
  tracks,
  modules,
  lessons,
  concepts,
  terms: [],
  conditions: [...MARKET_CONDITIONS],
  archetypes: [...EXAMPLE_ARCHETYPES],
  comparisons: [...COMPARISON_PAIR_IDS],
  quizzes: [],
  drills: [],
  templates: [],
  chunks: {},
  redirects: [],
  coverage: {
    concepts: concepts.length,
    published: 0,
    conditionCells: { filled: 0, required: concepts.length * MARKET_CONDITIONS.length },
    archetypeSlots: { filled: 0, required: concepts.length * EXAMPLE_ARCHETYPES.length },
    mtfProfiles: { filled: 0, required: concepts.length },
    questions: 0,
    templates: 0,
    cards: 0,
    errors: 0,
    warnings: 0,
  },
};
