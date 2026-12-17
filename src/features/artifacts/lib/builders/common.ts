/**
 * Shared pieces of the artifact templates: the build context, document assembly, the learner's introduction, number
 * formats, and questions and cards from the practice chunks in printable form.
 */

import type { GuideConcept } from '@/content-runtime/guide-types';
import type { PracticeConceptChunk } from '@/content-runtime/library-types';
import { TEMPLATES, type ArtifactTemplateId } from '@/engines/artifacts/catalog';
import { TEMPLATE_TEXT } from '@/engines/artifacts/catalog-text';
import type { ArtifactSettings } from '@/engines/artifacts/settings';
import { markdownBlocks, markdownText } from '@/engines/artifacts/text';
import {
  ARTIFACT_DOCUMENT_VERSION,
  type ArtifactDataset,
  type ArtifactDocument,
  type ArtifactSection,
  type Block,
  type CardItem,
  type Inline,
  type QaItem,
} from '@/engines/artifacts/types';
import type { QuestionItem } from '@/engines/content/questions';
import type { DomainId, LibraryId, LiquidityClass } from '@/engines/core';
import type { RecordsData } from '../sources';
import type { GuideCatalog } from '@/content-runtime/guide-types';

export interface ContextConcept {
  id: string;
  title: string;
  library: LibraryId;
  domainIds: DomainId[];
  prerequisites: string[];
  classification: LiquidityClass;
}

export interface BuildContext {
  now: number;
  zone: string;
  /** The profile's display name, for "Prepared for". */
  author: string;
  goalMinutes: number;
  contentVersion: string;
  concepts: ContextConcept[];
  conceptById: Map<string, ContextConcept>;
  rubric: GuideCatalog['rubric'];
}

export interface BuildData {
  guides: Map<string, GuideConcept>;
  practice: Map<string, PracticeConceptChunk>;
  records: RecordsData;
}

export type Builder = (settings: ArtifactSettings, context: BuildContext, data: BuildData) => ArtifactDocument;

export function documentOf(
  templateId: ArtifactTemplateId,
  settings: ArtifactSettings,
  context: BuildContext,
  parts: {
    title?: string;
    subtitle?: string;
    summary: string;
    facts: { label: string; value: string }[];
    sections: ArtifactSection[];
    datasets?: ArtifactDataset[];
  },
): ArtifactDocument {
  const template = { ...TEMPLATES[templateId], ...TEMPLATE_TEXT[templateId] };
  const intro = introSection(settings);
  const title = settings.title.trim();
  const subtitle = settings.subtitle.trim();
  return {
    version: ARTIFACT_DOCUMENT_VERSION,
    templateId,
    label: template.label,
    title: title.length > 0 ? title : (parts.title ?? template.title),
    subtitle: subtitle.length > 0 ? subtitle : (parts.subtitle ?? template.subtitle),
    author: settings.author.trim(),
    createdAt: context.now,
    timeZone: context.zone,
    summary: parts.summary,
    facts: parts.facts,
    sections: intro ? [intro, ...parts.sections] : parts.sections,
    datasets: parts.datasets ?? [],
    contentVersion: context.contentVersion,
  };
}

/** The learner's own introduction, first in the document. */
export function introSection(settings: ArtifactSettings): ArtifactSection | null {
  const intro = settings.intro.trim();
  if (!intro) return null;
  return { id: 'introduction', title: 'Introduction', level: 1, blocks: markdownBlocks(intro) };
}

export const chapter = (id: string, title: string, blocks: Block[]): ArtifactSection => ({
  id,
  title,
  level: 1,
  blocks,
});
export const section = (id: string, title: string, blocks: Block[]): ArtifactSection => ({
  id,
  title,
  level: 2,
  blocks,
});
export const paragraph = (text: string, style?: 'lead' | 'muted' | 'small'): Block => ({
  type: 'paragraph',
  content: [{ text }],
  ...(style ? { style } : {}),
});
export const heading = (text: string, level: 2 | 3 | 4 = 3): Block => ({ type: 'heading', level, text });

/** Paragraph runs of blocks, for callouts: list items become bullets. */
export function inlinesOf(blocks: readonly Block[]): Inline[][] {
  return blocks.flatMap((block): Inline[][] => {
    if (block.type === 'paragraph') return [block.content];
    if (block.type === 'list')
      return block.items.map((item, index) => [{ text: block.ordered ? `${index + 1}. ` : '• ' }, ...item]);
    if (block.type === 'callout') return block.content;
    if (block.type === 'heading') return [[{ text: block.text, bold: true }]];
    return [];
  });
}

