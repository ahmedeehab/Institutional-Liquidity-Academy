'use client';

import Link from 'next/link';
import { PRIMARY_NAV } from '@/config/navigation';
import { href } from '@/config/route-utils';
import { cn } from '@/lib/cn';
import { Icon } from '../common/icon';
import { LogoMark } from '../common/logo';
import { BADGE_LABELS, NavBadge, NavLink } from './nav-link';
import { ProfileMenu } from './profile-menu';
import type { CurrentRoute } from './use-current-route';
import type { NavBadges } from './use-nav-badges';

/** Tablet rail (768–1023 px): the five destinations as labelled icons. */
export function NavRail({ route, badges }: { route: CurrentRoute; badges: NavBadges }) {
  return (
    <aside
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground md:flex lg:hidden"
    >
      <Link
        href={href('dashboard')}
        className="mb-4 rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        aria-label="Home"
      >
        <LogoMark />
      </Link>
      <nav aria-label="Sections" className="flex flex-1 flex-col items-center gap-1">
        {PRIMARY_NAV.map((destination) => {
          const active = route.active.destination === destination.id;
          const count = destination.badge ? badges[destination.badge] : 0;
          return (
            <NavLink
              key={destination.id}
              href={href(destination.route)}
              active={active}
              className="group relative flex w-16 flex-col items-center gap-1 rounded-lg py-2 text-[0.6875rem] font-medium focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span
                className={cn(
                  'flex h-8 w-12 items-center justify-center rounded-full transition-colors group-hover:bg-sidebar-accent',
                  active && 'bg-sidebar-accent text-primary',
                )}
              >
                <Icon name={destination.icon} className="size-5" />
              </span>
              <span className={cn('truncate', active ? 'text-foreground' : 'text-muted-foreground')}>
                {destination.label}
              </span>
              {destination.badge && (
                <NavBadge
                  count={count}
                  dot={destination.badge === 'open-sim-session'}
                  label={BADGE_LABELS[destination.badge](count)}
                  className="absolute top-1 right-2"
                />
              )}
            </NavLink>
          );
        })}
      </nav>
      <div className="w-full px-2">
        <ProfileMenu compact />
      </div>
    </aside>
  );
}
