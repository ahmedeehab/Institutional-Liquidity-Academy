/**
 * Service worker build (Serwist CLI, run after `next build`).
 *
 * The app is a static export, so the precache manifest is globbed straight from `out/`.
 * Only the application shell is precached: static assets plus every non-content route.
 * Content pages (concepts, tracks, conditions, comparisons, glossary) are cached as they are
 * visited, so the install stays small as the curriculum grows (Blueprint §20.3).
 *
 * @type {import('@serwist/cli').BuildOptions}
 */
const config = {
  swSrc: 'src/sw/sw.ts',
  swDest: 'out/sw.js',
  globDirectory: 'out',
  globPatterns: ['**/*.{html,txt,js,css,woff2,png,svg,ico,webmanifest,json}'],
  globIgnores: [
    'sw.js',
    'sw.js.map',
    '**/*.map',
    // Turbopack's worker bootstrap reads its chunk list from the URL fragment, which a response served by the
    // service worker loses. Leave it to the network; offline, the example generator falls back to the page.
    '_next/static/chunks/turbopack-worker-*.js',
    '404.html',
    '404/**',
    '_not-found/**',
    // Content detail routes: runtime-cached on visit instead of precached (their index pages stay).
    'concepts/*/**/*',
    'conditions/*/**/*',
    'compare/*/**/*',
    'glossary/*/**/*',
    'learn/*/**/*',
    // The five lab guides, like detail routes; the lab's home, player and review stay precached.
    'lab/map/**/*',
    'lab/classify/**/*',
    'lab/draw/**/*',
    'lab/plan/**/*',
    'lab/grade/**/*',
    // The practice chunks (questions, cards and recipes, about 2 MB before compression) and the search index are
    // runtime-cached on first use instead (v1.0, decision R80): quizzes, flashcards and search then work offline.
    'generated/practice/**/*',
    // The artifact guide chunks (Phase 14): teaching content and chart figures for the PDF guides, loaded when a guide is
    // generated and runtime-cached then, so a guide generated once can be generated again offline (decision R91).
    'generated/guides/**/*',
  ],
  // Hashed build assets and content chunks (the Learning Lab's, a few KB each, precached so the lab works offline)
  // never need a revision query.
  dontCacheBustURLsMatching: /^(_next\/static|generated)\//,
  // Precache pages under their canonical URLs ("/learn/", not "/learn/index.html"). Static hosts
  // commonly redirect ".../index.html" to the directory, and a redirected response cannot be used
  // for a navigation, so precaching the file paths would break offline navigation on those hosts.
  manifestTransforms: [
    (entries) => ({
      manifest: entries.map((entry) =>
        entry.url === 'index.html' || entry.url.endsWith('/index.html')
          ? { ...entry, url: `/${entry.url.slice(0, -'index.html'.length)}` }
          : entry,
      ),
      warnings: [],
    }),
  ],
  maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
  esbuildOptions: {
    minify: true,
    target: 'es2022',
  },
};

export default config;
