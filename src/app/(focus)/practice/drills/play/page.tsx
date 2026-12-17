import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { DrillLaunch } from '@/features/practice/components/drill-launch';

export const metadata = pageMetadata('drillPlay');

export default function DrillPlayPage() {
  return (
    <FocusShell title="Drill" progress={null} exitHref={href('drills')} exitLabel="Exit to drills">
      <Suspense fallback={<PageSkeleton />}>
        <DrillLaunch />
      </Suspense>
    </FocusShell>
  );
}
