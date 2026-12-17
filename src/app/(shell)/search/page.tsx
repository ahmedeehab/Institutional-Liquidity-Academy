import { Suspense } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { PageSkeleton } from '@/components/common/loading-state';
import { pageMetadata } from '@/config/page-metadata';
import { SearchPage } from '@/features/search/components/search-page';
import { searchPageData } from '@/features/search/server';

export const metadata = pageMetadata('search');

export default function SearchRoute() {
  const { searchUrl } = searchPageData();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Search"
        description="Every concept, lesson, glossary term, comparison and market condition, and your own journal and playbooks. Search works offline."
        icon="search"
      />
      <Suspense fallback={<PageSkeleton />}>
        <SearchPage searchUrl={searchUrl} />
      </Suspense>
    </div>
  );
}
