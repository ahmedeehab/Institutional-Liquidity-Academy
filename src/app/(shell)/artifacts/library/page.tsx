import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ArtifactLibrary } from '@/features/artifacts/components/artifact-library';

export const metadata = pageMetadata('artifactLibrary');

export default function ArtifactLibraryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Artifact library"
        description="Every artifact you have generated or imported, with its revisions and exports."
        icon="library"
      />
      <Suspense fallback={<PageSkeleton />}>
        <ArtifactLibrary />
      </Suspense>
    </div>
  );
}
