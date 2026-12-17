import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { FocusShell } from '@/components/layout/focus-shell';
import { Skeleton } from '@/components/ui/misc';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';
import { PlaybookPrint } from '@/features/playbooks/components/playbook-print';
import { playbooksPageData } from '@/features/playbooks/server';

export const metadata = pageMetadata('playbookPrint');

export default function PlaybookPrintPage() {
  const data = playbooksPageData();
  if (!data) notFound();
  return (
    <FocusShell
      title="Print a playbook"
      progress={null}
      exitHref={href('playbooks')}
      exitLabel="Back to the playbooks"
      wide
    >
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <PlaybookPrint data={data} />
      </Suspense>
    </FocusShell>
  );
}
