# Institutional Liquidity Academy — Phase 3 application foundation

Phase 3 turns the Phase 2 type layer into a running application: configuration, routing, layouts, navigation, the theme system, global stores, the IndexedDB layer, utilities, shared UI and offline support. Feature tabs (lesson player, quizzes, flashcards, drills, Chart Lab, replay, simulator, journal, playbooks, progress, search) are not built yet; each of their routes renders a placeholder that names what will mount there, so navigation can be exercised end to end.

## What runs today

- **First run:** onboarding creates a local profile (name, experience, theme, disclaimer acknowledgement) and enters the app. Pages that need a profile redirect to onboarding until one exists.
- **Profiles:** create, switch and list profiles from the profile menu (desktop), the account sheet (phone) or the command palette. A switch in one tab is mirrored in the others.
- **Every route of the blueprint:** 43 route ids, 42 page files, 457 prerendered pages (every track, module, lesson, concept, concept tab, condition, comparison and the glossary).
- **Navigation:** sidebar on desktop, rail on tablets, bottom bar on phones, breadcrumbs, live badges, the ⌘K palette and keyboard shortcuts.
- **Theme:** dark by default, light and system, applied before the first paint; reduced motion honoured.
- **Data and storage** (Settings › Data and storage): storage usage and durability, backup to a file, restore by merge or replace, and deleting all data on the device.
- **Offline and install:** a service worker precaches the application shell; visited content pages are cached as they are opened; updates wait for the user.

## Changes from the blueprint and Phase 2

| Change                                                                                                                                                                | Why                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js 16.5 instead of 15                                                                                                                                            | Next.js 15 security releases end on 31 January 2027; confirmed before this phase                                                                                                         |
| ESLint 10 flat config built from typescript-eslint, `@eslint-react`, `react-hooks`, `jsx-a11y-x` and `@next/eslint-plugin-next`, instead of `eslint-config-next`        | ESLint 9 is deprecated, and the plugins bundled by `eslint-config-next` do not support ESLint 10 yet                                                                                       |
| Service worker built by the Serwist CLI after `next build`, instead of `@serwist/next`                                                                                | The Next.js integration writes `public/sw.js` during the build, which does not fit a static export; the CLI builds from `out/` directly                                                  |
| Pages are precached under their URLs (`/learn/`), not as files (`learn/index.html`)                                                                                   | Many static hosts redirect `…/index.html` to the folder, and a redirected response cannot answer a navigation, which broke offline use                                                   |
| Content detail pages are cached when visited, not precached                                                                                                           | Keeps the install small as the curriculum grows (5.2 MB at Phase 3; 1.9 MB compressed in v0.8.1, with a budget: see architecture §6)                                                                                                                             |
| A seed content manifest (`src/content-runtime/seed-manifest.ts`)                                                                                                      | A static export fails on a dynamic segment with no pages; the seed lists the 10 tracks, 48 framework concepts, conditions and comparisons until the content compiler writes the manifest |
| Glossary route is `glossary/[[...term]]`                                                                                                                              | The glossary has no terms yet, and an optional catch-all always produces `/glossary/`                                                                                                     |
| Workspace and focus shells are rendered by each page, not by a group layout                                                                                           | They take per-page props: title, tabs, exit target, progress                                                                                                                              |
| The command palette ranks results itself                                                                                                                              | cmdk 1.1.1 cannot reorder groups, and its fuzzy match ranked pages by stray letters in their descriptions                                                                                |
| Zod is imported only through `src/schemas/zod.ts`, with its JIT off                                                                                                   | Zod's `new Function` probe breaks a Content-Security-Policy without `'unsafe-eval'`; ESLint enforces the single entry point                                                               |
| Settings › Data and storage is implemented now                                                                                                                       | It is the user interface of the data layer, and the backup reminder needs a working destination                                                                                          |
| Store actions are typed as properties, not methods                                                                                                                    | Zustand actions are plain functions that are passed around unbound                                                                                                                        |

## Toolchain and configuration

