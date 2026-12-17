import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { tradeLabTabs } from '@/components/layout/trade-lab-tabs';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { pageMetadata } from '@/config/page-metadata';
import { ReplayHome } from '@/features/simulator/components/replay-home';
import { simulatorPageData } from '@/features/simulator/server';

export const metadata = pageMetadata('replay');

export default function ReplayPage() {
  const data = simulatorPageData();
  if (!data) notFound();
  return (
    <WorkspaceShell title="Replay" tabs={tradeLabTabs('replay')}>
      <Suspense fallback={<PageSkeleton />}>
        <ReplayHome data={data} />
      </Suspense>
    </WorkspaceShell>
  );
}
