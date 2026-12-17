'use client';

import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { activeNav, type ActiveNav } from '@/config/navigation';
import { matchRoute, type RouteMatch } from '@/config/route-utils';
import { buildBreadcrumbs, routeChain } from './breadcrumbs-model';
import type { BreadcrumbItem } from './types';

export interface CurrentRoute {
  pathname: string;
  match: RouteMatch | null;
  active: ActiveNav;
  breadcrumbs: BreadcrumbItem[];
}

/** The matched route, active navigation items and breadcrumbs for the current URL. */
export function useCurrentRoute(): CurrentRoute {
  const pathname = usePathname();
  return useMemo(() => {
    const match = matchRoute(pathname);
    const active = match ? activeNav(match.id, routeChain(match)) : activeNav(null);
    return { pathname, match, active, breadcrumbs: buildBreadcrumbs(match) };
  }, [pathname]);
}
