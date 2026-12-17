'use client';

import { ChevronLeft, Flame } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { href } from '@/config/route-utils';
import { initials } from '@/lib/strings';
import { useProfileStore } from '@/stores/profile-store';
import { useUiStore } from '@/stores/ui-store';
import { LogoMark } from '../common/logo';
import { OfflineIndicator } from '../common/offline-indicator';
import { Button } from '../ui/button';
import { Avatar } from '../ui/feedback';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { ACCOUNT_SHEET } from './account-sheet';
import { Breadcrumbs } from './breadcrumbs';
import { SearchTrigger } from './search-trigger';
import { ThemeMenu } from './theme-toggle';
import type { BreadcrumbItem } from './types';

/** Shell top bar: breadcrumbs, search, streak, theme; on phones the logo, a link up one level and the avatar sheet. */
export function TopBar({
  breadcrumbs,
  streakDays,
  backupDue,
}: {
  breadcrumbs: BreadcrumbItem[];
  streakDays: number;
  backupDue: boolean;
}) {
  const openSheet = useUiStore((state) => state.openMobileSheet);
  // Breadcrumbs are hidden on phones; the page above this one stays one tap away.
  const above = breadcrumbs.at(-2);
  const parent = above?.href ? { label: above.label, href: above.href } : null;
  const name = useProfileStore((state) => state.profile?.name ?? '?');

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 px-4 pt-safe backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-6">
      <Link href={href('dashboard')} className="rounded-md md:hidden" aria-label="Home">
        <LogoMark className="size-7" />
      </Link>
      <Breadcrumbs items={breadcrumbs} className="hidden flex-1 md:block" />
      {parent ? (
        <Link
          href={parent.href as Route}
          aria-label={`Up to ${parent.label}`}
          className="flex min-w-0 flex-1 items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground md:hidden"
        >
          <ChevronLeft className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{parent.label}</span>
        </Link>
      ) : (
        <div className="flex-1 md:hidden" />
      )}
      <div className="flex items-center gap-1.5">
        <OfflineIndicator />
        {streakDays > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href={href('progress')}
                className="numeric inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold text-warning"
                aria-label={`${streakDays}-day streak`}
              >
                <Flame className="size-3.5" aria-hidden />
                {streakDays}
              </Link>
            </TooltipTrigger>
            <TooltipContent>{streakDays}-day learning streak</TooltipContent>
          </Tooltip>
        )}
        <SearchTrigger />
        <ThemeMenu className="hidden md:inline-flex" />
        <Button
          variant="ghost"
          size="icon"
          className="relative md:hidden"
          aria-label="Account and settings"
          onClick={() => openSheet(ACCOUNT_SHEET)}
        >
          <Avatar className="size-7 text-[0.625rem]">{initials(name)}</Avatar>
          {backupDue && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-warning" aria-hidden />}
        </Button>
      </div>
    </header>
  );
}
