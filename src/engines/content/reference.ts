/**
 * Reference content: glossary, market-condition and archetype definitions, comparison matrices
 * and playbook templates.
 */

import type {
  ConceptId,
  ContentStatus,
  ExampleArchetype,
  ComparisonPairId,
  MarketCondition,
  Markdown,
  PlaybookTemplateId,
  TermId,
} from '../core';
import type { ComparisonMatrix } from '../comparison';
import type { PlaybookDefinition } from '../playbook';
import type { ArchetypeModifier, ConditionOverlay } from '../scenario';

export interface GlossaryTerm {
  id: TermId;
  term: string;
  aliases: string[];
  abbreviation: string | null;
  definition: Markdown;
  relatedConceptIds: ConceptId[];
  relatedTermIds: TermId[];
  /** Where educators disagree, the note explains the platform's house definition. */
  disambiguation: { note: Markdown; houseDefinition: Markdown } | null;
}

/** glossary/terms.yaml */
export interface GlossaryFile {
  terms: GlossaryTerm[];
}

/** conditions/<id>.yaml */
export interface MarketConditionDefinition {
  id: MarketCondition;
  title: string;
  summary: string;
  description: Markdown;
  teachingNotes: Markdown;
  overlay: ConditionOverlay;
}

/** archetypes/<id>.yaml */
export interface ArchetypeDefinition {
  id: ExampleArchetype;
  title: string;
  summary: string;
  description: Markdown;
  modifier: ArchetypeModifier;
}

/** comparisons/base-matrix.yaml */
export interface ComparisonMatrixFile {
  version: number;
  matrices: Record<ComparisonPairId, ComparisonMatrix>;
}

/** playbook-templates/<id>.yaml */
export interface PlaybookTemplate {
  id: PlaybookTemplateId;
  title: string;
  summary: string;
  description: Markdown;
  conceptIds: ConceptId[];
  definition: PlaybookDefinition;
  status: ContentStatus;
}
