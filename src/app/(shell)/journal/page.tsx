import { notFound } from 'next/navigation';
import { pageMetadata } from '@/config/page-metadata';
import { JournalPage } from '@/features/journal/components/journal-page';
import { journalPageData } from '@/features/journal/server';

export const metadata = pageMetadata('journal');

export default function JournalRoute() {
  const data = journalPageData();
  if (!data) notFound();
  return <JournalPage data={data} />;
}
