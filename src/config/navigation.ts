/**
 * The navigation model (Blueprint §4): one typed tree drives the sidebar, the tablet rail, the
 * bottom bar, breadcrumbs, the command palette and the "g" shortcuts.
 */

import { ROUTE_META, routeAncestry, type DestinationId } from './route-meta';
import type { RouteId } from './routes';
import type { Breakpoint, NavItem, NavPlacement } from './types';

const HIDDEN: NavPlacement = { area: 'hidden' };

function child(id: string, label: string, route: RouteId, group: string): NavItem {
  return {
    id,
    label,
    icon: ROUTE_META[route].icon,
    route,
    children: [],
    placement: { desktop: { area: 'sidebar', group }, tablet: HIDDEN, mobile: HIDDEN },
    badge: null,
    shortcut: null,
    featureFlag: null,
  };
}

/** The five primary destinations, in bottom-bar order. */
export const PRIMARY_NAV: (NavItem & { id: DestinationId })[] = [
  {
    id: 'home',
    label: 'Home',
    icon: 'home',
    route: 'dashboard',
    children: [
      child('home.dashboard', 'Dashboard', 'dashboard', 'Home'),
      child('home.progress', 'Progress', 'progress', 'Home'),
      child('home.artifacts', 'Artifacts', 'artifacts', 'Home'),
    ],
    placement: {
      desktop: { area: 'sidebar', group: null },
      tablet: { area: 'sidebar', group: null },
      mobile: { area: 'bottom-bar', slot: 1 },
    },
    badge: 'streak-days',
    shortcut: 'g h',
    featureFlag: null,
  },
  {
    id: 'learn',
    label: 'Learn',
    icon: 'learn',
    route: 'learn',
    children: [
      child('learn.tracks', 'Overview', 'learn', 'Learn'),
      child('learn.concepts', 'Liquidity library', 'concepts', 'Learn'),
      child('learn.price-action', 'Price action library', 'priceAction', 'Learn'),
      child('learn.inducement', 'Inducement library', 'inducement', 'Learn'),
      child('learn.sessions', 'Sessions, SMT and timeframes', 'sessions', 'Learn'),
      child('learn.entry-models', 'Entry models', 'entryModels', 'Learn'),
      child('learn.a-plus-models', 'A+ trade models', 'aPlusModels', 'Learn'),
      child('learn.lab', 'Learning lab', 'lab', 'Learn'),
      child('learn.compare', 'Compare', 'compare', 'Learn'),
      child('learn.conditions', 'Market conditions', 'conditions', 'Learn'),
      child('learn.glossary', 'Glossary', 'glossary', 'Learn'),
    ],
    placement: {
      desktop: { area: 'sidebar', group: null },
      tablet: { area: 'sidebar', group: null },
      mobile: { area: 'bottom-bar', slot: 2 },
    },
    badge: null,
    shortcut: 'g l',
    featureFlag: null,
  },
  {
    id: 'practice',
    label: 'Practice',
    icon: 'practice',
    route: 'practice',
    children: [
      child('practice.overview', 'Overview', 'practice', 'Practice'),
      child('practice.quizzes', 'Quizzes', 'quizzes', 'Practice'),
      child('practice.flashcards', 'Flashcards', 'flashcards', 'Practice'),
      child('practice.drills', 'Drills', 'drills', 'Practice'),
    ],
    placement: {
      desktop: { area: 'sidebar', group: null },
      tablet: { area: 'sidebar', group: null },
      mobile: { area: 'bottom-bar', slot: 3 },
    },
    badge: 'cards-due',
    shortcut: 'g p',
    featureFlag: null,
  },
  {
    id: 'trade-lab',
    label: 'Trade Lab',
    icon: 'trade-lab',
    route: 'chart',
    children: [
      child('trade-lab.chart', 'Chart Lab', 'chart', 'Trade Lab'),
      child('trade-lab.replay', 'Replay', 'replay', 'Trade Lab'),
      child('trade-lab.simulator', 'Simulator', 'simulator', 'Trade Lab'),
    ],
    placement: {
      desktop: { area: 'sidebar', group: null },
      tablet: { area: 'sidebar', group: null },
      mobile: { area: 'bottom-bar', slot: 4 },
    },
    badge: 'open-sim-session',
    shortcut: 'g t',
    featureFlag: null,
  },
  {
    id: 'journal',
    label: 'Journal',
    icon: 'journal',
    route: 'journal',
    children: [
      child('journal.entries', 'Entries', 'journal', 'Journal'),
      child('journal.analytics', 'Analytics', 'journalAnalytics', 'Journal'),
      child('journal.review', 'Review', 'journalReview', 'Journal'),
      child('journal.playbooks', 'Playbooks', 'playbooks', 'Journal'),
    ],
    placement: {
      desktop: { area: 'sidebar', group: null },
      tablet: { area: 'sidebar', group: null },
      mobile: { area: 'bottom-bar', slot: 5 },
    },
    badge: 'entries-to-review',
    shortcut: 'g j',
    featureFlag: null,
  },
];

