/// <reference lib="webworker" />

/**
 * Service worker (Blueprint §20). Built by `serwist build` after `next build`; never active in `next dev`.
 *
 * - Precache: the application shell (static assets and every non-content route), injected at build.
 * - Pages and RSC payloads: network first with a 3 s timeout, then the cached copy, then /offline/.
 * - Fonts and images: cache first. Content chunks: stale-while-revalidate.
 * - Updates wait until the page accepts them (the app posts SKIP_WAITING), so a new version
 *   never replaces the old one in the middle of a quiz or a simulator session.
 */

import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
  type PrecacheEntry,
  type RuntimeCaching,
  type SerwistGlobalConfig,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const DAY_SECONDS = 24 * 60 * 60;

const runtimeCaching: RuntimeCaching[] = [
  {
    // React Server Component payloads fetched during client-side navigation.
    matcher: ({ request, url, sameOrigin }) =>
      sameOrigin && (request.headers.get('RSC') === '1' || url.pathname.endsWith('.txt')),
    handler: new NetworkFirst({
      cacheName: 'ila-rsc',
      networkTimeoutSeconds: 3,
      matchOptions: { ignoreSearch: true },
      plugins: [new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 30 * DAY_SECONDS })],
    }),
  },
  {
    matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === 'navigate',
    handler: new NetworkFirst({
      cacheName: 'ila-pages',
      networkTimeoutSeconds: 3,
      matchOptions: { ignoreSearch: true },
      plugins: [new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 30 * DAY_SECONDS })],
    }),
  },
  {
    // Runtime content chunks have content-hashed names, so a cached copy never goes stale.
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/generated/'),
    handler: new CacheFirst({
      cacheName: 'ila-content',
      plugins: [new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 365 * DAY_SECONDS })],
    }),
  },
  {
    matcher: ({ request, sameOrigin }) =>
      sameOrigin && (request.destination === 'font' || request.destination === 'image'),
    handler: new CacheFirst({
      cacheName: 'ila-assets',
      plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 365 * DAY_SECONDS })],
    }),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    cleanURLs: true,
    directoryIndex: 'index.html',
    // Static pages read `?id=` on the client and RSC requests add `?_rsc=`; both map to one file.
    ignoreURLParametersMatching: [/.*/],
    cleanupOutdatedCaches: true,
  },
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching,
  fallbacks: {
    entries: [{ url: '/offline/', matcher: ({ request }) => request.destination === 'document' }],
  },
});

serwist.addEventListeners();