| File                                    | Purpose                                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                          | Version 0.3.0, Node 22.12 or newer, scripts, dependencies (`next ~16.5.1`, React 19.3, TypeScript 5.9)                                                         |
| `next.config.ts`                        | `output: 'export'`, trailing slashes, typed routes, strict mode, unoptimised images, app version in `NEXT_PUBLIC_APP_VERSION`, package-import optimisation     |
| `tsconfig.json`                         | Strict TypeScript, `@/*` paths, Next.js route types; `src/sw/tsconfig.json` compiles the service worker against the WebWorker library                          |
| `eslint.config.mjs`                     | Type-aware rules, React, hooks (React Compiler rules), accessibility, Next.js core web vitals, the layering rules and the Zod entry-point rule                  |
| `postcss.config.mjs`, `src/app/globals.css` | Tailwind CSS 4 and the design tokens                                                                                                                       |
| `components.json`                       | shadcn/ui settings (new-york style, `@/components/ui`, `@/lib/cn`)                                                                                             |
| `serwist.config.mjs`, `src/sw/sw.ts`    | Service worker build and source                                                                                                                                |
| `serve.json`                            | Preview server: clean URLs, trailing slashes, security and cache headers                                                                                       |
| `vitest.config.mts`                     | Two projects: `unit` (Node, fake IndexedDB) and `component` (happy-dom, Testing Library)                                                                       |
| `playwright.config.ts`                  | Desktop Chrome and Pixel 7 projects against the production build served with `serve.json`                                                                     |
| `.prettierrc.json`, `.prettierignore`   | Formatting                                                                                                                                                     |

## Routing

- **Route registry:** `src/config/routes.ts` lists all 43 route ids with their path patterns and query parameters. `src/config/route-meta.ts` adds title, description, icon, breadcrumb parent, destination and palette visibility.
- **Links:** `href(id, params?, query?)` returns a typed `Route` with the trailing slash the export needs; `matchRoute(pathname)` maps a URL back to its id. Typed routes reject a literal URL that does not exist.
- **Static export:** content routes prerender from the manifest with `dynamicParams = false`; user-record routes are one page each that reads `?id=` on the client (decision D7).
- **Metadata:** `pageMetadata(id, overrides?)` gives every page its title (`Title · ILA`) and description. `manifest.ts`, `robots.ts`, `icon.svg` and `apple-icon.png` live in `src/app`.
- **Errors:** `not-found.tsx` (404 page with links home and to the curriculum), `error.tsx` (route errors with retry and diagnostics download) and `global-error.tsx` (root failures).

## Layouts and navigation

