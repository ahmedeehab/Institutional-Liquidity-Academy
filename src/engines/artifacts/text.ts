/**
 * Text helpers for building artifact documents: inline runs from plain text or the house Markdown, blocks from
 * user-written Markdown (journal reviews, playbook notes), plain text of a document, word counts and file names.
 */

import type { ArtifactDocument, Block, Inline } from './types';

export function text(value: string, marks: Omit<Inline, 'text'> = {}): Inline {
  return { text: value, ...marks };
}

export function plain(inlines: readonly Inline[]): string {
  return inlines.map((run) => run.text).join('');
}

/** Collapses runs of white space the way a browser does, keeping hard line breaks. */
export function collapse(value: string): string {
  return value
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
}

const INLINE_PATTERN =
  /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|:(?:concept|term)\[[^\]]*\]\{[^}]*\})/g;

/**
 * Inline runs from one paragraph of Markdown: strong, emphasis, code, links and the `:concept[...]{...}` and
 * `:term[...]{...}` directives (which keep their label). Single line breaks become spaces.
 */
export function markdownInline(markdown: string): Inline[] {
  const source = markdown.replace(/\s*\n\s*/g, ' ');
  const runs: Inline[] = [];
  let last = 0;
  for (const match of source.matchAll(INLINE_PATTERN)) {
    const index = match.index;
    if (index > last) runs.push({ text: source.slice(last, index) });
    const token = match[0];
    if (token.startsWith('**') || token.startsWith('__')) runs.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith('`')) runs.push({ text: token.slice(1, -1), code: true });
    else if (token.startsWith('[')) {
      const linkText = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const label = linkText?.[1] ?? token;
      const url = linkText?.[2] ?? '';
      runs.push(/^https?:\/\//.test(url) ? { text: label, href: url } : { text: label });
    } else if (token.startsWith(':')) runs.push({ text: /\[([^\]]*)\]/.exec(token)?.[1] ?? '' });
    else runs.push({ text: token.slice(1, -1), italic: true });
    last = index + token.length;
  }
  if (last < source.length) runs.push({ text: source.slice(last) });
  return runs.filter((run) => run.text.length > 0);
}

/** Plain text of the house Markdown: marks go, directive and link labels stay. */
export function markdownText(markdown: string): string {
  return plain(markdownInline(markdown)).replace(/\s+/g, ' ').trim();
}

/**
 * Blocks from free Markdown written by the learner: paragraphs, `#` headings (as level 3 and 4), bullet and numbered
 * lists, `- [ ]` and `- [x]` checklists, and `>` quotes (as notes). Anything else is kept as paragraph text.
 */
export function markdownBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let checklist: { text: string; checked: boolean }[] | null = null;
  let quote: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', content: markdownInline(paragraph.join(' ')) });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: 'list', ordered: list.ordered, items: list.items.map(markdownInline) });
    list = null;
  };
  const flushChecklist = () => {
    if (checklist)
      blocks.push({ type: 'checklist', items: checklist.map((item) => ({ ...item, text: markdownText(item.text) })) });
    checklist = null;
  };
  const flushQuote = () => {
    if (quote.length > 0)
      blocks.push({ type: 'callout', tone: 'neutral', title: '', content: [markdownInline(quote.join(' '))] });
    quote = [];
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushChecklist();
    flushQuote();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    if (trimmed === '') {
      flushAll();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    const task = /^[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(trimmed);
    const bullet = /^[-*+]\s+(.*)$/.exec(trimmed);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    const quoted = /^>\s?(.*)$/.exec(trimmed);
    if (heading) {
      flushAll();
      blocks.push({ type: 'heading', level: heading[1]!.length <= 2 ? 3 : 4, text: markdownText(heading[2]!) });
    } else if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll();
      blocks.push({ type: 'rule' });
    } else if (task) {
      flushParagraph();
      flushList();
      flushQuote();
      checklist ??= [];
      checklist.push({ text: task[2]!, checked: task[1] !== ' ' });
    } else if (bullet || numbered) {
      flushParagraph();
      flushChecklist();
      flushQuote();
      const ordered = numbered !== null;
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]!);
    } else if (quoted) {
      flushParagraph();
      flushList();
      flushChecklist();
      quote.push(quoted[1]!);
    } else if (list && /^\s{2,}/.test(raw)) {
      const items = list.items;
      items[items.length - 1] = `${items[items.length - 1] ?? ''} ${trimmed}`;
    } else {
      flushList();
      flushChecklist();
      flushQuote();
      paragraph.push(trimmed);
    }
  }
  flushAll();
  return blocks;
}

/** The words of a block, for counts and search. */
export function blockText(block: Block): string {
  switch (block.type) {
    case 'heading':
      return block.text;
    case 'paragraph':
      return plain(block.content);
    case 'list':
      return block.items.map(plain).join(' ');
    case 'checklist':
      return block.items.map((item) => `${item.text} ${item.detail ?? ''}`).join(' ');
    case 'table':
      return [...block.columns.map((column) => column.label), ...block.rows.flat(), block.caption ?? ''].join(' ');
    case 'callout':
      return `${block.title} ${block.content.map(plain).join(' ')}`;
    case 'facts':
      return block.items.map((item) => `${item.label} ${item.value}`).join(' ');
    case 'stats':
      return block.items.map((item) => `${item.label} ${item.value} ${item.detail ?? ''}`).join(' ');
    case 'bars':
      return `${block.title} ${block.items.map((item) => `${item.label} ${item.display}`).join(' ')}`;
    case 'line':
      return block.title;
    case 'figure':
      return `${block.title} ${block.caption}`;
    case 'cards':
      return block.cards.map((card) => `${card.front} ${card.back}`).join(' ');
    case 'qa':
      return block.items.map((item) => `${item.question} ${item.options.join(' ')} ${item.explanation}`).join(' ');
    case 'lines':
      return block.label ?? '';
    case 'rule':
    case 'page-break':
      return '';
  }
}

export function documentText(document: ArtifactDocument): string {
  return [
    document.title,
    document.subtitle,
    document.summary,
    ...document.sections.flatMap((section) => [section.title, ...section.blocks.map(blockText)]),
  ].join('\n');
}

export function wordCount(document: ArtifactDocument): number {
  const words = documentText(document).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return words?.length ?? 0;
}

/** A file name from a title: letters, digits and hyphens, at most 80 characters. */
export function fileStem(title: string): string {
  const stem = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
  return stem || 'artifact';
}
