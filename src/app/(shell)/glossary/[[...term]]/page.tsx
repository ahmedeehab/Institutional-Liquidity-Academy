import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { ContentBlocks } from '@/components/content/content-blocks';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { conceptCards, indexMarkdown, libraryIndex } from '@/content-runtime/library.server';
import { RelatedConcepts, SectionCard } from '@/features/concepts/components/concept-sections';
import { GlossaryIndex, type GlossaryEntry } from '@/features/glossary/glossary-index';

/**
 * One route serves the glossary index (/glossary/) and each term (/glossary/<term>/). The optional
 * catch-all always prerenders the index.
 */
type Params = { term?: string[] };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return [{ term: [] }, ...libraryIndex().glossary.map((term) => ({ term: [term.id] }))];
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const [termId] = (await params).term ?? [];
  if (!termId) return pageMetadata('glossary');
  const term = libraryIndex().glossary.find((candidate) => candidate.id === termId);
  return pageMetadata('term', { title: term?.term, description: term?.definition.split('. ')[0] });
}

function teaser(markdown: string): string {
  const plain = markdown
    .replace(/\*\*|`|\[|\]\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const end = plain.indexOf('. ');
  return end > 0 ? plain.slice(0, end + 1) : plain;
}

export default async function GlossaryPage({ params }: { params: Promise<Params> }) {
  const segments = (await params).term ?? [];
  const glossary = libraryIndex().glossary;
  if (segments.length === 0) {
    const entries: GlossaryEntry[] = glossary.map((term) => ({
      id: term.id,
      term: term.term,
      abbreviation: term.abbreviation,
      aliases: term.aliases,
      teaser: teaser(term.definition),
    }));
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          icon="glossary"
          title="Glossary"
          description={`${glossary.length} terms, each with the academy's house definition. Where common usage disagrees, the entry says how.`}
        />
        <GlossaryIndex entries={entries} />
      </div>
    );
  }
  const index = segments.length === 1 ? glossary.findIndex((candidate) => candidate.id === segments[0]) : -1;
  const term = glossary[index];
  if (!term) notFound();
  const previous = glossary[index - 1];
  const next = glossary[index + 1];
  const cards = conceptCards();
  const related = term.relatedTermIds
    .map((id) => glossary.find((candidate) => candidate.id === id))
    .filter((candidate) => candidate !== undefined);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        icon="glossary"
        eyebrow={
          <Link href={href('glossary')} className="hover:text-foreground">
            Glossary
          </Link>
        }
        title={term.abbreviation ? `${term.term} (${term.abbreviation})` : term.term}
        description={term.aliases.length > 0 ? `Also called ${term.aliases.join(', ')}.` : undefined}
      />
      <ContentBlocks nodes={indexMarkdown(`term.${term.id}.definition`)} className="text-base" />
      {term.disambiguation && (
        <SectionCard title="Usage differs">
          <ContentBlocks nodes={indexMarkdown(`term.${term.id}.note`)} />
          <p className="mt-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">House definition</p>
          <ContentBlocks nodes={indexMarkdown(`term.${term.id}.house`)} className="mt-1" />
        </SectionCard>
      )}
      <RelatedConcepts title="In the library" ids={term.relatedConceptIds} cards={cards} />
      {related.length > 0 && (
        <section aria-label="Related terms">
          <h2 className="mb-2 text-sm font-semibold">Related terms</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {related.map((item) => (
              <li key={item.id}>
                <Link
                  href={href('term', { term: item.id })}
                  className="rounded-md border bg-card px-2.5 py-1 hover:border-primary/50"
                >
                  {item.term}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <nav aria-label="Neighbouring terms" className="flex justify-between gap-3 border-t pt-4 text-sm">
        {previous ? (
          <Link
            href={href('term', { term: previous.id })}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> {previous.term}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={href('term', { term: next.id })}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            {next.term} <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </nav>
    </div>
  );
}
