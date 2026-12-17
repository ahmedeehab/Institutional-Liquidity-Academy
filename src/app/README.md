# Routes

Folders mirror the route table (Blueprint §3). The registry of all 43 route ids, their paths and query parameters is `src/config/routes.ts`; titles, icons, breadcrumb parents and palette entries are in `src/config/route-meta.ts`. Build links with `href(id, params?, query?)` from `src/config/route-utils.ts`, which returns a typed route with the trailing slash the static export needs.

| Group         | Layout                                                                               | Routes                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(shell)`     | `layout.tsx` mounts `AppShell`: sidebar (≥1024 px), rail (768–1023 px) or bottom bar | Dashboard, learn, concepts, compare, conditions, glossary, practice hubs, simulator hub, journal, playbooks, progress, search, profile, settings, about, disclaimer |
| `(workspace)` | Each page renders `WorkspaceShell` (compact bar, then the full-height workspace)     | Chart Lab, replay, simulator session and debrief                                                                                                                    |
| `(focus)`     | Each page renders `FocusShell` (exit button, title, progress bar, narrow column)     | Onboarding, lesson player, module assessment, quiz, quiz result, flashcard review, drill                                                                            |
| none          | Bare                                                                                 | `/offline/` fallback served by the service worker                                                                                                                   |

The workspace and focus shells take per-page props (title, tabs, exit target, progress), so they are rendered by each page instead of a group layout.

Root files: `layout.tsx` (fonts, metadata, viewport, the pre-paint theme script and `AppProviders`), `globals.css` (design tokens and Tailwind), `manifest.ts` (web app manifest), `robots.ts`, `icon.svg`, `apple-icon.png`, `error.tsx`, `global-error.tsx` and `not-found.tsx`.

## Static export rules

The app is built with `output: 'export'` (decision D7), so every URL is a file in `out/`:

- **Content routes** (tracks, modules, lessons, concepts and their tabs, conditions, comparisons, glossary terms) call `generateStaticParams` with ids from the content manifest and set `dynamicParams = false`. Until the content compiler lands, the manifest is the seed manifest in `src/content-runtime/seed-manifest.ts`.
- **User records** (journal entries, playbooks, quiz attempts, simulator sessions) are one static page each that reads `?id=` on the client, for example `/journal/entry/?id=…`. Components that read query parameters sit inside `<Suspense>`.
- An export cannot have a dynamic segment with zero pages, so the glossary uses an optional catch-all, `glossary/[[...term]]`, which always produces `/glossary/`.
- Pages export `metadata` or `generateMetadata` through `pageMetadata()` in `src/config/page-metadata.ts`.

A page stays thin: it reads route params, looks up catalogue data and composes components. Feature logic belongs in `src/features/*`, which the feature phases fill in.
