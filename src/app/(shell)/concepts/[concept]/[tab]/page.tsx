import type { Metadata } from 'next';
import { ConceptVisit } from '@/components/domain/concept-visit';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { ContentBlocks } from '@/components/content/content-blocks';
import { CONCEPT_TAB_LABELS, comparisonPairLabel } from '@/config/labels';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { CONCEPT_TABS, type ConceptTab } from '@/config/routes';
import { conceptCards, libraryIndex } from '@/content-runtime/library.server';
import { COMPARISON_PAIRS, type BaseLiquidityClass, type TimeframeId } from '@/engines/core';
import type { MtfRole } from '@/engines/content';
import { ComparisonTable } from '@/features/compare/components/comparison-table';
import { LookalikeTable } from '@/features/compare/components/lookalike-table';
import { lookalikeComparison, lookalikesOf } from '@/features/compare/lookalikes.server';
import {
  ClassificationFields,
  ConceptHeader,
  ConditionsMatrix,
  MechanicsSteps,
  MtfTable,
  SectionCard,
} from '@/features/concepts/components/concept-sections';
import { ConceptExample } from '@/features/concepts/components/concept-example';
import { MtfStack } from '@/features/concepts/components/mtf-stack';
import { PracticePanel } from '@/features/concepts/components/practice-panel';
import { conceptPageData } from '@/features/concepts/server';
import { ConceptLabLinks } from '@/features/lab/components/lab-cards';

type Params = { concept: string; tab: string };

const TAB_PURPOSE: Record<ConceptTab, string> = {
  mechanics: 'How it forms, what confirms and invalidates it, and how to trade it, step by step.',
  classification:
    'The six classification fields: class, intent, probability, reliability, volatility profile and failure characteristics.',
  conditions: 'How it behaves in each of the fourteen market conditions, with an example for every one.',
  examples: 'Generated examples for nine archetypes in any of fourteen market conditions.',
  mtf: 'What each timeframe contributes and how the setup nests, aligns and conflicts across them.',
  compare: 'Side by side with the concepts and classes it is most often confused with, across ten dimensions.',
  practice:
    'Hands-on rounds in the Learning lab, a self-check including a generated chart to classify, and the concept’s flashcards.',
};

function isTab(value: string): value is ConceptTab {
  return (CONCEPT_TABS as readonly string[]).includes(value);
}

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return conceptCards().flatMap((card) => CONCEPT_TABS.map((tab) => ({ concept: card.id, tab })));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { concept: conceptId, tab } = await params;
  const data = conceptPageData(conceptId);
  const label = isTab(tab) ? CONCEPT_TAB_LABELS[tab] : 'Concept';
  return pageMetadata('conceptTab', {
    title: data ? `${data.bundle.concept.title}: ${label}` : label,
    description: isTab(tab) ? TAB_PURPOSE[tab] : undefined,
  });
}

