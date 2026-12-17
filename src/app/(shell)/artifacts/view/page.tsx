import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ArtifactView } from '@/features/artifacts/components/artifact-view';

export const metadata = pageMetadata('artifactView');

export default function ArtifactViewPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Artifact" description="Preview, export, share and manage one artifact." icon="artifacts" />
      <Suspense fallback={<PageSkeleton />}>
        <ArtifactView />
      </Suspense>
    </div>
  );
}
