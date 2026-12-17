'use client';

import { Search } from 'lucide-react';
import { displayKeys } from '@/lib/hotkeys';
import { useHydrated } from '@/lib/hooks/use-hydrated';
import { isApplePlatform } from '@/lib/platform';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/stores/ui-store';
import { Button } from '../ui/button';
import { Kbd } from '../ui/misc';

/** Opens the command palette: a field-like button on wide screens, an icon on phones. */
export function SearchTrigger({ className }: { className?: string }) {
  const open = useUiStore((state) => state.setPaletteOpen);
  const hydrated = useHydrated();
  const keys = displayKeys('mod+k', hydrated && isApplePlatform());

  return (
    <>
      <button
        type="button"
        onClick={() => open(true)}
        className={cn(
          'hidden h-9 w-64 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none lg:flex xl:w-72',
          className,
        )}
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Search or jump to…</span>
        <span className="flex gap-0.5" aria-hidden>
          {keys.map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
        </span>
      </button>
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Search" onClick={() => open(true)}>
        <Search aria-hidden />
      </Button>
    </>
  );
}
