import { X } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { cn } from '@/lib/cn';
import { Button } from '../ui/button';
import { Progress } from '../ui/controls';
import { SkipLink } from './skip-link';
import type { FocusShellProps } from './types';

/**
 * Distraction-free frame for lessons, quizzes, reviews and onboarding (Blueprint §5): a progress bar
 * and an exit, nothing else. Primary actions belong in the page's bottom third on phones.
 */
export function FocusShell({
  title,
  progress,
  exitHref,
  exitLabel = 'Exit',
  wide = false,
  children,
}: FocusShellProps & { exitLabel?: string }) {
  const width = wide ? 'max-w-6xl' : 'max-w-3xl';
  return (
    <div className="flex min-h-dvh flex-col pl-safe pr-safe">
      <SkipLink target="focus-content" />
      <header className="sticky top-0 z-30 border-b bg-background/95 pt-safe backdrop-blur supports-[backdrop-filter]:bg-background/80 print:hidden">
        <div className={cn('mx-auto flex h-14 w-full items-center gap-3 px-4', width)}>
          <Button asChild variant="ghost" size="icon" className="-ml-2">
            <Link href={exitHref as Route} aria-label={exitLabel}>
              <X aria-hidden />
            </Link>
          </Button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h1>
        </div>
        {progress !== null && (
          <Progress value={progress * 100} className="h-1 rounded-none" aria-label={`${title} progress`} />
        )}
      </header>
      <main
        id="focus-content"
        tabIndex={-1}
        className={cn(
          'mx-auto w-full flex-1 px-4 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))] outline-none',
          width,
        )}
      >
        {children}
      </main>
    </div>
  );
}
