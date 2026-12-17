# Review after Phase 5 (v0.5.0 → v0.5.1)

Everything built in Phases 2–5 was reviewed before the next phase: the 408 source files of v0.5.0, the 851-page static
export and all 9,828 generated example cells. The resulting architecture is recorded in [`../architecture.md`](../architecture.md).

**How it was checked**

- **Imports**: an import graph built with the TypeScript compiler API (runtime and type-only edges kept apart) for
  cycles, unreachable files, unused exports, unused and unlisted dependencies, and client code that reaches
  build-time modules.
- **Routing**: a route-to-page map of the registry against `src/app/`, plus end-to-end runs on a desktop and a phone
  profile with console errors treated as failures.
- **Duplication**: a scan for repeated code blocks, then reading the matches.
- **Performance**: the production build, gzip size of the JavaScript each page loads on first paint, and HTML sizes,
  measured on v0.5.0 and v0.5.1 alike.
- **Engine safety**: a fingerprint of every example cell (bars on every timeframe, ground truth, QA result) taken
  before and after the engine refactor. The two fingerprints are identical.

Severity: **High** means a defect a visitor can hit today. **Medium** means a latent defect, a trap for the next
phase or a measurable cost. **Low** means tidiness.

## Summary

| Category | Findings | Fixed in v0.5.1 | Deferred (with target phase) |
| --- | --- | --- | --- |
| Missing files | 9 | 7 | 2 |
| Broken imports | 7 | 7 | 0 |
| State | 5 | 4 | 1 |
| Routing | 1 (+ 2 listed under missing files) | 1 | 0 |
| Component duplication | 9 (+ 1 listed under broken imports) | 9 | 0 |
| Performance | 6 (+ 1 listed under broken imports) | 2 | 4 |
| **Total** | **37** | **30** | **7** |

Each finding is counted once, in the category where it started; the cross-listed ones appear under both headings.

TypeScript and the build were clean before the review, so no import failed to resolve. The import problems were
imports that resolved but should not have existed: a store cycle, client pages reaching build-time data, and shared
chart code locked inside one feature.

## 1. Missing files

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| MF1 | `/favicon.ico` did not exist. Browsers request it whatever the page links to, so every first visit logged a 404 (the phone run caught it once the new onboarding test watched the console) | Medium | Fixed: `npm run icons` also writes a 16/32/48 px ICO |
| MF2 | No sitemap, and `robots.txt` named none | Medium | Fixed: `src/app/sitemap.ts` lists every content page under `NEXT_PUBLIC_SITE_URL`; empty without it |
| MF3 | No CI. The gates the README describes (`check`, build, end-to-end) ran only by hand, and the 4-minute example QA never ran automatically | Medium | Fixed: `.github/workflows/ci.yml` and `scenario-qa.yml` |
| MF4 | No performance budget check, though the blueprint (§22.1) sets budgets | Medium | Fixed: `scripts/perf/budget.ts` (`npm run perf:budget`), run in CI; budgets revised (see Performance) |
| MF5 | `scripts/content/markdown.ts` imports types from `mdast`, which was installed only as a dependency of a dependency | Low | Fixed: `@types/mdast` in devDependencies |
| MF6 | No record of the architecture as built. The blueprint and the folder guide still described Comlink, feature barrels and a single manifest | Low | Fixed: `docs/architecture.md`; guides corrected |
| MF7 | The Phase 5 archive contained `src/sw/tsconfig.tsbuildinfo`, a compiler cache | Low | Fixed in packaging: `*.tsbuildinfo` excluded everywhere |
| MF8 | Runtime content chunks: `ContentLoader`, the manifest's `chunk` fields and the service worker's `/generated/` route all exist, but the compiler emits no chunks, so nothing in the browser can load questions, cards or terms across concepts | Medium | Deferred to **Practice**: decision recorded in architecture §2 |
| MF9 | Curriculum: 10 tracks, but only the orientation module, and none of the 78 concepts belongs to a track | Medium | Deferred to **Curriculum and lesson player** |

Checked and complete: every one of the 44 registered routes has a page (43 page files; the glossary and its terms
share one). Every content route prerenders all its ids. All 78 concepts have their 14 condition cells, 9 archetypes,
questions and cards (compiler: 0 errors, 0 warnings). Links are built from the route registry with typed routes, so a
link to a route that does not exist fails to compile.

