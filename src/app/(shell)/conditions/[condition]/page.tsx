import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/common/page-header';
import { ContentBlocks, InlineContent } from '@/components/content/content-blocks';
import { ClassificationBadge } from '@/components/domain/chips';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/feedback';
import { CONDITION_LABELS, LIBRARY_LABELS } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { isMarketCondition } from '@/content-runtime/nav-catalog';
import { conceptBundle, conceptCards, conditionDefinition, indexMarkdown } from '@/content-runtime/library.server';
import { LIBRARY_IDS, MARKET_CONDITIONS, type ReliabilityTier } from '@/engines/core';
import { SectionCard, TierBadge } from '@/features/concepts/components/concept-sections';
import { ConceptExample } from '@/features/concepts/components/concept-example';
import { conditionShowcase } from '@/features/concepts/showcase.server';
import { ConditionParameters } from '@/features/conditions/components/condition-parameters';

type Params = { condition: string };
const TIER_ORDER: Record<ReliabilityTier, number> = { high: 0, moderate: 1, low: 2 };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return MARKET_CONDITIONS.map((condition) => ({ condition }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { condition } = await params;
  return pageMetadata('condition', { title: isMarketCondition(condition) ? CONDITION_LABELS[condition] : undefined });
}

export default async function ConditionPage({ params }: { params: Promise<Params> }) {
  const { condition } = await params;
  if (!isMarketCondition(condition)) notFound();
  const definition = conditionDefinition(condition);
  if (!definition) notFound();
  const cards = [...conceptCards()].sort(
    (a, b) =>
      TIER_ORDER[a.conditionTiers[condition]] - TIER_ORDER[b.conditionTiers[condition]] ||
      a.title.localeCompare(b.title),
  );
  const libraries = LIBRARY_IDS.map((library) => ({
    library,
    cards: cards.filter((card) => card.library === library),
  })).filter((group) => group.cards.length > 0);
  const showcase = conditionShowcase(condition);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="conditions"
        eyebrow={
          <Link href={href('conditions')} className="hover:text-foreground">
            Market conditions
          </Link>
        }
        title={definition.title}
        description={definition.summary}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <SectionCard title="What it looks like">
            <ContentBlocks nodes={indexMarkdown(`condition.${condition}.description`)} />
          </SectionCard>
          {showcase && (
            <section aria-labelledby="condition-example" className="flex flex-col gap-2">
              <h2 id="condition-example" className="text-base font-semibold">
                {showcase.data.bundle.concept.title} in this condition
              </h2>
              <ConceptExample
                data={showcase.data}
                compact
                initialArchetype={showcase.archetype}
                slots={showcase.slots}
              />
            </section>
          )}
        </div>
        <aside className="flex flex-col gap-6">
          <SectionCard title="Teaching notes">
            <ContentBlocks nodes={indexMarkdown(`condition.${condition}.teachingNotes`)} />
          </SectionCard>
          <SectionCard title="Generator settings" description="What every example in this condition is built with.">
            <ConditionParameters overlay={definition.overlay} />
          </SectionCard>
        </aside>
      </div>
      <section aria-labelledby="condition-concepts" className="flex flex-col gap-3">
        <h2 id="condition-concepts" className="text-base font-semibold">
          How every concept behaves here
        </h2>
        {libraries.map((group) => (
          <div key={group.library} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">
              {LIBRARY_LABELS[group.library]} <span className="numeric">({group.cards.length})</span>
            </h3>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Concept</TableHead>
                    <TableHead className="w-24">Class</TableHead>
                    <TableHead className="w-24">Reliability</TableHead>
                    <TableHead className="hidden md:table-cell">Behaviour</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.cards.map((card) => {
                    const bundle = conceptBundle(card.id);
                    return (
                      <TableRow key={card.id} className="align-top">
                        <TableCell className="font-medium whitespace-normal">
                          <Link
                            href={href('conceptTab', { concept: card.id, tab: 'examples' }, { condition })}
                            className="hover:underline"
                          >
                            {card.title}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <ClassificationBadge value={card.classification} />
                        </TableCell>
                        <TableCell>
                          <TierBadge tier={card.conditionTiers[condition]} />
                        </TableCell>
                        <TableCell className="hidden whitespace-normal text-muted-foreground md:table-cell">
                          <InlineContent nodes={bundle?.md[`conditions.${condition}.behaviour`]} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
