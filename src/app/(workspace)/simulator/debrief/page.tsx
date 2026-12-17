import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { DebriefRoute } from '@/features/simulator/components/debrief-view';
import { simulatorPageData } from '@/features/simulator/server';

export const metadata = pageMetadata('simulatorDebrief');

export default function SimulatorDebriefPage() {
  const data = simulatorPageData();
  if (!data) notFound();
  return (
    <WorkspaceShell title="Debrief" backHref={href('simulator')} backLabel="Simulator">
      <div className="h-full overflow-y-auto">
        <Suspense fallback={<PageSkeleton />}>
          <DebriefRoute data={data} />
        </Suspense>
      </div>
    </WorkspaceShell>
  );
}