## 2. Broken imports

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| BI1 | Runtime import cycle: `stores/ui-store` and `stores/profile-store` imported each other. It worked only because neither touched the other while loading | Medium | Fixed: one direction only (ST1) |
| BI2 | Client components (breadcrumbs, command palette, backup card) imported the full content manifest (63 KB) to read titles | Medium | Fixed: lean `nav-manifest.json` (20 KB) through `content-runtime/nav-catalog.ts` |
| BI3 | Nothing stopped browser code from importing build-time modules (`*.server.ts`, `features/*/server.ts`, the full manifest). One such import would put the whole library into a page's JavaScript | Medium | Fixed: lint rule for every client folder (type imports allowed) |
| BI4 | Shared chart plumbing (worker, client, hook) lived inside `features/concepts`, so quizzes, drills and the simulator could not use it without breaking feature isolation | Medium | Fixed: moved to `src/workers/` and `src/components/charts/` (history kept with `git mv`) |
| BI5 | 18 feature barrels told other features to "import only from here", contradicting the lint rule that features never import each other. `src/lib/index.ts` and `src/workers/index.ts` re-exported modules that nothing used through them | Low | Fixed: deleted |
| BI6 | Unused dependencies: `comlink` (the worker protocol never used it), `concurrently`, `fast-check`, `remark-rehype` | Low | Fixed: removed (20 fewer packages installed) |
| BI7 | Dead modules: `src/lib/result.ts`, and `src/lib/theme/chart-theme.ts`, a second copy of the chart palette | Low | Fixed: deleted |

Kept on purpose:

- **Dependencies not used yet**: `ts-fsrs`, `minisearch`, `papaparse` and `@tanstack/react-virtual`, for Practice,
  Search and the Journal.
- **Foundation modules not referenced yet**: 11 of them, such as the `tabs`, `textarea` and `scroll-area` primitives,
  `use-media-query`, `stat-tile` and `evidence-meter`.
- **Exports without an importer yet**: 627. Of these, 281 are in `types.ts` contracts for features not yet built. Most
  of the rest are exported types and vocabulary constants in the engines, and shadcn/ui sub-components.
- **Type-only cycles**: one remains. Type-only imports are erased at compile time, so it has no effect at run time.

## 3. State

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| ST1 | Preferences were held in three stores (profile, UI, settings) and copied by hand in three code paths. A failed save rolled back the profile and settings copies but left the UI store applying the unsaved theme. A direct `updatePreferences` call, which the settings screens of later phases will make, never reached the UI store. And the two stores imported each other | Medium | Fixed: the profile store is the only home. The UI store follows it by subscription (boot, switch, update, rollback, other tabs). The settings store reads the profile when it needs the backup interval. New tests cover an update without manual sync and a profile switch |
| ST2 | Worker status never reached the workers store. Nothing called `setReady` or `reportError`, so the store always reported no worker running, and a worker that failed to start fell back to the page without a trace | Medium | Fixed: the client emits ready, fallback and error; `useScenario` forwards each once |
| ST3 | Example links carried a seed but not the generator version. After an engine change, an old link would show a different chart without saying so | Medium | Fixed: links carry `gv`; a link from another version shows a notice |
| ST4 | URL seeds were read with `Number()`: `-3`, `1.5` and `1e20` were accepted, and `0` was ignored | Low | Fixed: whole numbers from 0 to 999,999,999 only |
| ST5 | Practice answers on concept pages are not saved: a reload loses them, and they feed no progress | Medium | Deferred to **Practice** (the `quizAttempts` table exists) |

## 4. Routing

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| RO1 | A first visit to a shared link (a concept page, or an example with its seed) went to onboarding and then to the dashboard, losing the link | High | Fixed: the redirect carries `?next=`. `safeNextPath` accepts only a local path that matches a registered route and is not onboarding, and keeps query and hash. An end-to-end test follows a seeded link through onboarding |

Also routing: the missing sitemap (MF2) and the `/favicon.ico` 404 (MF1).

Checked and correct:

- **Price action concepts** sit under the Price action library in breadcrumbs and in the active navigation. This is
  Phase 5 behaviour, now covered by a unit test.
- **Lookalike pair ids** are typed in the `comparePair` route.
- **Query-driven routes** prerender a static shell.
- **Unknown ids** have no page, so the host returns `404.html`.

## 5. Component duplication

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| DU1 | The two library index pages (`/concepts`, `/price-action`) were copies of one page | Low | Fixed: `LibraryPage` |
| DU2 | Six pages wrapped `ExampleViewer` in the same Suspense and skeleton, and three laid examples out in the same columns | Low | Fixed: `ConceptExample` and `ExampleColumns`; no page renders `ExampleViewer` directly |
| DU3 | `ComparisonTable` and `LookalikeTable` were two copies of one grid: a table on wide screens, stacked cards on phones | Low | Fixed: `DimensionGrid`, which both now use |
| DU4 | The glossary and the library index each built the same labelled search input | Low | Fixed: `SearchField` |
| DU5 | Domain titles defined twice (`DOMAIN_TITLES` in the seed manifest, `DOMAIN_LABELS` in config) | Low | Fixed: config only |
| DU6 | Scenario inputs (rulebook, condition overlays, archetype modifiers) assembled separately in the library loader, the QA matrix and three test files | Medium | Fixed: `scenarioInputsFrom` in the engine, plus shared test helpers. This matters because the browser and the QA must build identical inputs |
| DU7 | Cache keys for generated examples built separately by the worker client and the hook | Medium | Fixed: both use the engine's `exampleKey`, which includes the generator version |
| DU8 | Twelve zone literals in the realizer each spelled out the same blank state, and zone kinds were told apart by id prefixes | Low | Fixed: `freshZone()` and a `role` field. Fingerprints of all 9,828 cells are identical |
| DU9 | Each end-to-end spec had its own onboarding and console-error helpers | Low | Fixed: `tests/e2e/helpers.ts` |

