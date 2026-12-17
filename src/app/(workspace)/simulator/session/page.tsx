import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { tradeLabTabs } from '@/components/layout/trade-lab-tabs';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { SessionWorkspaceRoute } from '@/features/simulator/components/session-workspace';
import { simulatorPageData } from '@/features/simulator/server';

export const metadata = pageMetadata('simulatorSession');

export default function SimulatorSessionPage() {
  const data = simulatorPageData();
  if (!data) notFound();
  return (
    <WorkspaceShell
      title="Simulator session"
      backHref={href('simulator')}
      backLabel="Simulator"
      tabs={tradeLabTabs('simulator')}
    >
      <Suspense fallback={<Skeleton className="h-full w-full rounded-none" />}>
        <SessionWorkspaceRoute data={data} />
      </Suspense>
    </WorkspaceShell>
  );
}
