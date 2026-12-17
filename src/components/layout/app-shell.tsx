'use client';

import { BottomNav } from './bottom-nav';
import { AccountSheet } from './account-sheet';
import { NavRail } from './nav-rail';
import { Sidebar } from './sidebar';
import { SkipLink } from './skip-link';
import { TopBar } from './top-bar';
import type { AppShellProps } from './types';
import { useCurrentRoute } from './use-current-route';
import { useNavBadges } from './use-nav-badges';

/**
 * The shell layout (Blueprint §4, §21): sidebar on desktop, icon rail on tablets, bottom bar and
 * avatar sheet on phones. Layout switches with CSS breakpoints, so server HTML matches every screen.
 */
export function AppShell({ children }: AppShellProps) {
  const route = useCurrentRoute();
  const badges = useNavBadges();

  return (
    <div className="flex min-h-dvh">
      <SkipLink />
      <Sidebar route={route} badges={badges} />
      <NavRail route={route} badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          breadcrumbs={route.breadcrumbs}
          streakDays={badges['streak-days']}
          backupDue={badges['backup-due'] > 0}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] outline-none md:px-6 md:pb-10 lg:px-8"
        >
          {children}
        </main>
      </div>
      <BottomNav route={route} badges={badges} />
      <AccountSheet badges={badges} />
    </div>
  );
}
