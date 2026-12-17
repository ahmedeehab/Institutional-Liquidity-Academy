'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { PRIMARY_NAV } from '@/config/navigation';
import { href } from '@/config/route-utils';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/stores/ui-store';
import { Icon } from '../common/icon';
import { Logo } from '../common/logo';
import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { BADGE_LABELS, NavBadge, NavLink } from './nav-link';
import { ProfileMenu } from './profile-menu';
import type { CurrentRoute } from './use-current-route';
import type { NavBadges } from './use-nav-badges';

/**
 * Desktop sidebar (≥1024 px): the five destinations as groups with their sections. Collapsing keeps
 * icons with tooltips; the width follows `data-sidebar` on <html>, set before the first paint.
 */
export function Sidebar({ route, badges }: { route: CurrentRoute; badges: NavBadges }) {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggle = useUiStore((state) => state.toggleSidebar);

  return (
    <aside
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 in-data-[sidebar=collapsed]:w-[4.25rem] lg:flex"
    >
      <div className="flex h-14 items-center justify-between gap-2 px-3 in-data-[sidebar=collapsed]:justify-center">
        <Link
          href={href('dashboard')}
          className="min-w-0 rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none in-data-[sidebar=collapsed]:hidden"
        >
          <Logo />
        </Link>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggle}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
            >
              <PanelLeftClose className="in-data-[sidebar=collapsed]:hidden" aria-hidden />
              <PanelLeftOpen className="hidden in-data-[sidebar=collapsed]:block" aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</TooltipContent>
        </Tooltip>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4 scrollbar-thin" aria-label="Sections">
        <ul className="flex flex-col gap-4">
          {PRIMARY_NAV.map((destination) => {
            const isActive = route.active.destination === destination.id;
            const count = destination.badge ? badges[destination.badge] : 0;
            return (
              <li key={destination.id}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <NavLink
                      href={href(destination.route)}
                      active={isActive && destination.children.length === 0}
                      className={cn(
                        'relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                        'in-data-[sidebar=collapsed]:justify-center in-data-[sidebar=collapsed]:px-0 in-data-[sidebar=collapsed]:normal-case',
                        isActive && 'text-foreground in-data-[sidebar=collapsed]:bg-sidebar-accent',
                      )}
                    >
                      <Icon name={destination.icon} className="size-4 shrink-0 in-data-[sidebar=collapsed]:size-5" />
                      <span className="flex-1 truncate in-data-[sidebar=collapsed]:sr-only">{destination.label}</span>
                      {destination.badge && (
                        <NavBadge
                          count={count}
                          dot={destination.badge === 'open-sim-session'}
                          label={BADGE_LABELS[destination.badge](count)}
                          className="in-data-[sidebar=collapsed]:absolute in-data-[sidebar=collapsed]:ml-6 in-data-[sidebar=collapsed]:-mt-6"
                        />
                      )}
                    </NavLink>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="hidden in-data-[sidebar=collapsed]:block">
                    {destination.label}
                  </TooltipContent>
                </Tooltip>
                <ul className="mt-1 flex flex-col gap-0.5 in-data-[sidebar=collapsed]:hidden">
                  {destination.children.map((item) => {
                    const active = route.active.childId === item.id;
                    return (
                      <li key={item.id}>
                        <NavLink
                          href={href(item.route)}
                          active={active}
                          className={cn(
                            'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                            active && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground',
                          )}
                        >
                          <Icon
                            name={item.icon}
                            className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground')}
                          />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <ProfileMenu />
      </div>
    </aside>
  );
}
