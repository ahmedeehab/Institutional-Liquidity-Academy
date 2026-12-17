import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/common/page-header';
import { ContentBlocks } from '@/components/content/content-blocks';
import { ClassificationBadge } from '@/components/domain/chips';
import { CLASS_LABELS, comparisonPairLabel } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { isComparisonPair } from '@/content-runtime/nav-catalog';
import { conceptCards, libraryIndex } from '@/content-runtime/library.server';
import { COMPARISON_PAIRS, COMPARISON_PAIR_IDS, type BaseLiquidityClass } from '@/engines/core';
import { ComparisonTable } from '@/features/compare/components/comparison-table';
import { LookalikeCard, LookalikeTable } from '@/features/compare/components/lookalike-table';
import { lookalikeComparison, lookalikePairs, lookalikesOf } from '@/features/compare/lookalikes.server';
import { ExampleColumns } from '@/features/concepts/components/example-columns';
import { conceptPageData, type ConceptPageData } from '@/features/concepts/server';

type Params = { pair: string };

/** The concept whose clean example illustrates each class. */
const EXEMPLAR: Record<BaseLiquidityClass, string> = {
  sweep: 'liquidity-sweeps',
  grab: 'liquidity-grabs',
  reclaim: 'liquidity-reclaims',
  breakout: 'liquidity-breakouts',
};

export const dynamicParams = false;

/** A concept's page data for a comparison; a comparison never ships without both of its examples. */
function exampleOf(conceptId: string): ConceptPageData {
  const data = conceptPageData(conceptId);
  if (!data) throw new Error(`The comparison needs the ${conceptId} concept, which is not in the library`);
  return data;
}

export function generateStaticParams(): Params[] {
  return [...COMPARISON_PAIR_IDS.map((pair) => ({ pair })), ...lookalikePairs().map((pair) => ({ pair: pair.id }))];
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { pair } = await params;
  if (isComparisonPair(pair)) return pageMetadata('comparePair', { title: comparisonPairLabel(pair) });
  const lookalike = lookalikeComparison(pair);
  return pageMetadata('comparePair', {
    title: lookalike?.title,
    description: lookalike ? `How to tell ${lookalike.title} apart, across ten dimensions.` : undefined,
  });
}

export default async function ComparePairPage({ params }: { params: Promise<Params> }) {
  const { pair: pairId } = await params;
  const pair = COMPARISON_PAIRS.find((candidate) => candidate.id === pairId);
  if (!pair) {
    const lookalike = lookalikeComparison(pairId);
    if (!lookalike) notFound();
    return <LookalikePage pairId={pairId} />;
  }
  const library = libraryIndex();
  const cards = conceptCards();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="compare"
        eyebrow={
          <Link href={href('compare')} className="hover:text-foreground">
            Compare
          </Link>
        }
        title={comparisonPairLabel(pair.id)}
      />
      <ContentBlocks nodes={library.md[`compare.${pair.id}.summary`]} className="max-w-3xl text-base" />

      <ExampleColumns
        columns={([pair.a, pair.b] as const).map((cls) => ({
          key: cls,
          classification: cls,
          label: `${CLASS_LABELS[cls]} example`,
          data: exampleOf(EXEMPLAR[cls]),
        }))}
      />

      <section aria-labelledby="dimensions" className="flex flex-col gap-3">
        <h2 id="dimensions" className="text-base font-semibold">
          Ten dimensions
        </h2>
        <ComparisonTable pair={pair.id} a={pair.a} b={pair.b} md={library.md} />
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {([pair.a, pair.b] as const).map((cls) => {
          const members = cards.filter((card) => card.classification === cls || card.hybridSequence?.includes(cls));
          return (
            <section key={cls} aria-label={`${CLASS_LABELS[cls]} concepts`} className="rounded-lg border bg-card p-4">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                Concepts that are or contain a <ClassificationBadge value={cls} />
              </h2>
              <ul className="grid gap-1 text-sm">
                {members.map((card) => (
                  <li key={card.id}>
                    <Link
                      href={href('concept', { concept: card.id })}
                      className="text-muted-foreground hover:text-foreground hover:underline"
                    >
                      {card.title}
                      {card.classification === 'hybrid' && <span className="text-xs"> (hybrid)</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** Two concepts that look alike on a chart: the verdict, both clean examples and the ten dimensions. */
function LookalikePage({ pairId }: { pairId: string }) {
  const comparison = lookalikeComparison(pairId);
  if (!comparison) notFound();
  const sides = [comparison.a, comparison.b];
  const related = [
    ...new Map(sides.flatMap((side) => lookalikesOf(side.card.id)).map((pair) => [pair.id, pair] as const)).values(),
  ]
    .filter((pair) => pair.id !== comparison.pair.id)
    .map((pair) => lookalikeComparison(pair.id))
    .filter((item) => item !== null);
  const classes = new Set(
    sides.flatMap((side) => {
      const c = side.bundle.concept.classification;
      return c.hybridSequence ?? (c.primary === 'hybrid' ? [] : [c.primary]);
    }),
  );
  const classPairs = COMPARISON_PAIRS.filter((pair) => classes.has(pair.a) && classes.has(pair.b));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="compare"
        eyebrow={
          <Link href={href('compare')} className="hover:text-foreground">
            Compare · Lookalikes
          </Link>
        }
        title={comparison.title}
      />
      <ContentBlocks nodes={comparison.verdict} className="max-w-3xl text-base" />

      <ExampleColumns
        columns={sides.map((side) => ({
          key: side.card.id,
          classification: side.card.classification,
          label: `${side.card.title} example`,
          data: exampleOf(side.card.id),
        }))}
      />

      <section aria-labelledby="dimensions" className="flex flex-col gap-3">
        <h2 id="dimensions" className="text-base font-semibold">
          Ten dimensions
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Each cell is the concept&rsquo;s own account: its intent, candle and structure behaviour, mechanics and
          failure characteristics.
        </p>
        <LookalikeTable comparison={comparison} />
      </section>

      {(related.length > 0 || classPairs.length > 0) && (
        <section aria-labelledby="related-comparisons" className="flex flex-col gap-3">
          <h2 id="related-comparisons" className="text-base font-semibold">
            Related comparisons
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {related.map((item) => (
              <li key={item.pair.id}>
                <LookalikeCard comparison={item} />
              </li>
            ))}
            {classPairs.map((pair) => (
              <li key={pair.id}>
                <Link
                  href={href('comparePair', { pair: pair.id })}
                  className="flex h-full flex-col gap-2 rounded-lg border bg-card p-4 hover:border-primary/50"
                >
                  <h3 className="text-sm font-semibold">{comparisonPairLabel(pair.id)}</h3>
                  <p className="text-sm text-muted-foreground">
                    The two classes these concepts belong to, compared in general.
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
