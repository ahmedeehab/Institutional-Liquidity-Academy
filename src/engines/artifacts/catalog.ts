/**
 * The 31 artifact templates (Phase 14): what each one makes, where its content comes from, and which settings the
 * builder shows for it. Templates built from the academy's content work for anyone; reports read the learner's own
 * records in IndexedDB.
 */

import type { LibraryId } from '../core';

export const ARTIFACT_TEMPLATE_IDS = [
  'pdf-playbook',
  'liquidity-guide',
  'engineered-liquidity-guide',
  'session-guide',
  'a-plus-setup-guide',
  'trading-checklist',
  'market-structure-guide',
  'mss-guide',
  'choch-guide',
  'bos-guide',
  'ict-concept-guide',
  'smc-concept-guide',
  'fvg-guide',
  'order-block-guide',
  'breaker-guide',
  'mitigation-block-guide',
  'smt-guide',
  'amd-guide',
  'po3-guide',
  'silver-bullet-guide',
  'venom-guide',
  'study-notes',
  'flashcard-pack',
  'quiz-report',
  'progress-report',
  'simulator-report',
  'journal-report',
  'weekly-review',
  'monthly-review',
  'personal-playbook',
  'learning-package',
] as const;
export type ArtifactTemplateId = (typeof ARTIFACT_TEMPLATE_IDS)[number];

export const ARTIFACT_CATEGORIES = ['guides', 'models', 'study', 'reports', 'playbooks', 'packages'] as const;
export type ArtifactCategory = (typeof ARTIFACT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ArtifactCategory, string> = {
  guides: 'Concept guides',
  models: 'Model guides',
  study: 'Study tools',
  reports: 'Reports',
  playbooks: 'Playbooks and checklists',
  packages: 'Learning packages',
};

/** The settings the builder shows for a template. */
export const TEMPLATE_CONTROLS = [
  'concepts',
  'parts',
  'period',
  'playbook',
  'quiz',
  'cards',
  'package',
  'checklist',
] as const;
export type TemplateControl = (typeof TEMPLATE_CONTROLS)[number];

export interface TemplateMeta {
  id: ArtifactTemplateId;
  label: string;
  category: ArtifactCategory;
  /** academy: the academy's content only; records: the learner's records; both. */
  source: 'academy' | 'records' | 'both';
  controls: TemplateControl[];
}

/** Labels and settings of every template; the longer texts are in catalog-text.ts (pages that list artifacts skip them). */
export const TEMPLATES: Record<ArtifactTemplateId, TemplateMeta> = {
  'pdf-playbook': {
    id: 'pdf-playbook',
    label: 'PDF Playbook',
    category: 'playbooks',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'liquidity-guide': {
    id: 'liquidity-guide',
    label: 'Liquidity Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'engineered-liquidity-guide': {
    id: 'engineered-liquidity-guide',
    label: 'Engineered Liquidity Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'session-guide': {
    id: 'session-guide',
    label: 'Session Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'a-plus-setup-guide': {
    id: 'a-plus-setup-guide',
    label: 'A+ Setup Guide',
    category: 'models',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'trading-checklist': {
    id: 'trading-checklist',
    label: 'Trading Checklist',
    category: 'playbooks',
    source: 'both',
    controls: ['concepts', 'checklist'],
  },
  'market-structure-guide': {
    id: 'market-structure-guide',
    label: 'Market Structure Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'mss-guide': {
    id: 'mss-guide',
    label: 'MSS Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'choch-guide': {
    id: 'choch-guide',
    label: 'CHoCH Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'bos-guide': {
    id: 'bos-guide',
    label: 'BOS Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'ict-concept-guide': {
    id: 'ict-concept-guide',
    label: 'ICT Concept Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'smc-concept-guide': {
    id: 'smc-concept-guide',
    label: 'SMC Concept Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'fvg-guide': {
    id: 'fvg-guide',
    label: 'FVG Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'order-block-guide': {
    id: 'order-block-guide',
    label: 'Order Block Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'breaker-guide': {
    id: 'breaker-guide',
    label: 'Breaker Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'mitigation-block-guide': {
    id: 'mitigation-block-guide',
    label: 'Mitigation Block Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'smt-guide': {
    id: 'smt-guide',
    label: 'SMT Guide',
    category: 'guides',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'amd-guide': {
    id: 'amd-guide',
    label: 'AMD Guide',
    category: 'models',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'po3-guide': {
    id: 'po3-guide',
    label: 'PO3 Guide',
    category: 'models',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'silver-bullet-guide': {
    id: 'silver-bullet-guide',
    label: 'Silver Bullet Guide',
    category: 'models',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'venom-guide': {
    id: 'venom-guide',
    label: 'Venom Guide',
    category: 'models',
    source: 'academy',
    controls: ['concepts', 'parts'],
  },
  'study-notes': {
    id: 'study-notes',
    label: 'Study Notes',
    category: 'study',
    source: 'both',
    controls: ['concepts', 'parts'],
  },
  'flashcard-pack': {
    id: 'flashcard-pack',
    label: 'Flashcard Pack',
    category: 'study',
    source: 'both',
    controls: ['concepts', 'cards'],
  },
  'quiz-report': {
    id: 'quiz-report',
    label: 'Quiz Report',
    category: 'reports',
    source: 'records',
    controls: ['period'],
  },
  'progress-report': {
    id: 'progress-report',
    label: 'Learning Progress Report',
    category: 'reports',
    source: 'records',
    controls: ['period'],
  },
  'simulator-report': {
    id: 'simulator-report',
    label: 'Simulator Report',
    category: 'reports',
    source: 'records',
    controls: ['period'],
  },
  'journal-report': {
    id: 'journal-report',
    label: 'Trading Journal Report',
    category: 'reports',
    source: 'records',
    controls: ['period', 'playbook'],
  },
  'weekly-review': {
    id: 'weekly-review',
    label: 'Weekly Review',
    category: 'reports',
    source: 'records',
    controls: ['period'],
  },
  'monthly-review': {
    id: 'monthly-review',
    label: 'Monthly Review',
    category: 'reports',
    source: 'records',
    controls: ['period'],
  },
  'personal-playbook': {
    id: 'personal-playbook',
    label: 'Personal Playbook',
    category: 'playbooks',
    source: 'records',
    controls: ['playbook'],
  },
  'learning-package': {
    id: 'learning-package',
    label: 'Custom Learning Package',
    category: 'packages',
    source: 'both',
    controls: ['concepts', 'package', 'quiz'],
  },
};

/** The guide a concept page offers to export the concept as, by its library. */
export const LIBRARY_GUIDE_TEMPLATES: Record<LibraryId, ArtifactTemplateId> = {
  liquidity: 'liquidity-guide',
  'price-action': 'market-structure-guide',
  inducement: 'smc-concept-guide',
  sessions: 'session-guide',
  'entry-models': 'pdf-playbook',
  'a-plus-models': 'a-plus-setup-guide',
};

export function isTemplateId(value: string): value is ArtifactTemplateId {
  return (ARTIFACT_TEMPLATE_IDS as readonly string[]).includes(value);
}

/** Templates built from a set of concepts (the concept picker applies). */
export function usesConcepts(id: ArtifactTemplateId): boolean {
  return TEMPLATES[id].controls.includes('concepts');
}
