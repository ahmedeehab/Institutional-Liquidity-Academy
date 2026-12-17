import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ArtifactDashboard } from '@/features/artifacts/components/artifact-dashboard';

export const metadata = pageMetadata('artifacts');

export default function ArtifactsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Artifacts"
        description="Generate, customize, preview and export PDF guides, checklists, flashcard packs, reports and playbooks. Everything is built and stored on this device, and works offline."
        icon="artifacts"
      />
      <ArtifactDashboard />
    </div>
  );
}
