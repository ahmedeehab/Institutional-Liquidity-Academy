/**
 * Generation: the template's builder, the content and records it needs, loaded and run. Loaded on demand by the
 * builder (the templates, the guide chunks and the document model stay out of every page's first load).
 */

import { TEMPLATES, type ArtifactTemplateId } from '@/engines/artifacts/catalog';
import type { ArtifactSettings } from '@/engines/artifacts/settings';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import { DOMAIN_IDS, type DomainId, type LibraryId, type LiquidityClass } from '@/engines/core';
import { loadGuideCatalog } from '@/content-runtime/chunks';
import type { GuideCatalog, GuideConcept } from '@/content-runtime/guide-types';
import type { PracticeConceptChunk } from '@/content-runtime/library-types';
import type { ArtifactsPageData } from '../types';
import type { BuildContext, Builder, ContextConcept } from './builders/common';
import { buildGuide, buildStudyNotes, buildTradingChecklist } from './builders/guides';
import { buildLearningPackage } from './builders/package';
import { buildPersonalPlaybook } from './builders/playbook';
import { buildFlashcardPack } from './builders/practice';
import {
  buildJournalReport,
  buildMonthlyReview,
  buildProgressReport,
  buildQuizReport,
  buildSimulatorReport,
  buildWeeklyReview,
} from './builders/reports';
import { EMPTY_RECORDS, loadGuides, loadPractice, loadRecords, type RecordNeed } from './sources';

const BUILDERS: Record<ArtifactTemplateId, Builder> = {
  'pdf-playbook': buildGuide('pdf-playbook'),
  'liquidity-guide': buildGuide('liquidity-guide'),
  'engineered-liquidity-guide': buildGuide('engineered-liquidity-guide'),
  'session-guide': buildGuide('session-guide'),
  'a-plus-setup-guide': buildGuide('a-plus-setup-guide'),
  'trading-checklist': buildTradingChecklist,
  'market-structure-guide': buildGuide('market-structure-guide'),
  'mss-guide': buildGuide('mss-guide'),
  'choch-guide': buildGuide('choch-guide'),
  'bos-guide': buildGuide('bos-guide'),
  'ict-concept-guide': buildGuide('ict-concept-guide'),
  'smc-concept-guide': buildGuide('smc-concept-guide'),
  'fvg-guide': buildGuide('fvg-guide'),
  'order-block-guide': buildGuide('order-block-guide'),
  'breaker-guide': buildGuide('breaker-guide'),
  'mitigation-block-guide': buildGuide('mitigation-block-guide'),
  'smt-guide': buildGuide('smt-guide'),
  'amd-guide': buildGuide('amd-guide'),
  'po3-guide': buildGuide('po3-guide'),
  'silver-bullet-guide': buildGuide('silver-bullet-guide'),
  'venom-guide': buildGuide('venom-guide'),
  'study-notes': buildStudyNotes,
  'flashcard-pack': buildFlashcardPack,
  'quiz-report': buildQuizReport,
  'progress-report': buildProgressReport,
  'simulator-report': buildSimulatorReport,
  'journal-report': buildJournalReport,
  'weekly-review': buildWeeklyReview,
  'monthly-review': buildMonthlyReview,
  'personal-playbook': buildPersonalPlaybook,
  'learning-package': buildLearningPackage,
};

export interface Needs {
  guides: boolean;
  practice: boolean;
  records: Set<RecordNeed>;
}

