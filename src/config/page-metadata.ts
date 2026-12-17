import type { Metadata } from 'next';
import { ROUTE_META } from './route-meta';
import type { RouteId } from './routes';

/** Page <title> and description from the route registry, optionally overridden for dynamic pages. */
export function pageMetadata(route: RouteId, overrides: { title?: string; description?: string } = {}): Metadata {
  const meta = ROUTE_META[route];
  return {
    title: overrides.title ?? meta.title,
    description: overrides.description ?? meta.description,
  };
}
