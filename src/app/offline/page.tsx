import Link from 'next/link';
import { Icon } from '@/components/common/icon';
import { Button } from '@/components/ui/button';
import { pageMetadata } from '@/config/page-metadata';
import { href } from '@/config/route-utils';

export const metadata = pageMetadata('offline');

/** Served by the service worker when a page has not been saved on this device yet. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon name="offline" className="size-7" />
      </span>
      <div className="max-w-md space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">You are offline</h1>
        <p className="text-sm text-muted-foreground">
          This page has not been saved on this device yet. Pages you have opened before, your journal and your progress
          keep working offline.
        </p>
      </div>
      <Button asChild>
        <Link href={href('dashboard')}>Go to the dashboard</Link>
      </Button>
    </main>
  );
}
