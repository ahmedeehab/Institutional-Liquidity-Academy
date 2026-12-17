import type { Metadata } from 'next';
import { ConceptVisit } from '@/components/domain/concept-visit';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { CONDITION_LABELS, TIER_LABELS } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { conceptCards } from '@/content-runtime/library.server';
import { MARKET_CONDITIONS } from '@/engines/core';
import { ConditionStrip } from '@/features/concepts/components/concept-library';
import {
  ConceptHeader,
  DomainList,
  GradingCard,
  ModelCard,
  RelatedConcepts,
  SectionCard,
  TierBadge,
} from '@/features/concepts/components/concept-sections';
import { ConceptExample } from '@/features/concepts/components/concept-example';
import { conceptPageData } from '@/features/concepts/server';
import {
  RealMarketWalkthrough,
  RiskManagementExample,
  SmartMoneyNarrative,
  StudyExamples,
} from '@/features/concepts/components/study-guide';
import { studyGuide } from '@/features/concepts/study.server';

type Params = { concept: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return conceptCards().map((card) => ({ concept: card.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const data = conceptPageData((await params).concept);
  return pageMetadata('concept', { title: data?.bundle.concept.title, description: data?.bundle.concept.summary });
}

export default async function ConceptOverviewPage({ params }: { params: Promise<Params> }) {
  const data = conceptPageData((await params).concept);
  if (!data) notFound();
  const { bundle } = data;
  const { concept, md } = bundle;
  const cards = conceptCards();
  const guide = studyGuide(bundle);
  const best = MARKET_CONDITIONS.filter((condition) => concept.conditions[condition]?.reliabilityTier === 'high');
  const worst = MARKET_CONDITIONS.filter((condition) => concept.conditions[condition]?.reliabilityTier === 'low');
  const tiers = Object.fromEntries(
    MARKET_CONDITIONS.map((condition) => [condition, concept.conditions[condition]?.reliabilityTier ?? 'moderate']),
  ) as Parameters<typeof ConditionStrip>[0]['tiers'];

  return (
    <div className="flex flex-col gap-6">
      <ConceptHeader bundle={bundle} active={null} />
      <ConceptVisit conceptId={bundle.concept.id} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <SectionCard title="Definition">
            <ContentBlocks nodes={md.definition} />
          </SectionCard>
          <SectionCard title="Institutional objective">
            <ContentBlocks nodes={md.institutionalIntent} />
          </SectionCard>
          <SmartMoneyNarrative guide={guide} />
          <ModelCard bundle={bundle} />
          <GradingCard
            bundle={bundle}
            rubric={data.grading?.rubric ?? null}
            upgradesTitle={cards.find((card) => card.id === bundle.grading?.upgrades)?.title ?? ''}
          />
          <section aria-labelledby="clean-example" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="clean-example" className="text-base font-semibold">
                The clean example
              </h2>
              <Link
                href={href('conceptTab', { concept: concept.id, tab: 'examples' })}
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                All 9 archetypes × 14 conditions <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
            <ConceptExample data={data} compact />
          </section>
          <StudyExamples bundle={bundle} guide={guide} />
          <RealMarketWalkthrough bundle={bundle} guide={guide} />
          <RiskManagementExample bundle={bundle} guide={guide} />
          <div className="grid gap-6 md:grid-cols-2">
            {md.keyPoints && (
              <SectionCard title="Key points">
                <ContentBlocks nodes={md.keyPoints} />
              </SectionCard>
            )}
            {md.misconceptions && (
              <SectionCard title="Common misconceptions">
                <ContentBlocks nodes={md.misconceptions} />
              </SectionCard>
            )}
          </div>
        </div>
        <aside className="flex flex-col gap-6">
          <SectionCard title="At a glance">
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-muted-foreground">Probability</dt>
              <dd>
                <TierBadge tier={concept.classification.probability.authorTier} />
              </dd>
              <dt className="text-muted-foreground">Reliability</dt>
              <dd>
                <TierBadge tier={concept.classification.reliability.authorTier} />
              </dd>
              <dt className="text-muted-foreground">Volatility</dt>
              <dd>
                {concept.classification.volatilityProfile.preferredRegime === 'any'
                  ? 'Any regime'
                  : `${concept.classification.volatilityProfile.preferredRegime[0]?.toUpperCase()}${concept.classification.volatilityProfile.preferredRegime.slice(1)} volatility`}
              </dd>
              <dt className="text-muted-foreground">Examples</dt>
              <dd className="numeric">{concept.examples.length} curated, 126 cells</dd>
              <dt className="text-muted-foreground">Practice</dt>
              <dd className="numeric">
                {bundle.questions.length} questions, {bundle.cards.length} cards
              </dd>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Tiers are the author&apos;s assessment, not measured rates.
            </p>
          </SectionCard>
          <SectionCard title="Across market conditions">
            <ConditionStrip tiers={tiers} className="mb-3" />
            <dl className="flex flex-col gap-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Most reliable in</dt>
                <dd>
                  {best.length
                    ? best.map((condition) => CONDITION_LABELS[condition]).join(', ')
                    : 'No condition rated high'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Least reliable in</dt>
                <dd>
                  {worst.length
                    ? worst.map((condition) => CONDITION_LABELS[condition]).join(', ')
                    : `No condition rated ${TIER_LABELS.low.toLowerCase()}`}
                </dd>
              </div>
            </dl>
            <Link
              href={href('conceptTab', { concept: concept.id, tab: 'conditions' })}
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Condition matrix <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </SectionCard>
          <RelatedConcepts title="Learn first" ids={concept.prerequisites} cards={cards} />
          <RelatedConcepts title="Related concepts" ids={concept.related} cards={cards} />
          <section aria-label="Domains">
            <h2 className="mb-2 text-sm font-semibold">Domains</h2>
            <DomainList bundle={bundle} />
          </section>
          <Link
            href={href('conceptTab', { concept: concept.id, tab: 'mechanics' })}
            className="inline-flex items-center justify-between rounded-lg border bg-card p-4 text-sm font-medium hover:border-primary/50"
          >
            Next: Mechanics <ArrowRight className="size-4" aria-hidden />
          </Link>
        </aside>
      </div>
    </div>
  );
}
