import { notFound } from 'next/navigation';
import { pageMetadata } from '@/config/page-metadata';
import { PlaybooksPage } from '@/features/playbooks/components/playbooks-page';
import { playbooksPageData } from '@/features/playbooks/server';

export const metadata = pageMetadata('playbooks');

export default function PlaybooksRoute() {
  const data = playbooksPageData({ templates: true, descriptions: true });
  if (!data) notFound();
  return <PlaybooksPage data={data} />;
}
