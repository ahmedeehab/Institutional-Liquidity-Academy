import { PageHeader } from '@/components/common/page-header';
import { RelatedLinks } from '@/components/common/related-links';
import { pageMetadata } from '@/config/page-metadata';
import { ROUTE_META } from '@/config/route-meta';
import { href } from '@/config/route-utils';
import { TodayLoader } from '@/features/progress/components/today-loader';

export const metadata = pageMetadata('dashboard', { title: 'Home' });

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ROUTE_META.dashboard.icon}
        title="Welcome back"
        description="Today’s goal and streak, what to work on next, and the way into each part of the academy."
      />
      <TodayLoader />
      <RelatedLinks
        id="home-related"
        links={[
          { label: 'Learn', href: href('learn'), description: ROUTE_META.learn.description },
          { label: 'Learning lab', href: href('lab'), description: ROUTE_META.lab.description },
          { label: 'Practice', href: href('practice'), description: ROUTE_META.practice.description },
          { label: 'Simulator', href: href('simulator'), description: ROUTE_META.simulator.description },
          { label: 'Journal', href: href('journal'), description: ROUTE_META.journal.description },
          { label: 'Progress', href: href('progress'), description: ROUTE_META.progress.description },
          { label: 'Artifacts', href: href('artifacts'), description: ROUTE_META.artifacts.description },
        ]}
      />
    </div>
  );
}
