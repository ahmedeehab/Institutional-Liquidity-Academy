import { notFound } from 'next/navigation';
import { pageMetadata } from '@/config/page-metadata';
import { JournalAnalytics } from '@/features/journal/components/journal-analytics';
import { journalPageData } from '@/features/journal/server';

export const metadata = pageMetadata('journalAnalytics');

export default function JournalAnalyticsPage() {
  const data = journalPageData();
  if (!data) notFound();
  return <JournalAnalytics data={data} />;
}
