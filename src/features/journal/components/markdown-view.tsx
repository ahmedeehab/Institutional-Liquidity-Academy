'use client';

/** Markdown notes rendered with the library's typography (the safe subset `lib/markdown.ts` reads). */

import { useMemo, type ReactNode } from 'react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { cn } from '@/lib/cn';
import { parseMarkdown } from '@/lib/markdown';

export function MarkdownView({ source, className, empty }: { source: string; className?: string; empty?: ReactNode }) {
  const nodes = useMemo(() => parseMarkdown(source), [source]);
  if (nodes.length === 0) return empty ? <>{empty}</> : null;
  return <ContentBlocks nodes={nodes} className={cn('text-sm', className)} />;
}
