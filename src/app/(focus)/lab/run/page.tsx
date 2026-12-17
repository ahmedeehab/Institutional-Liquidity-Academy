import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { RunReviewRoute } from '@/features/lab/components/run-review';
import { labPageData } from '@/features/lab/server';

export const metadata = pageMetadata('labRun');

export default function LabRunPage() {
  const data = labPageData();
  if (!data) notFound();
  return (
    <FocusShell title="Run review" progress={null} exitHref={href('lab')} exitLabel="Exit to the Learning lab" wide>
      <Suspense fallback={<PageSkeleton />}>
        <RunReviewRoute data={data} />
      </Suspense>
    </FocusShell>
  );
}
