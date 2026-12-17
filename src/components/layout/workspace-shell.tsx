'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { href } from '@/config/route-utils';
import { cn } from '@/lib/cn';
import { OfflineIndicator } from '../common/offline-indicator';
import { Button } from '../ui/button';
import { SearchTrigger } from './search-trigger';
import { SkipLink } from './skip-link';
import { ThemeMenu } from './theme-toggle';

export interface WorkspaceTab {
  label: string;
  href: Route;
  active: boolean;
}

/**
 * Full-height workspace for charts, replay and the simulator (Blueprint §21.1): a compact bar,
 * then every remaining pixel for the workspace. Uses dynamic viewport units for mobile browsers.
 */
export function WorkspaceShell({
  title,
  backHref = href('chart'),
  backLabel = 'Trade Lab',
  tabs = [],
  actions,
  children,
  className,
}: {
  title: string;
  backHref?: Route;
  backLabel?: string;
  tabs?: WorkspaceTab[];
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden pl-safe pr-safe">
      <SkipLink target="workspace-content" />
      <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-2 pt-safe md:px-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={backHref} aria-label={`Back to ${backLabel}`}>
            <ArrowLeft aria-hidden />
            <span className="hidden sm:inline">{backLabel}</span>
          </Link>
        </Button>
        {/* With tabs the active tab already names the page; keep the heading for screen readers. The tabs show on
            every screen: on phones they are the only way between the workspaces (the bottom bar is not here). */}
        <h1 className={cn('truncate text-sm font-semibold', tabs.length > 0 && 'sr-only')}>{title}</h1>
        {tabs.length > 0 && (
          <nav aria-label="Workspace" className="flex min-w-0 items-center gap-0.5 overflow-x-auto md:ml-2 md:gap-1">
            {tabs.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.active ? 'page' : undefined}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground md:px-2.5 md:text-sm',
                  tab.active && 'bg-accent text-foreground',
                )}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1">
          <OfflineIndicator />
          {actions}
          <SearchTrigger />
          <ThemeMenu />
        </div>
      </header>
      <main id="workspace-content" tabIndex={-1} className={cn('relative min-h-0 flex-1 outline-none', className)}>
        {children}
      </main>
    </div>
  );
}
