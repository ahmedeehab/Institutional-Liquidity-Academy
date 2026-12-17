import { notFound } from 'next/navigation';
import { FocusShell } from '@/components/layout/focus-shell';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { JournalPrint } from '@/features/journal/components/journal-print';
import { journalPageData } from '@/features/journal/server';

export const metadata = pageMetadata('journalPrint');

export default function JournalPrintPage() {
  const data = journalPageData();
  if (!data) notFound();
  return (
    <FocusShell
      title="Print the journal"
      progress={null}
      exitHref={href('journal')}
      exitLabel="Back to the journal"
      wide
    >
      <JournalPrint data={data} />
    </FocusShell>
  );
}
