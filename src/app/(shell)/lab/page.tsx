import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { LabCards } from '@/features/lab/components/lab-cards';
import { LabHistory } from '@/features/lab/components/lab-history';
import { labPageData } from '@/features/lab/server';

export const metadata = pageMetadata('lab');

export default function LabPage() {
  const data = labPageData();
  if (!data) notFound();
  const labs = data.labs.map(({ id, title }) => ({ id, title }));
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="lab"
        title="Learning lab"
        description="Five hands-on exercises on markets generated fresh for every round. You work on the chart as you would live; then the lab shows what the market really did and scores your answer part by part."
      />
      <section aria-labelledby="lab-labs" className="flex flex-col gap-3">
        <h2 id="lab-labs" className="text-lg font-semibold">
          The labs
        </h2>
        <LabCards labs={data.labs} />
      </section>
      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        <LabHistory labs={labs} />
        <section aria-labelledby="lab-levels" className="flex flex-col gap-3">
          <h2 id="lab-levels" className="text-lg font-semibold">
            Three levels
          </h2>
          <ul className="flex flex-col gap-2">
            {data.levels.map((level) => (
              <li key={level.id} className="rounded-lg border bg-card p-3">
                <p className="text-sm font-medium">{level.title}</p>
                <p className="text-sm text-muted-foreground">{level.summary}</p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Every round draws a concept, an example archetype, a market condition and a seed from the run’s own seed, so
            the same run settings always replay the same markets.
          </p>
        </section>
      </div>
    </div>
  );
}
