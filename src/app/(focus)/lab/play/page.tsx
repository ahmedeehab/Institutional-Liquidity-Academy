import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { LabPlayerRoute } from '@/features/lab/components/lab-player';
import { labPageData } from '@/features/lab/server';

export const metadata = pageMetadata('labPlay');

export default function LabPlayPage() {
  const data = labPageData();
  if (!data) notFound();
  return (
    <FocusShell title="Learning lab" progress={null} exitHref={href('lab')} exitLabel="Exit to the Learning lab" wide>
      <Suspense fallback={<PageSkeleton />}>
        <LabPlayerRoute data={data} />
      </Suspense>
    </FocusShell>
  );
}
