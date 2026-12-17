import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { pageMetadata } from '@/config/page-metadata';
import { PlaybookBuilderRoute } from '@/features/playbooks/components/playbook-builder';
import { playbooksPageData } from '@/features/playbooks/server';

export const metadata = pageMetadata('playbookEdit');

export default function PlaybookEditPage() {
  const data = playbooksPageData({ templates: true });
  if (!data) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlaybookBuilderRoute data={data} />
    </Suspense>
  );
}
