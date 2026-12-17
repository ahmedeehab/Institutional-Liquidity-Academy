/**
 * The ten comparison dimensions as a grid: a label column and two content columns, stacked on phones with each
 * cell labelled. Class pairs (ComparisonTable) and lookalike pairs (LookalikeTable) share this layout; they only
 * differ in what goes in the headers and cells. Renders on the server.
 */

import type { ReactNode } from 'react';
import { COMPARISON_DIMENSION_LABELS } from '@/config/labels';
import { COMPARISON_DIMENSIONS, type ComparisonDimension } from '@/engines/core';
import { cn } from '@/lib/cn';

export interface DimensionColumn {
  key: string;
  /** Header cell content (desktop). */
  header: ReactNode;
  /** Label shown above each cell when the grid stacks on narrow screens. */
  stackedLabel: ReactNode;
  /** The column the reader is studying; it is tinted. */
  emphasised?: boolean;
}

export function DimensionGrid({
  columns,
  cell,
  note,
}: {
  columns: readonly [DimensionColumn, DimensionColumn];
  cell: (dimension: ComparisonDimension, column: 0 | 1) => ReactNode;
  /** An optional full-width line under a dimension's row. */
  note?: (dimension: ComparisonDimension) => ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="grid grid-cols-1 md:grid-cols-[11rem_1fr_1fr]">
        <div className="hidden border-b bg-muted/40 p-3 text-xs font-medium text-muted-foreground md:block">
          Dimension
        </div>
        {columns.map((column) => (
          <div
            key={column.key}
            className={cn('hidden border-b bg-muted/40 p-3 md:block', column.emphasised && 'bg-primary/8')}
          >
            {column.header}
          </div>
        ))}
        {COMPARISON_DIMENSIONS.map((dimension) => {
          const line = note?.(dimension);
          return (
            <div key={dimension} className="contents">
              <div className="border-b bg-muted/20 px-3 pt-3 text-sm font-medium md:py-3">
                {COMPARISON_DIMENSION_LABELS[dimension]}
              </div>
              {columns.map((column, index) => (
                <div key={column.key} className={cn('border-b p-3', column.emphasised && 'bg-primary/5')}>
                  <span className="mb-1 block md:hidden">{column.stackedLabel}</span>
                  {cell(dimension, index as 0 | 1)}
                </div>
              ))}
              {line !== undefined && line !== null && line !== false && line !== '' ? (
                <div className="border-b px-3 py-2 text-xs text-muted-foreground md:col-span-3">{line}</div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
