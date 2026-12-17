import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';

/** A session or debrief link without a session id. */
export function MissingSession({ action }: { action: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 p-6">
      <p className="text-sm">This link names no session.</p>
      <Button asChild>
        <Link href={href('simulator')}>{action}</Link>
      </Button>
    </div>
  );
}
