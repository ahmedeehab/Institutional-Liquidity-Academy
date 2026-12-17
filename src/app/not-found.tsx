import Link from 'next/link';
import { LogoMark } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <LogoMark className="size-12" />
      <div className="space-y-2">
        <p className="numeric text-sm font-medium text-muted-foreground">404</p>
        <h1 className="text-2xl font-semibold tracking-tight">This page does not exist</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          The link may be old or mistyped. Search from the home page, or press ⌘K or Ctrl+K anywhere.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href={href('dashboard')}>Go home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={href('learn')}>Browse the curriculum</Link>
        </Button>
      </div>
    </main>
  );
}