| Piece                                   | Where                                                    | Behaviour                                                                                                                                         |
| --------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppShell`                              | `components/layout/app-shell.tsx`                        | Sidebar at 1024 px and wider (collapsible with ⌘B, state kept per device), rail from 768 to 1023 px, bottom bar plus account sheet below 768 px |
| `TopBar`                                | `top-bar.tsx`                                            | Breadcrumbs, search trigger, theme menu, offline indicator                                                                                        |
| `WorkspaceShell`                        | `workspace-shell.tsx`                                    | Compact bar with back link and Trade Lab tabs, then a full-height workspace sized with dynamic viewport units                                     |
| `FocusShell`                            | `focus-shell.tsx`                                        | Exit button, title, optional progress bar and a narrow reading column                                                                             |
| Navigation model                        | `config/navigation.ts`                                   | Five destinations (Home, Learn, Practice, Trade Lab, Journal) with their sections, plus account links                                             |
| Badges                                  | `use-nav-badges.ts`                                      | Live IndexedDB queries: cards due, entries to review, an open simulator session, the day streak (the daily goal's, since v0.13.0), backup due   |
| Breadcrumbs                             | `breadcrumbs-model.ts`                                   | Built from the route ancestry, with content titles from the manifest                                                                              |
| Command palette                         | `command-palette.tsx`, `palette-model.ts`                | Pages, tracks, concepts and commands ranked by word prefix; the last item searches everything                                                     |
| Keyboard                                | `global-hotkeys.tsx`, `config/shortcuts.ts`              | ⌘K or Ctrl+K palette, G then H, L, P, T or J to jump, `?` shortcuts sheet, ⌘B sidebar; ignored while typing and for key-less autofill events                                       |
| Accessibility                           | throughout                                               | Skip links, one `h1` per page, labelled landmarks, `aria-current` on active links, focus-visible rings, WCAG AA contrast in both themes             |

The palette, the shortcuts sheet and the new-profile form load in separate chunks when first opened or when the browser is idle, which keeps them off the critical path.

Browser autofill (Chrome filling a saved name or address) and password managers dispatch `keydown` events that carry
no `key`. `src/lib/hotkeys.ts` treats an event without a key as no keystroke: it matches no shortcut and leaves a
sequence in progress alone (v1.0.0 fix for "Cannot read properties of undefined (reading 'toLowerCase')").

## Theme system

- **Tokens** (`globals.css`): OKLCH colours for light and dark, mapped into Tailwind with `@theme inline`. Besides the shadcn/ui set there are trading tokens (bull, bear, buy-side, sell-side, premium, discount, equilibrium), classification tokens (sweep, grab, reclaim, breakout, hybrid), session tokens (Asia, London, New York) and chart tokens.
- **Contrast** (measured): dark foreground on background 16.8:1, muted text 7.8:1; light muted text 6.5:1, primary 5.1:1. Light-mode amber was darkened to keep 4.5:1.
- **No flash:** the root layout renders dark by default, and an inline script applies the saved choice from a small display mirror (`ila:display` in localStorage, display preferences only) before the first paint. `ThemeController` follows the system setting and keeps `theme-color` in step.
- **Motion:** `data-motion` on `<html>` and Motion's `MotionConfig` honour the system setting or the user's override. Motion's animation features load after the first render.
- **Charts:** `readChartTheme()` turns the CSS variables into the colours Lightweight Charts needs, so charts follow the theme.

## State (Zustand)

| Store            | Holds                                                                                          | Persistence                                       |
| ---------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `ui-store`       | Theme, reduced-motion override, sidebar collapsed, palette, shortcuts sheet, mobile sheets      | Sidebar state in the IndexedDB `kv` table         |
| `profile-store`  | Boot status, active profile, profile list; boot, switch, create, update preferences, reload     | Profiles in IndexedDB; active id in `kv`          |
| `settings-store` | Preferences of the active profile, storage status, install prompt, waiting update              | Derived; nothing of its own                       |
| `workers-store`  | Worker readiness, running tasks and their progress, last error                                  | None                                              |

`createScopedStore` makes per-instance stores for features (one chart, one quiz). User data never goes to localStorage. Tabs talk over the `ila-events` BroadcastChannel: profile switches, profile updates, data resets and waiting updates.

## IndexedDB layer (`src/db`)

| Module                | Purpose                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `client.ts`           | Opens the database once, records install id, schema version and migration log, reports `versionchange` and errors, deletes everything      |
| `schema.ts`, `stores.ts`, `migrations/` | The tables (28 in Phase 3; 29 since schema version 2 added `labRuns` in Phase 9) and their indexes; schema versions applied in order |
| `errors.ts`           | `DbError` with codes (unavailable, blocked, version, quota, not-found, constraint, invalid, unsupported, unknown) and plain-language messages |
| `repositories/`       | One repository per area: profiles and settings, learning, practice, journal, playbooks, simulator, market data, caches, notes and bookmarks |
| `record-meta.ts`      | Created, updated and deleted stamps; deletions are tombstones so merges can respect them                                                    |
| `pagination.ts`       | Keyset pagination for long lists                                                                                                         |
| `maintenance.ts`      | Purges tombstones after 30 days, trims caches, deletes a profile's data                                                                   |
| `storage.ts`          | Storage estimate, persistent-storage request, backup reminder rule                                                                       |
| `backup/`             | Zip archive with a validated manifest; export reads in one transaction; import merges (newer record wins) or replaces, and rejects backups from a newer schema |

Settings › Data and storage (`src/features/settings/components/data-management.tsx`) puts this to work: storage usage and durability, backup download, restore with a preview of the file, and deleting all data after typing `DELETE`.

## Utilities (`src/lib`)

Formatting (numbers, percentages, prices, R multiples with a true minus sign, currency, P&L, bytes, durations, relative time), time zones (`TZDate`, day keys, streaks), ids, `Result`, maths, strings, debounce, platform detection, hotkeys (combos and sequences), word-prefix matching, the event bus, the cross-tab broadcast, the diagnostics log (1,000 entries, exportable, never sent), URL codecs for chart links, idle scheduling, file download, the theme helpers and hooks for media queries, breakpoints, hydration, online status, hotkeys and idle time.

## Shared UI (`src/components`)

| Folder       | Contents                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui/`        | shadcn/ui primitives on Radix: button, badge, card, input, textarea, label, separator, skeleton, kbd, tooltip, dialog, bottom sheet, popover, dropdown menu, tabs, switch, checkbox, radio group, progress, toggle group, select, scroll area, command, alert, avatar, table, toaster, form helpers |
| `common/`    | Icon registry, page header, empty state, error panel, stat tile, confirm dialog (optionally typed confirmation), motion presets, logo, route placeholder, skeletons, offline indicator, query-parameter notice, deferred mounting |
| `domain/`    | Classification badge; timeframe, condition, archetype and session chips; price, R-multiple and P&L text; direction icon; evidence meter; chart-link preview                         |
| `layout/`    | The shells and navigation pieces listed above                                                                                                                                      |
| `profile/`   | Create-profile form (Zod and React Hook Form), new-profile dialog, onboarding card                                                                                                 |
| `providers/` | App bootstrap, theme controller, service worker manager, install prompt listener, storage guard, Web Vitals logger                                                                 |

