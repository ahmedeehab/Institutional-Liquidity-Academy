import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/common/loading-state';
import { pageMetadata } from '@/config/page-metadata';
import { EntryEditorRoute } from '@/features/journal/components/entry-editor';
import { journalPageData } from '@/features/journal/server';

export const metadata = pageMetadata('journalEntry');

export default function JournalEntryPage() {
  const data = journalPageData();
  if (!data) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EntryEditorRoute data={data} />
    </Suspense>
  );
}
