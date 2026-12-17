/**
 * Content file schemas and the map the content compiler uses to validate each file by location.
 */

import {
  ConceptBodySchema,
  ConceptConditionsFileSchema,
  ConceptExamplesFileSchema,
  ConceptFileSchema,
} from './concept';
import { DomainSchema, LessonFrontMatterSchema, ModuleSchema, TrackSchema } from './curriculum';
import { LibraryDefaultsSchema } from './defaults';
import { FlashcardsFileSchema } from './flashcards';
import { GradingRubricFileSchema } from './grading';
import { LabsFileSchema } from './lab';
import {
  AssessmentDefinitionSchema,
  DrillDefinitionSchema,
  QuestionsFileSchema,
  QuizDefinitionSchema,
} from './questions';
import {
  ArchetypeDefinitionSchema,
  ComparisonMatrixFileSchema,
  GlossaryFileSchema,
  MarketConditionDefinitionSchema,
  PlaybookTemplateSchema,
} from './reference';
import { RulebookSchema } from './rulebook';
import { ScenarioRecipeSchema } from './scenario';

export * from './rulebook';
export * from './scenario';
export * from './shared';
export * from './concept';
export * from './curriculum';
export * from './questions';
export * from './flashcards';
export * from './reference';
export * from './directives';
export * from './defaults';
export * from './grading';
export * from './lab';

/**
 * Glob pattern (relative to content/) → schema. The compiler validates every matching file
 * and fails the build on errors (Blueprint §8.7). Concept files, recipes and the comparison matrix are
 * written in a compact authoring shorthand (content/README.md); the compiler expands it with
 * content/defaults/library.yaml and validates the expanded form against these schemas.
 */
export const CONTENT_FILE_SCHEMAS = {
  'rulebook/rulebook.v*.yaml': RulebookSchema,
  'domains/*.yaml': DomainSchema,
  'concepts/*/concept.yaml': ConceptFileSchema,
  'concepts/*/conditions.yaml': ConceptConditionsFileSchema,
  'concepts/*/examples.yaml': ConceptExamplesFileSchema,
  'concepts/*/questions.yaml': QuestionsFileSchema,
  'concepts/*/flashcards.yaml': FlashcardsFileSchema,
  'recipes/*.yaml': ScenarioRecipeSchema,
  'conditions/*.yaml': MarketConditionDefinitionSchema,
  'archetypes/*.yaml': ArchetypeDefinitionSchema,
  'comparisons/base-matrix.yaml': ComparisonMatrixFileSchema,
  'defaults/library.yaml': LibraryDefaultsSchema,
  'tracks/*/track.yaml': TrackSchema,
  'tracks/*/*/module.yaml': ModuleSchema,
  'glossary/terms.yaml': GlossaryFileSchema,
  'grading/rubric.yaml': GradingRubricFileSchema,
  'lab/labs.yaml': LabsFileSchema,
  'playbook-templates/*.yaml': PlaybookTemplateSchema,
  'quizzes/*.yaml': QuizDefinitionSchema,
  'drills/*.yaml': DrillDefinitionSchema,
  'assessments/*.yaml': AssessmentDefinitionSchema,
} as const;

/** Schemas applied to parts of Markdown files: lesson front matter and the concept body sections. */
export const MARKDOWN_PART_SCHEMAS = {
  'tracks/*/*/*.md#front-matter': LessonFrontMatterSchema,
  'concepts/*/body.md#sections': ConceptBodySchema,
} as const;
