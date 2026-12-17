'use client';

import { PRIMARY_NAV } from '@/config/navigation';
import { href } from '@/config/route-utils';
import { cn } from '@/lib/cn';
import { Icon } from '../common/icon';
import { BADGE_LABELS, NavBadge, NavLink } from './nav-link';
import type { CurrentRoute } from './use-current-route';
import type { NavBadges } from './use-nav-badges';

/** Phone bottom bar (<768 px): five tabs in the thumb zone, with 48 px targets. */
export function BottomNav({ route, badges }: { route: CurrentRoute; badges: NavBadges }) {
  const items = [...PRIMARY_NAV].sort((a, b) => {
    const slot = (item: (typeof PRIMARY_NAV)[number]) =>
      item.placement.mobile.area === 'bottom-bar' ? item.placement.mobile.slot : 9;
    return slot(a) - slot(b);
  });
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-safe backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((destination) => {
          const active = route.active.destination === destination.id;
          const count = destination.badge ? badges[destination.badge] : 0;
          return (
            <li key={destination.id}>
              <NavLink
                href={href(destination.route)}
                active={active}
                className="relative flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
              >
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                    active && 'bg-primary/15 text-primary',
                  )}
                >
                  <Icon name={destination.icon} className="size-5" />
                </span>
                <span className={active ? 'text-foreground' : 'text-muted-foreground'}>{destination.label}</span>
                {destination.badge && (
                  <NavBadge
                    count={count}
                    dot={destination.badge === 'open-sim-session'}
                    label={BADGE_LABELS[destination.badge](count)}
                    className="absolute top-1.5 left-1/2 ml-2"
                  />
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
