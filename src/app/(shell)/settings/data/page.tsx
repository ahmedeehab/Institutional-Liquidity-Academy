import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ROUTE_META } from '@/config/route-meta';
import { DataManagement } from '@/features/settings/components/data-management';

export const metadata = pageMetadata('settingsData');

export default function DataSettingsPage() {
  const meta = ROUTE_META.settingsData;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={meta.title}
        description="Storage on this device, backups and restore. Journal and market-data imports arrive with the Journal and Chart Lab."
        icon={meta.icon}
      />
      <DataManagement />
    </div>
  );
}
