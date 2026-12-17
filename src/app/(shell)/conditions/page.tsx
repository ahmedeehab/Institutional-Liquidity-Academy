import Link from 'next/link';
import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { conceptCards, libraryIndex } from '@/content-runtime/library.server';

export const metadata = pageMetadata('conditions');

export default function ConditionsPage() {
  const { conditions } = libraryIndex();
  const cards = conceptCards();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="conditions"
        title="Market conditions"
        description="Fourteen regimes, each a set of generator settings and a teaching lens. Every concept in the liquidity and price action libraries is rated in every condition, and every example can be regenerated in any of them."
      />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {conditions.map((condition) => {
          const counts = { high: 0, moderate: 0, low: 0 };
          for (const card of cards) counts[card.conditionTiers[condition.id]] += 1;
          const total = Math.max(1, cards.length);
          return (
            <li key={condition.id}>
              <Link
                href={href('condition', { condition: condition.id })}
                className="flex h-full flex-col gap-3 rounded-lg border bg-card p-4 hover:border-primary/50"
              >
                <h2 className="text-base font-semibold">{condition.title}</h2>
                <p className="text-sm text-muted-foreground">{condition.summary}</p>
                <div className="mt-auto flex flex-col gap-1.5">
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span className="bg-bull/65" style={{ width: `${(counts.high / total) * 100}%` }} />
                    <span className="bg-warning/55" style={{ width: `${(counts.moderate / total) * 100}%` }} />
                    <span className="bg-bear/55" style={{ width: `${(counts.low / total) * 100}%` }} />
                  </div>
                  <p className="numeric text-xs text-muted-foreground">
                    {counts.high} of {cards.length} concepts rated high, {counts.low} low
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
