import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { tradeLabTabs } from '@/components/layout/trade-lab-tabs';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { libraryIndex } from '@/content-runtime/library.server';
import { ChartLab } from '@/features/concepts/components/chart-lab';

export const metadata = pageMetadata('chart');

export default function ChartLabPage() {
  const index = libraryIndex();
  const data = {
    practice: index.practice,
    labInputs: index.lab?.chunks.inputs ?? null,
    concepts: index.concepts.map((card) => ({ id: card.id, title: card.title, library: card.library })),
  };
  return (
    <WorkspaceShell title="Chart Lab" backHref={href('dashboard')} backLabel="Home" tabs={tradeLabTabs('chart')}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">
          Generate any concept of the academy in any of its fourteen market conditions and nine archetypes, step through
          its narrative bar by bar, and switch the overlays and timeframes. Every chart is generated and checked; import
          your own data in Replay to practise on real prices.
        </p>
        <Suspense fallback={<PageSkeleton />}>
          <ChartLab data={data} />
        </Suspense>
      </div>
    </WorkspaceShell>
  );
}
