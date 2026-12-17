/**
 * Typed links and URL matching over the route registry. Every internal link is built here, so a
 * renamed route or a missing parameter is a compile error rather than a broken link.
 */

import type { Route } from 'next';
import { ROUTES, type RouteId, type RoutePathParams, type RouteQueryParams } from './routes';

type ParamsOf<R extends RouteId> = R extends keyof RoutePathParams ? RoutePathParams[R] : never;
type QueryOf<R extends RouteId> = R extends keyof RouteQueryParams ? Partial<RouteQueryParams[R]> : never;

export type HrefArgs<R extends RouteId> = R extends keyof RoutePathParams
  ? [params: ParamsOf<R>, query?: QueryOf<R>]
  : R extends keyof RouteQueryParams
    ? [params?: undefined, query?: QueryOf<R>]
    : [];

/**
 * Builds a link for a route: `href('module', { track: 't', module: 'm' })` → "/learn/t/m/".
 * Paths end with a slash to match the static export (`trailingSlash: true`).
 */
export function href<R extends RouteId>(id: R, ...args: HrefArgs<R>): Route {
  const [params, query] = args as [Record<string, string> | undefined, Record<string, string | undefined> | undefined];
  let path: string = ROUTES[id];
  path = path.replace(/\[([^\]]+)\]/g, (_, name: string) => {
    const value = params?.[name];
    if (value === undefined || value === '') throw new Error(`Missing route parameter "${name}" for ${id}`);
    return encodeURIComponent(value);
  });
  if (!path.endsWith('/')) path += '/';

  const search = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') search.set(key, value);
    }
  }
  const queryString = search.toString();
  return (queryString ? `${path}?${queryString}` : path) as Route;
}

export interface RouteMatch {
  id: RouteId;
  params: Record<string, string>;
}

interface CompiledRoute {
  id: RouteId;
  pattern: RegExp;
  names: string[];
  staticSegments: number;
  segments: number;
}

function compile(id: RouteId, path: string): CompiledRoute {
  const names: string[] = [];
  const parts = path.split('/').filter(Boolean);
  let staticSegments = 0;
  const source = parts
    .map((part) => {
      const dynamic = /^\[(.+)\]$/.exec(part);
      if (dynamic?.[1]) {
        names.push(dynamic[1]);
        return '/([^/]+)';
      }
      staticSegments += 1;
      return `/${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
    })
    .join('');
  return { id, pattern: new RegExp(`^${source || ''}/?$`), names, staticSegments, segments: parts.length };
}

const COMPILED: CompiledRoute[] = (Object.entries(ROUTES) as [RouteId, string][])
  .map(([id, path]) => compile(id, path))
  // More static segments first, so "/learn/t/m/assessment" beats "/learn/t/m/[lesson]".
  .sort((a, b) => b.segments - a.segments || b.staticSegments - a.staticSegments);

/** Finds the route a pathname belongs to, with decoded parameters; null for unknown paths. */
export function matchRoute(pathname: string): RouteMatch | null {
  const path = pathname.split(/[?#]/)[0] ?? '/';
  for (const route of COMPILED) {
    const match = route.pattern.exec(path === '/' ? '/' : path);
    if (!match) continue;
    const params: Record<string, string> = {};
    route.names.forEach((name, index) => {
      const raw = match[index + 1] ?? '';
      try {
        params[name] = decodeURIComponent(raw);
      } catch {
        params[name] = raw;
      }
    });
    return { id: route.id, params };
  }
  return null;
}

/** Routes without path parameters (they may still read query parameters). */
export type StaticRouteId = Exclude<RouteId, keyof RoutePathParams>;

export function isStaticRoute(id: RouteId): id is StaticRouteId {
  return !ROUTES[id].includes('[');
}

/** Link to a route that needs no parameters, e.g. for menus built from data. */
export function staticHref(id: StaticRouteId): Route {
  return (href as (route: RouteId) => Route)(id);
}

/**
 * A path to continue to after onboarding, or null when the value is not a page of this site: it must be a local
 * path (no scheme, no host, no protocol-relative `//`), match a registered route, and not be onboarding itself.
 * Query and fragment are kept, so a shared example link (`?archetype=…&seed=…`) survives the first visit.
 */
export function safeNextPath(value: string | null | undefined): Route | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  let url: URL;
  try {
    url = new URL(value, 'https://local.invalid');
  } catch {
    return null;
  }
  if (url.origin !== 'https://local.invalid') return null;
  const match = matchRoute(url.pathname);
  if (!match || match.id === 'onboarding') return null;
  return `${url.pathname}${url.search}${url.hash}` as Route;
}
