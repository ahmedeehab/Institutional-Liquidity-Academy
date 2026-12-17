import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ArtifactBuilder } from '@/features/artifacts/components/artifact-builder';
import { artifactsPageData } from '@/features/artifacts/server';

export const metadata = pageMetadata('artifactBuilder');

export default function ArtifactBuilderPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Artifact builder"
        description="Choose what goes in and how it looks, generate, then preview, download or share."
        icon="builder"
      />
      <Suspense fallback={<PageSkeleton />}>
        <ArtifactBuilder data={artifactsPageData()} />
      </Suspense>
    </div>
  );
}
