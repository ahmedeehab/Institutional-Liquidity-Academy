import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { ROUTE_META } from '@/config/route-meta';
import { ProfileOverview } from '@/features/progress/components/profile-overview';

export const metadata = pageMetadata('profile');

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={ROUTE_META.profile.icon} title="Profile" description={ROUTE_META.profile.description} />
      <ProfileOverview />
    </div>
  );
}
