import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ArtifactHistory } from '@/features/artifacts/components/artifact-history';

export const metadata = pageMetadata('artifactHistory');

export default function ArtifactHistoryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Artifact history"
        description="Every generation, revision, restore, import and export, newest first."
        icon="history"
      />
      <ArtifactHistory />
    </div>
  );
}
