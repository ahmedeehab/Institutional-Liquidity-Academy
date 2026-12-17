/**
 * Content blocks: Markdown directives (authoring) and the compiled tree the runtime renders.
 * Content is Markdown + directives, not MDX: declarative, validatable, and no code runs from content.
 */

import type {
  AtrMultiple,
  BaseLiquidityClass,
  ConceptId,
  LessonId,
  MarketCondition,
  ModuleId,
  OverlayLayerId,
  QuestionId,
  RecipeId,
  SectionId,
  Seed,
  TermId,
  TimeframeId,
  TrackId,
} from '../core';
import type { LessonFrontMatter, SectionKind } from './curriculum';

export const DIRECTIVE_NAMES = [
  'scenario',
  'mtf-stack',
  'compare',
  'condition-matrix',
  'callout',
  'checkpoint',
  'replay-task',
  'draw-task',
  'key-takeaways',
  'diagram',
  'concept',
  'term',
] as const;
export type DirectiveName = (typeof DIRECTIVE_NAMES)[number];

export const CALLOUT_TYPES = ['note', 'tip', 'warning', 'risk'] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];

/** Attributes after compilation (comma lists already split, numbers parsed). */
export interface DirectiveAttributeMap {
  scenario: {
    recipe: RecipeId;
    seed: Seed;
    timeframes: TimeframeId[];
    overlays: OverlayLayerId[];
    height: number | null;
    /** Event id the replay cursor stops at; end of data when null. */
    cursorEvent: string | null;
    /** Example slot whose narrative steps are shown. */
    narrative: string | null;
  };
  'mtf-stack': { recipe: RecipeId; seed: Seed; timeframes: TimeframeId[] };
  compare: { a: BaseLiquidityClass; b: BaseLiquidityClass; concept: ConceptId | null };
  'condition-matrix': { concept: ConceptId; conditions: MarketCondition[] | null };
  callout: { type: CalloutType };
  checkpoint: { question: QuestionId; required: boolean };
  'replay-task': { recipe: RecipeId; seed: Seed; stopAt: string; prompt: string; question: QuestionId | null };
  'draw-task': { recipe: RecipeId; seed: Seed; target: string; toleranceAtr: AtrMultiple; question: QuestionId | null };
  'key-takeaways': Record<string, never>;
  diagram: { asset: string; alt: string };
  concept: { id: ConceptId };
  term: { id: TermId };
}

export const ALLOWED_TAGS = [
  'p',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'code',
  'pre',
  'a',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'hr',
  'br',
  'img',
  'span',
  'sup',
  'del',
] as const;
export type AllowedTag = (typeof ALLOWED_TAGS)[number];

export interface TextNode {
  type: 'text';
  value: string;
}

export interface ElementNode {
  type: 'element';
  tagName: AllowedTag;
  properties: Record<string, string | number | boolean | string[]>;
  children: ContentNode[];
}

export type DirectiveNode = {
  [K in DirectiveName]: { type: 'directive'; name: K; attributes: DirectiveAttributeMap[K]; children: ContentNode[] };
}[DirectiveName];

export type ContentNode = TextNode | ElementNode | DirectiveNode;

export interface CompiledSection {
  id: SectionId;
  title: string;
  kind: SectionKind;
  nodes: ContentNode[];
}

export interface CompiledLesson {
  meta: LessonFrontMatter & { trackId: TrackId; moduleId: ModuleId };
  sections: CompiledSection[];
  checkpointQuestionIds: QuestionId[];
  previousLessonId: LessonId | null;
  nextLessonId: LessonId | null;
}
