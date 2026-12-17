import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { pageMetadata } from '@/config/page-metadata';
import { JournalReviewRoute } from '@/features/journal/components/journal-review';
import { journalPageData } from '@/features/journal/server';

export const metadata = pageMetadata('journalReview');

export default function JournalReviewPage() {
  const data = journalPageData();
  if (!data) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JournalReviewRoute data={data} />
    </Suspense>
  );
}
