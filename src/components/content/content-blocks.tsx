/**
 * Renders compiled content trees (Blueprint §8.6). The compiler has already reduced Markdown to the
 * allowed tags and known directives, so this is a plain mapping with the academy's typography. No
 * hooks: it renders in server components at build time and inside client components alike.
 */

import Link from 'next/link';
import type { ReactNode } from 'react';
import { CircleAlert, Info, Lightbulb, ShieldAlert } from 'lucide-react';
import type { ContentNode, ElementNode } from '@/engines/content';
import { cn } from '@/lib/cn';

const TAG_CLASSES: Partial<Record<ElementNode['tagName'], string>> = {
  p: 'leading-relaxed [&:not(:first-child)]:mt-3',
  h3: 'mt-6 text-base font-semibold first:mt-0',
  h4: 'mt-4 text-sm font-semibold first:mt-0',
  ul: 'mt-3 list-disc space-y-1.5 pl-5 first:mt-0 marker:text-muted-foreground',
  ol: 'mt-3 list-decimal space-y-1.5 pl-5 first:mt-0 marker:text-muted-foreground',
  li: 'leading-relaxed pl-0.5',
  strong: 'font-semibold text-foreground',
  em: 'italic',
  code: 'rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]',
  pre: 'mt-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs',
  blockquote: 'mt-3 border-l-2 pl-4 text-muted-foreground',
  a: 'font-medium text-primary underline-offset-4 hover:underline',
  table: 'mt-3 w-full border-collapse text-sm',
  th: 'border-b px-2 py-1.5 text-left font-medium',
  td: 'border-b px-2 py-1.5 align-top',
  hr: 'my-6 border-border',
};

const CALLOUTS = {
  note: { icon: Info, title: 'Note', className: 'border-info/40 bg-info/8' },
  tip: { icon: Lightbulb, title: 'Tip', className: 'border-success/40 bg-success/8' },
  warning: { icon: CircleAlert, title: 'Warning', className: 'border-warning/40 bg-warning/8' },
  risk: { icon: ShieldAlert, title: 'Risk', className: 'border-bear/40 bg-bear/8' },
} as const;

function render(nodes: ContentNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}${index}`;
    if (node.type === 'text') return node.value;
    if (node.type === 'element') {
      const children = render(node.children, `${key}.`);
      if (node.tagName === 'a') {
        const href = String(node.properties.href ?? '#');
        return href.startsWith('/') ? (
          <Link key={key} href={href as never} className={TAG_CLASSES.a}>
            {children}
          </Link>
        ) : (
          <a key={key} href={href} rel="noopener noreferrer" target="_blank" className={TAG_CLASSES.a}>
            {children}
          </a>
        );
      }
      if (node.tagName === 'table') {
        return (
          <div key={key} className="overflow-x-auto">
            <table className={TAG_CLASSES.table}>{children}</table>
          </div>
        );
      }
      const Tag = node.tagName as 'p';
      return (
        <Tag key={key} className={TAG_CLASSES[node.tagName]}>
          {children.length > 0 ? children : undefined}
        </Tag>
      );
    }
    switch (node.name) {
      case 'concept':
        return (
          <Link key={key} href={`/concepts/${node.attributes.id}` as never} className={TAG_CLASSES.a}>
            {render(node.children, `${key}.`)}
          </Link>
        );
      case 'term':
        return (
          <Link
            key={key}
            href={`/glossary/${node.attributes.id}` as never}
            className="underline decoration-dotted underline-offset-4 hover:text-primary"
          >
            {render(node.children, `${key}.`)}
          </Link>
        );
      case 'callout': {
        const callout = CALLOUTS[node.attributes.type];
        const Icon = callout.icon;
        return (
          <aside key={key} className={cn('mt-4 flex gap-3 rounded-lg border p-3 text-sm', callout.className)}>
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-medium">{callout.title}</p>
              {render(node.children, `${key}.`)}
            </div>
          </aside>
        );
      }
      case 'key-takeaways':
        return (
          <aside key={key} className="mt-4 rounded-lg border bg-muted/40 p-4 text-sm">
            <p className="mb-2 font-semibold">Key takeaways</p>
            {render(node.children, `${key}.`)}
          </aside>
        );
      default:
        return null;
    }
  });
}

export function ContentBlocks({ nodes, className }: { nodes: ContentNode[] | undefined; className?: string }) {
  if (!nodes || nodes.length === 0) return null;
  return <div className={cn('text-sm text-foreground/90', className)}>{render(nodes, '')}</div>;
}

/** For one-paragraph fields rendered inline (table cells, chips): drops the outer paragraph. */
export function InlineContent({ nodes }: { nodes: ContentNode[] | undefined }) {
  if (!nodes || nodes.length === 0) return null;
  const [first] = nodes;
  if (nodes.length === 1 && first?.type === 'element' && first.tagName === 'p')
    return <>{render(first.children, '')}</>;
  return <>{render(nodes, '')}</>;
}
