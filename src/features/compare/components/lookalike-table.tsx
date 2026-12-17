/**
 * Two lookalike concepts across the ten comparison dimensions. Used on /compare/[pair] and on each concept's
 * Compare tab, where the concept being studied is emphasised. Renders on the server: no client JavaScript.
 */

import Link from 'next/link';
import { ContentBlocks, InlineContent } from '@/components/content/content-blocks';
import { ClassificationBadge } from '@/components/domain/chips';
import { CLASS_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import type { LookalikeComparison, LookalikeSide } from '../lookalikes.server';
import { DimensionGrid } from './dimension-grid';

function SideHeading({ side }: { side: LookalikeSide }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Link href={href('concept', { concept: side.card.id })} className="text-sm font-semibold hover:underline">
        {side.card.title}
      </Link>
      <ClassificationBadge value={side.card.classification} />
    </span>
  );
}

export function LookalikeTable({
  comparison,
  emphasis = null,
}: {
  comparison: LookalikeComparison;
  /** The concept the reader is studying; its column is emphasised. */
  emphasis?: string | null;
}) {
  const sides = [comparison.a, comparison.b] as const;
  const column = (side: LookalikeSide) => ({
    key: side.card.id,
    header: <SideHeading side={side} />,
    stackedLabel: <span className="text-xs font-medium text-muted-foreground">{side.card.title}</span>,
    emphasised: emphasis === side.card.id,
  });
  return (
    <DimensionGrid
      columns={[column(sides[0]), column(sides[1])]}
      cell={(dimension, index) => {
        const cell = sides[index].cells[dimension];
        return (
          <>
            {cell.failures ? (
              <ul className="flex flex-col gap-1.5 text-sm">
                {cell.failures.map((failure) => (
                  <li key={failure.signal}>
                    <span className="font-medium">{failure.signal}.</span> <InlineContent nodes={failure.nodes} />
                  </li>
                ))}
              </ul>
            ) : (
              <ContentBlocks nodes={cell.nodes} />
            )}
            {cell.source === 'class' && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                From the {CLASS_LABELS[cell.sourceClass].toLowerCase()} class profile.
              </p>
            )}
          </>
        );
      }}
    />
  );
}

/** A link card for one lookalike pair: both concepts, their classes and the verdict. */
export function LookalikeCard({ comparison }: { comparison: LookalikeComparison }) {
  return (
    <Link
      href={href('comparePair', { pair: comparison.pair.id })}
      aria-label={comparison.title}
      className="flex h-full flex-col gap-2 rounded-lg border bg-card p-4 hover:border-primary/50"
    >
      <h3 className="text-sm leading-snug font-semibold">{comparison.title}</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        <ClassificationBadge value={comparison.a.card.classification} />
        <span className="text-xs text-muted-foreground">vs</span>
        <ClassificationBadge value={comparison.b.card.classification} />
      </div>
      <div className="line-clamp-4 text-sm text-muted-foreground">
        <ContentBlocks nodes={comparison.verdict} />
      </div>
    </Link>
  );
}
