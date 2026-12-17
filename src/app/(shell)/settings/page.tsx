import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { PreferencesForm } from '@/features/settings/components/preferences-form';

export const metadata = pageMetadata('settings');

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        description="Appearance, time zone, daily goal, trading and risk defaults, charts, backups and privacy. Changes are saved as you make them."
        icon="settings"
      />
      <PreferencesForm />
    </div>
  );
}