/** What a template reads with these settings. */
export function needsOf(templateId: ArtifactTemplateId, settings: ArtifactSettings): Needs {
  const parts = new Set(settings.parts);
  const records = new Set<RecordNeed>();
  const template = TEMPLATES[templateId];
  switch (templateId) {
    case 'trading-checklist':
      if (settings.includePlaybooks) records.add('playbooks');
      return { guides: true, practice: false, records };
    case 'study-notes':
      if (parts.has('notes')) records.add('conceptNotes');
      return { guides: true, practice: parts.has('questions'), records };
    case 'flashcard-pack':
      if (settings.cardSource !== 'all') records.add('cards');
      return { guides: false, practice: true, records };
    case 'quiz-report':
      return { guides: false, practice: false, records: new Set(['quizzes']) };
    case 'progress-report':
      return { guides: false, practice: false, records: new Set(['progress', 'lessons']) };
    case 'simulator-report':
      return { guides: false, practice: false, records: new Set(['simulator']) };
    case 'journal-report':
      return { guides: false, practice: false, records: new Set(['journal', 'playbooks']) };
    case 'weekly-review':
    case 'monthly-review':
      return {
        guides: false,
        practice: false,
        records: new Set(['progress', 'journal', 'simulator', 'reviews', 'playbooks']),
      };
    case 'personal-playbook':
      return { guides: false, practice: false, records: new Set(['playbooks', 'journal']) };
    case 'learning-package': {
      const package_ = new Set(settings.packageParts);
      if (package_.has('notes')) records.add('conceptNotes');
      return { guides: true, practice: package_.has('quiz') || package_.has('flashcards'), records };
    }
    default:
      if (parts.has('notes')) records.add('conceptNotes');
      return {
        guides: template.controls.includes('concepts'),
        practice: parts.has('questions') || parts.has('flashcards'),
        records,
      };
  }
}

/** The build context from the concept catalog and the profile. */
export function buildContext(
  catalog: GuideCatalog,
  profile: { now: number; zone: string; author: string; goalMinutes: number },
  contentVersion: string,
): BuildContext {
  const known = new Set<string>(DOMAIN_IDS);
  const concepts: ContextConcept[] = catalog.concepts.map((row) => ({
    id: row.id,
    title: row.title,
    library: row.library,
    domainIds: row.domains.filter((domain): domain is DomainId => known.has(domain)),
    prerequisites: row.prerequisites,
    classification: row.classification as LiquidityClass,
  }));
  return {
    now: profile.now,
    zone: profile.zone,
    author: profile.author,
    goalMinutes: profile.goalMinutes,
    contentVersion,
    concepts,
    conceptById: new Map(concepts.map((concept) => [concept.id, concept])),
    rubric: catalog.rubric,
  };
}

export interface GenerateInput {
  templateId: ArtifactTemplateId;
  settings: ArtifactSettings;
  data: ArtifactsPageData;
  profileId: string | null;
  profile: { now: number; zone: string; author: string; goalMinutes: number };
  onStep?: (step: string) => void;
}

/** Loads what the template needs and builds the document. */
export async function generateDocument(input: GenerateInput): Promise<ArtifactDocument> {
  const { templateId, settings, data } = input;
  if (!data.catalog) throw new Error('The guide content has not been compiled yet. Run `npm run content` and reload.');
  input.onStep?.('Loading content');
  const context = buildContext(await loadGuideCatalog(data.catalog), input.profile, data.contentVersion);
  const needs = needsOf(templateId, settings);
  const libraries: LibraryId[] = [
    ...new Set(
      settings.conceptIds.flatMap((id) => {
        const library = context.conceptById.get(id)?.library;
        return library ? [library] : [];
      }),
    ),
  ];
  const [guides, practice, records] = await Promise.all([
    needs.guides && libraries.length > 0
      ? loadGuides(data, libraries)
      : Promise.resolve(new Map<string, GuideConcept>()),
    needs.practice && libraries.length > 0
      ? loadPractice(data, libraries)
      : Promise.resolve(new Map<string, PracticeConceptChunk>()),
    needs.records.size > 0 ? loadRecords(input.profileId, needs.records) : Promise.resolve(EMPTY_RECORDS),
  ]);
  input.onStep?.('Building the document');
  // Let the progress message paint before the synchronous build.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return BUILDERS[templateId](settings, context, { guides, practice, records });
}

/** Runs a template's builder on data already loaded (tests and the package import use it). */
export function buildDocument(
  templateId: ArtifactTemplateId,
  settings: ArtifactSettings,
  context: BuildContext,
  data: Parameters<Builder>[2],
): ArtifactDocument {
  return BUILDERS[templateId](settings, context, data);
}
