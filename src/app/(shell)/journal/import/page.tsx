import { pageMetadata } from '@/config/page-metadata';
import { JournalImport } from '@/features/journal/components/journal-import';

export const metadata = pageMetadata('journalImport');

export default function JournalImportPage() {
  return <JournalImport />;
}