export default async function ConceptTabPage({ params }: { params: Promise<Params> }) {
  const { concept: conceptId, tab } = await params;
  const data = conceptPageData(conceptId);
  if (!data || !isTab(tab)) notFound();
  const { bundle, inputs, mainTakeId } = data;
  const { concept, md } = bundle;
  const index = CONCEPT_TABS.indexOf(tab);
  const next = CONCEPT_TABS[index + 1];

  let body: React.ReactNode = null;
  switch (tab) {
    case 'mechanics':
      body = (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <MechanicsSteps bundle={bundle} />
          <div className="flex flex-col gap-3 xl:sticky xl:top-20 xl:self-start">
            <p className="text-sm text-muted-foreground">
              Step through the clean example: each narrative step marks the stage on the chart.
            </p>
            <ConceptExample data={data} compact />
          </div>
        </div>
      );
      break;
    case 'classification':
      body = (
        <div className="flex flex-col gap-6">
          <ClassificationFields bundle={bundle} />
          <SectionCard
            title="How it fails"
            description="The failed archetype: the take happens, but the confirmation does not."
          >
            <ConceptExample data={data} compact initialArchetype="failed" />
          </SectionCard>
        </div>
      );
      break;
    case 'conditions':
      body = <ConditionsMatrix bundle={bundle} />;
      break;
    case 'examples':
      body = <ConceptExample data={data} />;
      break;
    case 'mtf': {
      const slot = concept.examples.find((item) => item.archetype === 'multi-timeframe') ?? concept.examples[0];
      const roles = Object.fromEntries(
        Object.entries(concept.mtf.profiles).map(([tf, profile]) => [tf, profile.role]),
      ) as Partial<Record<TimeframeId, MtfRole>>;
      body = (
        <div className="flex flex-col gap-8">
          <MtfTable bundle={bundle} />
          {slot && (
            <MtfStack
              conceptTitle={concept.title}
              recipe={bundle.recipe}
              slot={slot}
              roles={roles}
              mainTakeId={mainTakeId}
              inputs={inputs}
            />
          )}
        </div>
      );
      break;
    }
    case 'compare': {
      const classes = new Set<BaseLiquidityClass>(
        concept.classification.hybridSequence ??
          (concept.classification.primary === 'hybrid' ? [] : [concept.classification.primary]),
      );
      const pairs = COMPARISON_PAIRS.filter((pair) => classes.has(pair.a) || classes.has(pair.b));
      const library = libraryIndex();
      const lookalikes = lookalikesOf(concept.id)
        .map((pair) => lookalikeComparison(pair.id))
        .filter((item) => item !== null);
      body = (
        <div className="flex flex-col gap-8">
          {lookalikes.map((item) => {
            const other = item.a.card.id === concept.id ? item.b.card : item.a.card;
            return (
              <section key={item.pair.id} aria-labelledby={`pair-${item.pair.id}`} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id={`pair-${item.pair.id}`} className="text-base font-semibold">
                    Lookalike: {other.title}
                  </h2>
                  <Link
                    href={href('comparePair', { pair: item.pair.id })}
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    Full comparison <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
                <ContentBlocks nodes={item.verdict} className="max-w-3xl text-muted-foreground" />
                <LookalikeTable comparison={item} emphasis={concept.id} />
              </section>
            );
          })}
          {lookalikes.length > 0 && pairs.length > 0 && (
            <p className="border-t pt-6 text-sm font-medium text-muted-foreground">Compared by class</p>
          )}
          {pairs.map((pair) => {
            const matrix = library.comparisons.matrices[pair.id];
            const emphasis = classes.has(pair.a) ? pair.a : pair.b;
            return (
              <section key={pair.id} aria-labelledby={`pair-${pair.id}`} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id={`pair-${pair.id}`} className="text-base font-semibold">
                    {comparisonPairLabel(pair.id)}
                  </h2>
                  <Link
                    href={href('comparePair', { pair: pair.id })}
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    Full comparison <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
                {matrix && (
                  <ContentBlocks
                    nodes={library.md[`compare.${pair.id}.summary`]}
                    className="max-w-3xl text-muted-foreground"
                  />
                )}
                <ComparisonTable
                  pair={pair.id}
                  a={pair.a}
                  b={pair.b}
                  md={library.md}
                  overrides={concept.comparisons}
                  emphasis={emphasis}
                />
              </section>
            );
          })}
        </div>
      );
      break;
    }
    case 'practice':
      body = (
        <div className="flex flex-col gap-6">
          <ConceptLabLinks
            concept={concept.id}
            labs={libraryIndex().lab?.labs ?? []}
            supported={conceptCards().find((card) => card.id === concept.id)?.labs ?? []}
          />
          <PracticePanel
            conceptId={concept.id}
            conceptTitle={concept.title}
            questions={bundle.questions}
            cards={bundle.cards}
            // Only the question and card text crosses to the client, not the whole concept.
            md={Object.fromEntries(
              Object.entries(md).filter(([key]) => key.startsWith('question.') || key.startsWith('card.')),
            )}
            recipe={bundle.recipe}
            inputs={inputs}
          />
        </div>
      );
      break;
  }

  return (
    <div className="flex flex-col gap-6">
      <ConceptHeader bundle={bundle} active={tab} />
      <ConceptVisit conceptId={concept.id} />
      <p className="max-w-3xl text-sm text-muted-foreground">{TAB_PURPOSE[tab]}</p>
      {body}
      {next && (
        <Link
          href={href('conceptTab', { concept: concept.id, tab: next })}
          className="inline-flex items-center justify-between self-end rounded-lg border bg-card px-4 py-3 text-sm font-medium hover:border-primary/50"
        >
          Next: {CONCEPT_TAB_LABELS[next]} <ArrowRight className="ml-3 size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
