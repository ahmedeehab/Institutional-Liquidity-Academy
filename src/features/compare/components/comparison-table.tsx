/**
 * One class pair across the ten dimensions (Global Comparison Engine). Used on /compare/[pair] and, with
 * concept-specific overrides, on each concept's Compare tab.
 */

import { ContentBlocks } from '@/components/content/content-blocks';
import { ClassificationBadge } from '@/components/domain/chips';
import type { BaseLiquidityClass, ComparisonPairId } from '@/engines/core';
import type { ComparisonOverride } from '@/engines/comparison';
import type { ContentNode } from '@/engines/content';
import { DimensionGrid } from './dimension-grid';

export interface ComparisonTableProps {
  pair: ComparisonPairId;
  a: BaseLiquidityClass;
  b: BaseLiquidityClass;
  /** Compiled Markdown keyed `compare.<pair>.<dimension>.a|b`. */
  md: Record<string, ContentNode[]>;
  /** Concept-specific wording that replaces or annotates base cells. */
  overrides?: ComparisonOverride[];
  /** The class the reader is studying; its column is emphasised. */
  emphasis?: BaseLiquidityClass | null;
}

export function ComparisonTable({ pair, a, b, md, overrides = [], emphasis = null }: ComparisonTableProps) {
  const override = (dimension: string) => overrides.find((item) => item.pair === pair && item.dimension === dimension);
  const column = (cls: BaseLiquidityClass) => ({
    key: cls,
    header: <ClassificationBadge value={cls} />,
    stackedLabel: <ClassificationBadge value={cls} />,
    emphasised: emphasis === cls,
  });
  return (
    <DimensionGrid
      columns={[column(a), column(b)]}
      cell={(dimension, index) => {
        const side = index === 0 ? 'a' : 'b';
        const extra = override(dimension)?.[side];
        return (
          <>
            <ContentBlocks nodes={md[`compare.${pair}.${dimension}.${side}`]} />
            {extra && (
              <p className="mt-2 rounded-md bg-muted px-2 py-1.5 text-xs">
                <span className="font-medium">For this concept: </span>
                {extra}
              </p>
            )}
          </>
        );
      }}
      note={(dimension) => override(dimension)?.note}
    />
  );
}