/** Plain text of blocks (for table cells). */
export function textOf(blocks: readonly Block[]): string {
  return inlinesOf(blocks)
    .map((runs) => runs.map((run) => run.text).join(''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---- Numbers --------------------------------------------------------------------------------------------------

export const formatR = (value: number | null | undefined, digits = 2): string =>
  value === null || value === undefined || !Number.isFinite(value)
    ? '–'
    : `${value > 0 ? '+' : ''}${value.toFixed(digits)}R`;

export const formatPercent = (value: number | null | undefined, digits = 0): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '–' : `${value.toFixed(digits)}%`;

export const formatMoney = (value: number | null | undefined, currency = 'USD'): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '–';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
};

export const formatCount = (value: number, one: string, many = `${one}s`) =>
  `${value.toLocaleString('en-US')} ${value === 1 ? one : many}`;

export const ratio = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

// ---- Questions and cards --------------------------------------------------------------------------------------

const LETTERS = 'ABCDEFGHIJ';

/** A text question as printed: lettered options, the answer by letter and text, the explanation. */
export function qaItem(question: QuestionItem, tag: string): QaItem | null {
  const answer = question.answer;
  const option = (id: string) => {
    const index = question.options.findIndex((item) => item.id === id);
    return index < 0 ? null : `${LETTERS[index] ?? '?'}. ${markdownText(question.options[index]!.text)}`;
  };
  switch (answer.type) {
    case 'single-choice':
      return {
        question: markdownText(question.stem),
        options: question.options.map((item, index) => `${LETTERS[index] ?? '?'}. ${markdownText(item.text)}`),
        answer: option(answer.optionId) ?? '',
        explanation: markdownText(question.explanation),
        tag,
      };
    case 'multi-select':
      return {
        question: `${markdownText(question.stem)} (Choose all that apply.)`,
        options: question.options.map((item, index) => `${LETTERS[index] ?? '?'}. ${markdownText(item.text)}`),
        answer: answer.optionIds.flatMap((id) => option(id) ?? []).join('; '),
        explanation: markdownText(question.explanation),
        tag,
      };
    case 'true-false':
      return {
        question: `True or false: ${markdownText(question.stem)}`,
        options: ['A. True', 'B. False'],
        answer: answer.value ? 'A. True' : 'B. False',
        explanation: markdownText(question.explanation),
        tag,
      };
    default:
      return null;
  }
}

/** Up to `limit` printable questions of a concept. */
export function conceptQuestions(practice: PracticeConceptChunk | undefined, limit: number, tag: string): QaItem[] {
  if (!practice || limit <= 0) return [];
  return practice.questions.flatMap((question) => qaItem(question, tag) ?? []).slice(0, limit);
}

export function conceptCards(practice: PracticeConceptChunk | undefined, tag: string): (CardItem & { id: string })[] {
  if (!practice) return [];
  return practice.cards.map((card) => ({
    id: card.id,
    front: markdownText(card.front.markdown),
    back: markdownText(card.back.markdown),
    tag,
  }));
}

/** The answer key chapter for questions printed without their answers. */
export function answerKeySection(items: readonly QaItem[]): ArtifactSection | null {
  if (items.length === 0) return null;
  return chapter('answer-key', 'Answer key', [
    paragraph('Answers to the practice questions, in the order they appear.', 'muted'),
    {
      type: 'table',
      columns: [
        { label: '#', weight: 3, align: 'right' },
        { label: 'Answer', weight: 26 },
        { label: 'Why', weight: 40 },
      ],
      rows: items.map((item, index) => [String(index + 1), item.answer, item.explanation]),
    },
  ]);
}

/** Libraries of a set of concept ids. */
export function librariesOf(conceptIds: readonly string[], context: BuildContext): LibraryId[] {
  return [...new Set(conceptIds.flatMap((id) => context.conceptById.get(id)?.library ?? []))];
}

/** The chosen concepts that have guides, in the order chosen. */
export function chosenGuides(settings: ArtifactSettings, data: BuildData): GuideConcept[] {
  return settings.conceptIds.flatMap((id) => data.guides.get(id) ?? []);
}

export function datasetOfCards(cards: readonly (CardItem & { id: string })[]): ArtifactDataset {
  return {
    id: 'flashcards',
    title: 'Flashcards',
    fileName: 'flashcards',
    columns: ['Front', 'Back', 'Tags', 'Card'],
    rows: cards.map((card) => [
      card.front,
      card.back,
      card.tag.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_'),
      card.id,
    ]),
  };
}