Also duplication: the second chart palette (BI7).

## 6. Performance

JavaScript loaded on first paint, gzip level 9, modern browsers (the `noModule` polyfills and on-demand chunks such as
the chart and the generator are not counted):

| Page | v0.5.0 | v0.5.1 | Change | Budget |
| --- | --- | --- | --- | --- |
| Home, Learn | 301.5 KB | 294.8 KB | −6.7 KB | 310 KB |
| Glossary term | 302.8 KB | 296.3 KB | −6.5 KB | 310 KB |
| Library index | 304.6 KB | 298.0 KB | −6.6 KB | 315 KB |
| Concept overview | 322.2 KB | 318.3 KB | −3.9 KB | 335 KB |
| Concept examples tab | 324.1 KB | 320.2 KB | −3.9 KB | 335 KB |
| Lookalike comparison | 319.9 KB | 316.0 KB | −3.9 KB | 335 KB |
| Settings › Data and storage | 357.5 KB | 350.8 KB | −6.7 KB | 370 KB |

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| PE1 | The Practice tab passed every Markdown block of the concept to its client island, though it shows only questions and cards | Medium | Fixed: practice pages are 12% smaller (137 → 121 KB of HTML; 20.8 → 18.0 KB gzip). The whole export is 180.1 MB, down from 185.6 MB |
| PE2 | No budget was enforced, and the blueprint's 150 KB for content routes cannot be met while every page boots the local profile: React and the Next.js runtime alone take about 130 KB | Medium | Fixed: budgets of 310/315/335/370 KB enforced in CI, with 4–6% headroom. PE3–PE5 are the way back down |
| PE3 | Every page's HTML carries three navigations (sidebar, rail and bottom bar), about 60 KB before compression | Medium | Deferred to **Hardening**: render one per breakpoint |
| PE4 | Dexie (about 50 KB gzip) and the stores load before first paint on content pages that need no profile data to render | Medium | Deferred to **Hardening**: defer the profile boot on content routes |
| PE5 | A lazily loaded chunk (63 KB, 18 KB gzip; loaded by no page on first paint) carries a second copy of the navigation manifest | Low | Deferred to **Hardening**: find the import that pulls it in |
| PE6 | `src/engines/scenario/realize.ts` is about 3,800 lines, which slows review and invites merge conflicts | Low | Deferred to **Chart engine**: split it by concern, with the fingerprint check as the safety net |

Most of the saving in the table above comes from BI2: pages no longer load the full content manifest to read titles.

## 7. Deferred items by phase

| Phase | Items |
| --- | --- |
| Practice | MF8 runtime content chunks and `ContentLoader`; ST5 saved answers |
| Curriculum and lesson player | MF9 modules and lessons that place all 78 concepts on the 10 tracks |
| Chart engine, Chart Lab and Replay | PE6 split the realizer; the detection engine on arbitrary bars; counterfactual twins for comparisons |
| Hardening | PE3 one navigation per breakpoint; PE4 deferred profile boot; PE5 the duplicated manifest chunk; budgets back toward the blueprint |

## 8. Verification of v0.5.1

| Check | Result |
| --- | --- |
| `npm run check` (types, lint, unit and component tests) | Passes: 19 test files, 134 tests |
| `npm run build` | 851 pages; the service worker precaches 246 URLs (6.73 MB) |
| `npm run perf:budget` | All 8 pages within budget |
| `npm run test:e2e` (desktop and phone) | 30 passed, 4 skipped by design (keyboard, offline, backup and sidebar tests run on desktop only) |
| Example fingerprint, all 9,828 cells | Identical to v0.5.0, so `GENERATOR_VERSION` stays 1.6.0 and every cell still passes QA |

## 9. Outside the code

Next.js announced a security release for the 16.5 line, due 15 December 2026. When v0.5.1 was made the same day, npm
still listed 16.5.1 as the newest version. The lockfile pins 16.5.1. Once the patch is published, update `next` and
`@next/eslint-plugin-next` and let CI run (see the README, Versions).
