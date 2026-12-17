/**
 * Compiled house Markdown (engines/content) to artifact blocks. Links inside the academy become plain text (a printed
 * guide has nowhere to go); external links keep their address. Interactive directives (checkpoints, replay and draw
 * tasks) have no printed form and are left out; callouts and key takeaways become callouts.
 */

import type { ContentNode, ElementNode } from '../content/blocks';
import type { Block, Inline, Tone } from './types';

const CALLOUT_TONES: Record<string, { tone: Tone; title: string }> = {
  note: { tone: 'note', title: 'Note' },
  tip: { tone: 'tip', title: 'Tip' },
  warning: { tone: 'warning', title: 'Warning' },
  risk: { tone: 'risk', title: 'Risk' },
};

interface Marks {
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  href?: string;
}

/** Inline runs of a node list; block elements inside are flattened with a space between them. */
export function contentInlines(nodes: readonly ContentNode[] | undefined, marks: Marks = {}): Inline[] {
  const runs: Inline[] = [];
  for (const node of nodes ?? []) {
    if (node.type === 'text') {
      const value = node.value.replace(/\s*\n\s*/g, ' ');
      if (value) runs.push({ text: value, ...marks });
      continue;
    }
    if (node.type === 'directive') {
      if (node.name === 'concept' || node.name === 'term') runs.push(...contentInlines(node.children, marks));
      continue;
    }
    switch (node.tagName) {
      case 'strong':
        runs.push(...contentInlines(node.children, { ...marks, bold: true }));
        break;
      case 'em':
        runs.push(...contentInlines(node.children, { ...marks, italic: true }));
        break;
      case 'code':
        runs.push(...contentInlines(node.children, { ...marks, code: true }));
        break;
      case 'del':
        runs.push(...contentInlines(node.children, marks));
        break;
      case 'a': {
        const target = typeof node.properties.href === 'string' ? node.properties.href : '';
        runs.push(...contentInlines(node.children, /^https?:\/\//.test(target) ? { ...marks, href: target } : marks));
        break;
      }
      case 'br':
        runs.push({ text: '\n', ...marks });
        break;
      case 'img':
        break;
      default: {
        const inner = contentInlines(node.children, marks);
        if (inner.length > 0 && runs.length > 0) runs.push({ text: ' ' });
        runs.push(...inner);
      }
    }
  }
  return mergeRuns(runs);
}

/** Joins neighbouring runs with the same marks, and trims the ends. */
export function mergeRuns(runs: readonly Inline[]): Inline[] {
  const merged: Inline[] = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (
      last &&
      last.bold === run.bold &&
      last.italic === run.italic &&
      last.code === run.code &&
      last.href === run.href
    )
      merged[merged.length - 1] = { ...last, text: last.text + run.text };
    else merged.push({ ...run });
  }
  const first = merged[0];
  if (first) merged[0] = { ...first, text: first.text.replace(/^\s+/, '') };
  const lastRun = merged[merged.length - 1];
  if (lastRun) merged[merged.length - 1] = { ...lastRun, text: lastRun.text.replace(/\s+$/, '') };
  return merged.filter((run) => run.text.length > 0);
}

function listItems(node: ElementNode): Inline[][] {
  const items: Inline[][] = [];
  for (const child of node.children) {
    if (child.type !== 'element' || child.tagName !== 'li') continue;
    const own = child.children.filter(
      (grand) => !(grand.type === 'element' && (grand.tagName === 'ul' || grand.tagName === 'ol')),
    );
    items.push(contentInlines(own));
    for (const nested of child.children)
      if (nested.type === 'element' && (nested.tagName === 'ul' || nested.tagName === 'ol'))
        for (const item of listItems(nested)) items.push([{ text: '– ' }, ...item]);
  }
  return items.filter((item) => item.length > 0);
}

function tableBlock(node: ElementNode): Block {
  const rows: string[][] = [];
  const headers: string[][] = [];
  const visit = (nodes: readonly ContentNode[], inHead: boolean) => {
    for (const child of nodes) {
      if (child.type !== 'element') continue;
      if (child.tagName === 'thead') visit(child.children, true);
      else if (child.tagName === 'tbody') visit(child.children, false);
      else if (child.tagName === 'tr') {
        const cells = child.children
          .filter((cell) => cell.type === 'element' && (cell.tagName === 'td' || cell.tagName === 'th'))
          .map((cell) =>
            contentInlines([cell])
              .map((run) => run.text)
              .join(''),
          );
        if (inHead) headers.push(cells);
        else rows.push(cells);
      }
    }
  };
  visit(node.children, false);
  const columns: string[] = headers[0] ?? rows.shift() ?? [];
  return { type: 'table', columns: columns.map((label) => ({ label })), rows };
}

/** Blocks of a node list (a Markdown section of a concept). */
export function contentBlocks(nodes: readonly ContentNode[] | undefined): Block[] {
  const blocks: Block[] = [];
  let loose: ContentNode[] = [];
  const flushLoose = () => {
    const content = contentInlines(loose);
    if (content.length > 0) blocks.push({ type: 'paragraph', content });
    loose = [];
  };
  for (const node of nodes ?? []) {
    if (node.type === 'text' || (node.type === 'directive' && (node.name === 'concept' || node.name === 'term'))) {
      loose.push(node);
      continue;
    }
    if (node.type === 'element' && ['strong', 'em', 'code', 'a', 'span', 'sup', 'del', 'br'].includes(node.tagName)) {
      loose.push(node);
      continue;
    }
    flushLoose();
    if (node.type === 'directive') {
      if (node.name === 'callout') {
        const callout = CALLOUT_TONES[node.attributes.type] ?? { tone: 'note' as Tone, title: 'Note' };
        blocks.push({ type: 'callout', tone: callout.tone, title: callout.title, content: paragraphs(node.children) });
      } else if (node.name === 'key-takeaways') {
        blocks.push({ type: 'callout', tone: 'tip', title: 'Key takeaways', content: paragraphs(node.children) });
      }
      continue;
    }
    switch (node.tagName) {
      case 'p': {
        const content = contentInlines(node.children);
        if (content.length > 0) blocks.push({ type: 'paragraph', content });
        break;
      }
      case 'h2':
      case 'h3':
      case 'h4':
        blocks.push({
          type: 'heading',
          level: node.tagName === 'h2' ? 2 : node.tagName === 'h3' ? 3 : 4,
          text: contentInlines(node.children)
            .map((run) => run.text)
            .join(''),
        });
        break;
      case 'ul':
      case 'ol': {
        const items = listItems(node);
        if (items.length > 0) blocks.push({ type: 'list', ordered: node.tagName === 'ol', items });
        break;
      }
      case 'blockquote':
        blocks.push({ type: 'callout', tone: 'neutral', title: '', content: paragraphs(node.children) });
        break;
      case 'table':
        blocks.push(tableBlock(node));
        break;
      case 'pre':
        blocks.push({ type: 'paragraph', content: contentInlines(node.children, { code: true }) });
        break;
      case 'hr':
        blocks.push({ type: 'rule' });
        break;
      default: {
        const content = contentInlines([node]);
        if (content.length > 0) blocks.push({ type: 'paragraph', content });
      }
    }
  }
  flushLoose();
  return blocks;
}

/** Paragraph runs of a node list, for callouts: lists become "• item" paragraphs. */
function paragraphs(nodes: readonly ContentNode[]): Inline[][] {
  return contentBlocks(nodes).flatMap((block): Inline[][] => {
    if (block.type === 'paragraph') return [block.content];
    if (block.type === 'list') return block.items.map((item) => [{ text: '• ' }, ...item]);
    if (block.type === 'callout') return block.content;
    if (block.type === 'heading') return [[{ text: block.text, bold: true }]];
    return [];
  });
}
