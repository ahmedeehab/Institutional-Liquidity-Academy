/**
 * Markdown → ContentNode trees (Blueprint §8.6). Content is Markdown plus directives, never MDX:
 * the compiler emits a serializable tree with only the allowed tags and known directives.
 */

import type { Root, RootContent, PhrasingContent } from 'mdast';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import type { AllowedTag, ContentNode, ElementNode } from '../../src/engines/content';

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);

export interface MarkdownIssue {
  message: string;
}

const element = (
  tagName: AllowedTag,
  children: ContentNode[],
  properties: ElementNode['properties'] = {},
): ElementNode => ({
  type: 'element',
  tagName,
  properties,
  children,
});

function inline(nodes: PhrasingContent[], issues: MarkdownIssue[]): ContentNode[] {
  return nodes.flatMap((node) => convert(node, issues));
}

function textOf(node: { children?: unknown[]; value?: unknown }): string {
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map((child) => textOf(child as { children?: unknown[]; value?: unknown })).join('');
}

function convert(node: RootContent, issues: MarkdownIssue[]): ContentNode[] {
  switch (node.type) {
    case 'paragraph':
      return [element('p', inline(node.children, issues))];
    case 'heading':
      return [element(node.depth <= 2 ? 'h3' : 'h4', inline(node.children, issues))];
    case 'text':
      return [{ type: 'text', value: node.value }];
    case 'strong':
      return [element('strong', inline(node.children, issues))];
    case 'emphasis':
      return [element('em', inline(node.children, issues))];
    case 'delete':
      return [element('del', inline(node.children, issues))];
    case 'inlineCode':
      return [element('code', [{ type: 'text', value: node.value }])];
    case 'code':
      return [element('pre', [element('code', [{ type: 'text', value: node.value }])])];
    case 'break':
      return [element('br', [])];
    case 'thematicBreak':
      return [element('hr', [])];
    case 'blockquote':
      return [
        element(
          'blockquote',
          node.children.flatMap((child) => convert(child, issues)),
        ),
      ];
    case 'list':
      return [
        element(
          node.ordered ? 'ol' : 'ul',
          node.children.map((item) =>
            element(
              'li',
              item.children.flatMap((child) =>
                // Tight list items render their paragraph content inline.
                child.type === 'paragraph' && !node.spread ? inline(child.children, issues) : convert(child, issues),
              ),
            ),
          ),
        ),
      ];
    case 'link':
      if (!/^(https?:|\/|#)/.test(node.url))
        issues.push({ message: `link "${node.url}" must be absolute, site-relative or a fragment` });
      return [
        element('a', inline(node.children, issues), {
          href: node.url,
          ...(node.url.startsWith('http') ? { rel: 'noopener noreferrer', target: '_blank' } : {}),
        }),
      ];
    case 'table': {
      const [head, ...rows] = node.children;
      const cells = (row: (typeof node.children)[number], tag: 'th' | 'td') =>
        element(
          'tr',
          row.children.map((cell) => element(tag, inline(cell.children, issues))),
        );
      return [
        element('table', [
          ...(head ? [element('thead', [cells(head, 'th')])] : []),
          element(
            'tbody',
            rows.map((row) => cells(row, 'td')),
          ),
        ]),
      ];
    }
    case 'textDirective': {
      const id = node.attributes?.id ?? '';
      const label = textOf(node);
      if (node.name === 'concept' || node.name === 'term') {
        if (!id) issues.push({ message: `:${node.name}[${label}] needs an {id}` });
        return [{ type: 'directive', name: node.name, attributes: { id }, children: [{ type: 'text', value: label }] }];
      }
      // "08:30" parses as text "08" plus a directive named "30": give the text back unchanged.
      if (!/^\d/.test(node.name)) issues.push({ message: `unknown inline directive ":${node.name}"` });
      return [{ type: 'text', value: `:${node.name}${label ? `[${label}]` : ''}` }];
    }
    case 'containerDirective': {
      if (node.name === 'callout') {
        const type = node.attributes?.type ?? 'note';
        if (!['note', 'tip', 'warning', 'risk'].includes(type))
          issues.push({ message: `callout type "${type}" is not one of note, tip, warning, risk` });
        return [
          {
            type: 'directive',
            name: 'callout',
            attributes: { type: type as 'note' | 'tip' | 'warning' | 'risk' },
            children: node.children.flatMap((child) => convert(child, issues)),
          },
        ];
      }
      if (node.name === 'key-takeaways') {
        return [
          {
            type: 'directive',
            name: 'key-takeaways',
            attributes: {},
            children: node.children.flatMap((child) => convert(child, issues)),
          },
        ];
      }
      issues.push({ message: `unknown container directive ":::${node.name}"` });
      return node.children.flatMap((child) => convert(child, issues));
    }
    case 'leafDirective':
      issues.push({ message: `leaf directive "::${node.name}" is not supported in this field` });
      return [];
    case 'html':
      issues.push({ message: 'raw HTML is not allowed in content' });
      return [];
    default:
      return [];
  }
}

/** Compiles one Markdown string. Issues are returned, never thrown. */
export function compileMarkdown(markdown: string): { nodes: ContentNode[]; issues: MarkdownIssue[] } {
  const issues: MarkdownIssue[] = [];
  const tree = processor.runSync(processor.parse(markdown)) as Root;
  const nodes = tree.children.flatMap((node) => convert(node, issues));
  return { nodes, issues };
}

/** Splits a Markdown document into sections by its level-2 headings. */
export function splitSections(markdown: string): Map<string, string> {
  const sections = new Map<string, string>();
  let current: string | null = null;
  let buffer: string[] = [];
  const flush = () => {
    if (current !== null) sections.set(current, buffer.join('\n').trim());
  };
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (match) {
      flush();
      current = match[1]!.toLowerCase();
      buffer = [];
    } else buffer.push(line);
  }
  flush();
  return sections;
}