## Offline and installation

| What                                         | Strategy                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------- |
| Application shell: hashed assets and every non-content page | Precached at install (226 files, 5.2 MB)                                  |
| Pages and RSC payloads                       | Network first with a 3-second timeout, then the cached copy, then `/offline/`          |
| Compiled content chunks (`/generated/`)      | Stale while revalidate                                                                |
| Fonts and images                             | Cache first                                                                           |

Updates install in the background and wait; the user accepts them from a toast, so a new version never replaces the page mid-quiz. The web app manifest has icons (including maskable), shortcuts to resume learning, review cards, the journal and replay, and standalone display. Chromium's install prompt is kept for an "Install app" command, and the storage guard asks for persistent storage after a few minutes of use and reminds about backups when one is due. Hosting details are in `docs/deployment.md`.

## Security and privacy

- Nothing leaves the device: no analytics, no remote fonts, no API calls. Web Vitals and errors go to the local diagnostics log only.
- The preview server and the deployment guide set a Content-Security-Policy without `'unsafe-eval'`, plus `nosniff`, a referrer policy, a permissions policy, COOP and frame blocking. The first-run end-to-end test fails on any policy violation.
- The inline theme script is a compile-time constant with no user input.
- Backups are created only when the user downloads one; restores validate every record before writing.

## Verification

Run on the delivered tree with Node 22.

| Check                     | Command                                         | Result                                                                                   |
| ------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Types                     | `npm run typecheck`                             | 0 errors (app, tests, configs and service worker)                                        |
| Lint                      | `npm run lint`                                  | 0 errors, 0 warnings                                                                     |
| Formatting                | `npm run format:check`                          | Clean                                                                                    |
| Unit and component tests  | `npm test`                                      | 12 files, 68 tests pass                                                                  |
| Production build          | `npm run build`                                 | 457 static pages; service worker precaches 226 files (5.2 MB)                            |
| End-to-end                | `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`    | 11 pass, 3 skipped by design (desktop-only checks) across desktop and phone              |
| Visual check              | Screenshots at 1440, 834 and 390 px             | Dark and light themes, sidebar, rail, bottom bar, account sheet, palette, data page      |

The end-to-end tests cover: first run with no console errors or policy violations; curriculum navigation down to a lesson and back; theme kept across reloads and applied before React loads; palette jump to a concept; `?id=` on static pages; offline navigation and the offline fallback; backup, delete everything and restore.

### JavaScript per route (gzip)

| Route                         | JavaScript | Of which React and Next.js |
| ----------------------------- | ---------- | -------------------------- |
| Content pages (`/learn/`, `/concepts/…`) | 295 KB | about 139 KB         |
| Chart Lab                     | 322 KB     | about 139 KB               |
| Onboarding                    | 336 KB     | about 139 KB               |
| Settings › Data and storage   | 352 KB     | about 139 KB               |

The blueprint's target of 150 KB for content routes cannot be met while every page boots the local profile in the browser: React and the Next.js runtime alone use about 139 KB, and the shell adds Dexie, Radix and Zustand. Phase 10 should set the content-route budget at 300 KB and enforce it in CI, or move the profile boot behind a lighter first paint.

## Known limitations

- **Next.js security patch:** Next.js announced a 16.5 security release for 15 December 2026; npm still listed 16.5.1 as the newest version when this was built. The README has the two-line update.
- **Feature routes are placeholders** until their phases: lesson player, quizzes, flashcards, drills, charts, replay, simulator, journal, playbooks, progress, search and the remaining settings.
- **Content is a seed manifest** until the content compiler lands; concept titles are derived from their ids and every concept is marked draft.
- **Restore runs on the main thread.** Fine for today's data; large datasets should move archive parsing into the analysis worker.
- **End-to-end tests run on Chromium only.** WebKit and Firefox projects can be added to `playwright.config.ts` when those browsers are available in CI.
- **Each page's HTML is about 89 KB (12 KB compressed)** because the shell renders the sidebar, rail and bottom bar and CSS shows one of them.
