/**
 * A small, safe Markdown reader for the user's own notes (journal notes, reviews): headings, paragraphs with line
 * breaks, lists, quotes, code, bold, italics, strike-through and links. It builds the same content tree the compiled
 * library uses, so notes render with `ContentBlocks` and its typography; no HTML is ever passed through, and links
 * are kept only when they go to a web page or a page of the app.
 */

import type { AllowedTag, ContentNode, ElementNode } from '@/engines/content';

const text = (value: string): ContentNode => ({ type: 'text', value });
const element = (
  tagName: AllowedTag,
  children: ContentNode[],
  properties: ElementNode['properties'] = {},
): ElementNode => ({ type: 'element', tagName, properties, children });

/** A link target the notes may open: http(s) pages and the app's own paths; nothing else. */
export function safeHref(url: string): string | null {
  const trimmed = url.trim();
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed;
  if (/^\/(?!\/)[^\s]*$/.test(trimmed)) return trimmed;
  return null;
}

const ESCAPABLE = /[\\`*_[\]()~#>!+.-]/;
const isWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

/** Inline Markdown: code spans, bold, italics, strike-through, links and escapes. */
export function parseInline(source: string): ContentNode[] {
  const nodes: ContentNode[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer) nodes.push(text(buffer));
    buffer = '';
  };
  let index = 0;
  while (index < source.length) {
    const char = source[index]!;
    const next = source[index + 1];
    if (char === '\\' && next !== undefined && ESCAPABLE.test(next)) {
      buffer += next;
      index += 2;
      continue;
    }
    if (char === '`') {
      const end = source.indexOf('`', index + 1);
      if (end > index + 1) {
        flush();
        nodes.push(element('code', [text(source.slice(index + 1, end))]));
        index = end + 1;
        continue;
      }
    }
    const pair = source.slice(index, index + 2);
    if (pair === '**' || pair === '__' || pair === '~~') {
      const end = source.indexOf(pair, index + 2);
      if (end > index + 2 && source[index + 2] !== ' ') {
        flush();
        nodes.push(element(pair === '~~' ? 'del' : 'strong', parseInline(source.slice(index + 2, end))));
        index = end + 2;
        continue;
      }
    }
    if ((char === '*' || char === '_') && next !== undefined && next !== ' ' && next !== char) {
      // Underscores inside words (snake_case) stay text.
      if (char === '*' || !isWord(source[index - 1])) {
        let end = source.indexOf(char, index + 1);
        while (end > 0 && char === '_' && isWord(source[end + 1])) end = source.indexOf(char, end + 1);
        if (end > index + 1 && source[end - 1] !== ' ') {
          flush();
          nodes.push(element('em', parseInline(source.slice(index + 1, end))));
          index = end + 1;
          continue;
        }
      }
    }
    if (char === '[') {
      const match = /^\[([^\]\n]+)\]\(([^()\s]+)\)/.exec(source.slice(index));
      if (match) {
        flush();
        const href = safeHref(match[2]!);
        const label = parseInline(match[1]!);
        if (href) nodes.push(element('a', label, { href }));
        else nodes.push(...label);
        index += match[0].length;
        continue;
      }
    }
    buffer += char;
    index++;
  }
  flush();
  return nodes;
}

/** Inline content with the paragraph's line breaks kept (notes are typed line by line). */
function withBreaks(lines: string[]): ContentNode[] {
  const nodes: ContentNode[] = [];
  lines.forEach((line, index) => {
    if (index > 0) nodes.push(element('br', []));
    nodes.push(...parseInline(line.trim()));
  });
  return nodes;
}

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/;
const NUMBERED = /^\s{0,3}\d{1,9}[.)]\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const FENCE = /^\s{0,3}(```|~~~)/;

const special = (line: string) =>
  HEADING.test(line) ||
  RULE.test(line) ||
  BULLET.test(line) ||
  NUMBERED.test(line) ||
  QUOTE.test(line) ||
  FENCE.test(line);

/** Block-level Markdown into content nodes. */
export function parseMarkdown(source: string, depth = 0): ContentNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const nodes: ContentNode[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index]!;
    if (!line.trim()) {
      index++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      index++;
      while (index < lines.length && !lines[index]!.trimStart().startsWith(fence[1]!)) body.push(lines[index++]!);
      index++;
      nodes.push(element('pre', [element('code', [text(body.join('\n'))])]));
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      nodes.push(element(heading[1]!.length <= 2 ? 'h3' : 'h4', parseInline(heading[2]!)));
      index++;
      continue;
    }
    if (RULE.test(line)) {
      nodes.push(element('hr', []));
      index++;
      continue;
    }
    if (QUOTE.test(line) && depth < 3) {
      const body: string[] = [];
      while (index < lines.length && QUOTE.test(lines[index]!)) body.push(QUOTE.exec(lines[index++]!)![1]!);
      nodes.push(element('blockquote', parseMarkdown(body.join('\n'), depth + 1)));
      continue;
    }
    const bullet = BULLET.test(line);
    if (bullet || NUMBERED.test(line)) {
      const pattern = bullet ? BULLET : NUMBERED;
      const items: ContentNode[] = [];
      while (index < lines.length && pattern.test(lines[index]!)) {
        const item = [pattern.exec(lines[index++]!)![1]!];
        // Indented lines continue the item.
        while (index < lines.length && /^\s{2,}\S/.test(lines[index]!) && !special(lines[index]!))
          item.push(lines[index++]!);
        items.push(element('li', withBreaks(item)));
      }
      nodes.push(element(bullet ? 'ul' : 'ol', items));
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index]!.trim() && !special(lines[index]!)) paragraph.push(lines[index++]!);
    nodes.push(element('p', withBreaks(paragraph)));
  }
  return nodes;
}

/** Plain text of Markdown (for previews and search): markers dropped, lines joined. */
export function markdownToText(source: string, maxLength = Infinity): string {
  const plain = source
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > maxLength ? `${plain.slice(0, maxLength - 1).trimEnd()}…` : plain;
}
