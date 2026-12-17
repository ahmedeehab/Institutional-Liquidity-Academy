import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { pageMetadata } from '@/config/page-metadata';
import { PlaybookViewRoute } from '@/features/playbooks/components/playbook-view';
import { playbooksPageData } from '@/features/playbooks/server';

export const metadata = pageMetadata('playbookView');

export default function PlaybookViewPage() {
  const data = playbooksPageData();
  if (!data) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlaybookViewRoute data={data} />
    </Suspense>
  );
}