/** Search, profile and settings: top bar, sidebar footer or the avatar sheet on phones. */
export const UTILITY_NAV: NavItem[] = [
  utility('search', 'Search', 'search', { area: 'top-bar' }, { area: 'top-bar' }, { area: 'top-bar' }),
  utility(
    'profile',
    'Profile',
    'profile',
    { area: 'sidebar', group: 'footer' },
    { area: 'sidebar', group: 'footer' },
    { area: 'avatar-menu' },
  ),
  utility(
    'settings',
    'Settings',
    'settings',
    { area: 'sidebar', group: 'footer' },
    { area: 'sidebar', group: 'footer' },
    { area: 'avatar-menu' },
  ),
  utility(
    'settings-data',
    'Data and storage',
    'settingsData',
    { area: 'avatar-menu' },
    { area: 'avatar-menu' },
    { area: 'avatar-menu' },
    'backup-due',
  ),
  utility('about', 'About', 'about', { area: 'avatar-menu' }, { area: 'avatar-menu' }, { area: 'avatar-menu' }),
  utility(
    'disclaimer',
    'Risk disclaimer',
    'disclaimer',
    { area: 'avatar-menu' },
    { area: 'avatar-menu' },
    { area: 'avatar-menu' },
  ),
];

function utility(
  id: string,
  label: string,
  route: RouteId,
  desktop: NavPlacement,
  tablet: NavPlacement,
  mobile: NavPlacement,
  badge: NavItem['badge'] = null,
): NavItem {
  return {
    id,
    label,
    icon: ROUTE_META[route].icon,
    route,
    children: [],
    placement: { desktop, tablet, mobile },
    badge,
    shortcut: null,
    featureFlag: null,
  };
}

/** Items shown in one area at a breakpoint, e.g. the avatar menu on phones. */
export function itemsIn(area: NavPlacement['area'], breakpoint: Breakpoint, items: NavItem[] = UTILITY_NAV): NavItem[] {
  return items.filter((item) => item.placement[breakpoint].area === area);
}

export interface ActiveNav {
  destination: DestinationId | null;
  /** The most specific child item whose route contains the current route. */
  childId: string | null;
  utilityId: string | null;
}

/** Which navigation items to highlight for a route. */
/**
 * The navigation items to highlight for a route. `ancestry` overrides the static chain where the content decides the
 * parent: a price action concept lives under the price action library although its URL is /concepts/<id>.
 */
export function activeNav(
  routeId: RouteId | null,
  ancestry: RouteId[] = routeId ? routeAncestry(routeId) : [],
): ActiveNav {
  if (!routeId) return { destination: null, childId: null, utilityId: null };
  const destination = ROUTE_META[routeId].destination;

  let childId: string | null = null;
  let depth = -1;
  const primary = PRIMARY_NAV.find((item) => item.id === destination);
  for (const item of primary?.children ?? []) {
    const index = ancestry.lastIndexOf(item.route);
    if (index > depth) {
      depth = index;
      childId = item.id;
    }
  }

  let utilityId: string | null = null;
  depth = -1;
  for (const item of UTILITY_NAV) {
    const index = ancestry.lastIndexOf(item.route);
    if (index > depth) {
      depth = index;
      utilityId = item.id;
    }
  }

  return { destination, childId, utilityId };
}

/** Destination id → route, for the "g" shortcuts. */
export function destinationShortcuts(): { keys: string; route: RouteId; label: string }[] {
  return PRIMARY_NAV.flatMap((item) =>
    item.shortcut ? [{ keys: item.shortcut, route: item.route, label: item.label }] : [],
  );
}
