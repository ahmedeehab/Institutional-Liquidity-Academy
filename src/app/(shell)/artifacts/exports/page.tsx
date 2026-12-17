import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ExportManager } from '@/features/artifacts/components/export-manager';

export const metadata = pageMetadata('artifactExports');

export default function ArtifactExportsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Export manager"
        description="Export several artifacts at once, download any past export again, and import artifact packages."
        icon="exports"
      />
      <ExportManager />
    </div>
  );
}
