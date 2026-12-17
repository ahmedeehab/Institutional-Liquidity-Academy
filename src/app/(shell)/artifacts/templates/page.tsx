import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { TemplateGallery } from '@/features/artifacts/components/template-gallery';

export const metadata = pageMetadata('artifactTemplates');

export default function ArtifactTemplatesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Artifact templates"
        description="Concept and model guides, checklists, study notes, flashcard packs, reports, playbooks and learning packages."
        icon="templates"
      />
      <TemplateGallery />
    </div>
  );
}
