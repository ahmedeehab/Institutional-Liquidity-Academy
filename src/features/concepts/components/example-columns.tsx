/**
 * Two concepts' examples side by side, each under its class badge and a link to the concept. Used by the class
 * and lookalike comparison pages. Server component.
 */

import Link from 'next/link';
import { ClassificationBadge } from '@/components/domain/chips';
import { href } from '@/config/route-utils';
import type { LiquidityClass } from '@/engines/core';
import type { ConceptPageData } from '../server';
import { ConceptExample } from './concept-example';

export interface ExampleColumn {
  key: string;
  /** The badge above the chart. */
  classification: LiquidityClass;
  /** Accessible name of the column. */
  label: string;
  data: ConceptPageData;
}

export function ExampleColumns({ columns }: { columns: readonly ExampleColumn[] }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {columns.map((column) => (
        <section key={column.key} aria-label={column.label} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <ClassificationBadge value={column.classification} size="md" />
            <Link
              href={href('concept', { concept: column.data.bundle.concept.id })}
              className="text-sm text-muted-foreground hover:text-foreground hover:underline"
            >
              {column.data.bundle.concept.title}
            </Link>
          </div>
          <ConceptExample data={column.data} compact />
        </section>
      ))}
    </div>
  );
}
