import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { ContentBlocks } from '@/components/content/content-blocks';
import { ClassificationBadge } from '@/components/domain/chips';
import { COMPARISON_DIMENSION_LABELS, FAMILY_GROUP_LABELS, comparisonPairLabel } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { conceptCards, libraryIndex } from '@/content-runtime/library.server';
import { COMPARISON_DIMENSIONS, COMPARISON_PAIRS } from '@/engines/core';
import { LookalikeCard } from '@/features/compare/components/lookalike-table';
import { lookalikeGroups } from '@/features/compare/lookalikes.server';

export const metadata = pageMetadata('compare');

export default function ComparePage() {
  const library = libraryIndex();
  const cards = conceptCards();
  const count = (cls: string) => cards.filter((card) => card.classification === cls).length;
  const groups = lookalikeGroups();
  const lookalikes = groups.reduce((sum, group) => sum + group.items.length, 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="compare"
        title="Compare the classes"
        description="Sweep, grab, reclaim and breakout start the same way: price trades through a pool. These six comparisons separate them across ten dimensions, from the smart money objective to the failure conditions. Below them, the lookalikes from the price action, inducement, entry model and A+ model libraries: concepts that are easy to confuse on a chart, compared the same way."
      />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {COMPARISON_PAIRS.map((pair) => (
          <li key={pair.id}>
            <Link
              href={href('comparePair', { pair: pair.id })}
              className="flex h-full flex-col gap-3 rounded-lg border bg-card p-4 hover:border-primary/50"
            >
              <div className="flex items-center gap-2">
                <ClassificationBadge value={pair.a} />
                <span className="text-xs text-muted-foreground">vs</span>
                <ClassificationBadge value={pair.b} />
              </div>
              <h2 className="text-base font-semibold">{comparisonPairLabel(pair.id)}</h2>
              <ContentBlocks nodes={library.md[`compare.${pair.id}.summary`]} className="text-muted-foreground" />
              <span className="mt-auto flex items-center justify-between text-xs text-muted-foreground">
                <span className="numeric">
                  {count(pair.a)} + {count(pair.b)} concepts
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-primary">
                  Compare <ArrowRight className="size-3.5" aria-hidden />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <section aria-labelledby="lookalikes" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="lookalikes" className="text-base font-semibold">
            Lookalikes
          </h2>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {lookalikes} pairs of concepts that look alike on a chart. Each comparison takes every cell from the two
            concepts&rsquo; own mechanics, intent and failures, and ends in a verdict on how to tell them apart.
          </p>
        </div>
        {groups.map((group) => (
          <div key={group.family} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">{FAMILY_GROUP_LABELS[group.family]}</h3>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => (
                <li key={item.pair.id}>
                  <LookalikeCard comparison={item} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section aria-labelledby="dimensions" className="rounded-lg border bg-card p-4">
        <h2 id="dimensions" className="mb-2 text-sm font-semibold">
          The ten dimensions
        </h2>
        <ol className="grid gap-x-6 gap-y-1 text-sm text-muted-foreground sm:grid-cols-2 lg:grid-cols-5">
          {COMPARISON_DIMENSIONS.map((dimension, index) => (
            <li key={dimension}>
              <span className="numeric mr-1.5">{index + 1}.</span>
              {COMPARISON_DIMENSION_LABELS[dimension]}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
