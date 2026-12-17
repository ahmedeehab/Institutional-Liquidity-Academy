/**
 * Breadcrumbs for any URL (Blueprint §4, secondary navigation): the route's ancestry from the route
 * registry, with dynamic segments labelled from the content catalog.
 */

import { comparisonPairLabel, CONCEPT_TAB_LABELS, CONDITION_LABELS } from '@/config/labels';
import { href, type RouteMatch } from '@/config/route-utils';
import { ROUTE_META, routeAncestry } from '@/config/route-meta';
import { CONCEPT_TABS, LIBRARY_INDEX_ROUTES, type ConceptTab, type RouteId } from '@/config/routes';
import {
  conceptLibrary,
  isComparisonPair,
  isMarketCondition,
  lookalikePairLabel,
  navConcept,
  navLab,
  navLesson,
  navModule,
  navTerm,
  navTrack,
} from '@/content-runtime/nav-catalog';
import type { BreadcrumbItem } from './types';

function isConceptTab(value: string | undefined): value is ConceptTab {
  return value !== undefined && (CONCEPT_TABS as readonly string[]).includes(value);
}

/** Label for one route in the chain, using the URL's parameters for dynamic routes. */
export function routeLabel(id: RouteId, params: Record<string, string>): string {
  const {
    track = '',
    module = '',
    lesson = '',
    concept = '',
    tab,
    pair = '',
    condition = '',
    term = '',
    lab = '',
  } = params;
  switch (id) {
    case 'track':
      return navTrack(track)?.title ?? ROUTE_META.track.title;
    case 'module':
      return navModule(track, module)?.title ?? ROUTE_META.module.title;
    case 'lesson':
      return navLesson(track, module, lesson)?.title ?? ROUTE_META.lesson.title;
    case 'concept':
      return navConcept(concept)?.title ?? ROUTE_META.concept.title;
    case 'conceptTab':
      return isConceptTab(tab) ? CONCEPT_TAB_LABELS[tab] : ROUTE_META.conceptTab.title;
    case 'comparePair':
      return isComparisonPair(pair)
        ? comparisonPairLabel(pair)
        : (lookalikePairLabel(pair) ?? ROUTE_META.comparePair.title);
    case 'condition':
      return isMarketCondition(condition) ? CONDITION_LABELS[condition] : ROUTE_META.condition.title;
    case 'term':
      return navTerm(term)?.term ?? ROUTE_META.term.title;
    case 'labGuide':
      return navLab(lab)?.title ?? ROUTE_META.labGuide.title;
    default:
      return ROUTE_META[id].title;
  }
}

function routeHref(id: RouteId, params: Record<string, string>): string | null {
  try {
    // The ancestry only contains routes whose parameters are a subset of the current URL's.
    return (href as (route: RouteId, params?: Record<string, string>) => string)(id, params);
  } catch {
    return null;
  }
}

/**
 * The chain of routes above a matched URL. Concept pages share /concepts/<id>, so a price action or inducement
 * concept's chain goes through its own library instead of the liquidity library.
 */
export function routeChain(match: RouteMatch): RouteId[] {
  const chain = routeAncestry(match.id);
  const concept = match.params.concept;
  const library = concept ? conceptLibrary(concept) : null;
  const index: RouteId | null = library ? LIBRARY_INDEX_ROUTES[library] : null;
  return index && index !== 'concepts' ? chain.map((id) => (id === 'concepts' ? index : id)) : chain;
}

/** The full trail for a matched URL; the last item is the current page and has no link. */
export function buildBreadcrumbs(match: RouteMatch | null): BreadcrumbItem[] {
  if (!match) return [];
  const chain = routeChain(match);
  return chain.map((id, index) => ({
    label: routeLabel(id, match.params),
    href: index === chain.length - 1 ? null : routeHref(id, match.params),
  }));
}
