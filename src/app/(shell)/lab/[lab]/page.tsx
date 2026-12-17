import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { ContentBlocks } from '@/components/content/content-blocks';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { LAB_IDS } from '@/engines/lab/types';
import { LabHistory } from '@/features/lab/components/lab-history';
import { LabSetup } from '@/features/lab/components/lab-setup';
import { labConceptOptions, labPageData } from '@/features/lab/server';
import { LabIcon } from '@/features/lab/components/lab-icon';

type Params = { lab: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return LAB_IDS.map((lab) => ({ lab }));
}

function guideFor(lab: string) {
  const data = labPageData();
  const guide = data?.labs.find((item) => item.id === lab);
  return data && guide ? { data, guide } : null;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { lab } = await params;
  const found = guideFor(lab);
  return pageMetadata('labGuide', { title: found?.guide.title, description: found?.guide.summary });
}

export default async function LabGuidePage({ params }: { params: Promise<Params> }) {
  const { lab } = await params;
  const found = guideFor(lab);
  if (!found) notFound();
  const { data, guide } = found;
  const labs = data.labs.map(({ id, title }) => ({ id, title }));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon="lab" eyebrow="Learning lab" title={guide.title} description={guide.summary} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
            <LabSetup guide={guide} levels={data.levels} concepts={labConceptOptions(guide.id)} />
          </Suspense>
          <LabHistory labs={labs} lab={guide.id} />
        </div>
        <aside className="flex flex-col gap-4">
          <GuideCard title="How it works">
            <ContentBlocks nodes={guide.instructions} />
          </GuideCard>
          <GuideCard title="How it scores">
            <ContentBlocks nodes={guide.scoring} />
          </GuideCard>
          <GuideCard title="Tip">
            <ContentBlocks nodes={guide.tip} />
          </GuideCard>
          <nav aria-label="Other labs" className="flex flex-col gap-1">
            <h2 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Other labs</h2>
            {data.labs
              .filter((item) => item.id !== guide.id)
              .map((item) => (
                <Link
                  key={item.id}
                  href={href('labGuide', { lab: item.id })}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                >
                  <LabIcon lab={item.id} className="size-4 text-muted-foreground" />
                  {item.title}
                </Link>
              ))}
          </nav>
        </aside>
      </div>
    </div>
  );
}

function GuideCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-4 text-sm text-muted-foreground">{children}</CardContent>
    </Card>
  );
}
