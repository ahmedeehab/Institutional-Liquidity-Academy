# Review after Phase 8 (v0.8.0 → v0.8.1)

Everything built through Phase 8 was reviewed before the next phase: the source tree of v0.8.0 (420 TypeScript files
in `src/`, `scripts/` and `tests/`), the 1,421-page static export and all 17,388 generated example cells. The second
review after [the one that followed Phase 5](phase-5-review.md), so it looked hardest at what Phases 6 to 8 added (three
libraries, the grader, five new routes) and re-measured the items that review deferred. The resulting architecture is
recorded in [`../architecture.md`](../architecture.md).

**How it was checked**

- **Imports**: the import graph from the TypeScript compiler API (runtime and type-only edges kept apart): cycles,
  unreachable files, unused exports, dependencies, barrels reached from client code, and the modules each client
  island pulls in at run time.
- **Routing**: the route registry against `src/app/`; every concept, lookalike and glossary page in the export;
  `safeNextPath` for the new routes; how each screen size reaches each page; a smoke run over 33 page types on a desktop
  and a phone profile with console errors, failed requests and hydration warnings as failures.
- **State**: each client island read for state that should survive navigation, then checked in the browser (back
  button, shared links, autoplay).
- **Duplication**: the repeated-block scan of v0.5.1, then reading the matches.
- **Performance**: gzip JavaScript per page on first paint, HTML and payload sizes, the service worker's precache, the
  chunks that carry the navigation manifest and the scenario engine, and layout shift on the A+ examples tab.
- **Engine safety**: a fingerprint of every example cell before and after. Identical for all 17,388 cells.

Severity as before: **High** is a defect a visitor can hit today, **Medium** a latent defect, a trap for the next phase
or a measurable cost, **Low** tidiness. Ids continue from the first review.

## Summary

| Category | Findings | Fixed in v0.8.1 | Deferred (with target phase) |
| --- | --- | --- | --- |
| Missing files | 2 | 2 | 0 |
| Broken imports | 1 | 1 (fixed in v0.8.0, guarded in v0.8.1) | 0 |
| State | 3 | 3 | 0 |
| Routing | 3 | 3 | 0 |
| Component duplication | 5 | 5 | 0 |
| Performance | 3 | 1 | 2 |
| **Total** | **17** | **15** | **2** |

Of the seven items the first review deferred, one has gone (PE5, the second copy of the navigation manifest) and six
remain with their phases (section 7).

The one High finding is about phones: four phases of library content could not be reached from a phone's navigation.
No test noticed, because the navigation tests skipped phones (MF10).

## 1. Missing files

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| MF10 | No test reached a library on a phone. The navigation end-to-end tests of Phases 5 to 8 skip phones ("the sidebar is a desktop surface"), which is how RO2 went unnoticed | Medium | Fixed: `tests/e2e/navigation.spec.ts` runs on both profiles: the Learn hub to every library, the link up a level on phones, filters kept on back |
| MF11 | Stale figures and wording: the scenario QA workflow (78 concepts, about 4 minutes; now 138 and about 7), the deployment guide (both libraries, 78 concepts), the Learn and Compare route descriptions, the library list's comments ("liquidity or price action"), the foundation guide's install size | Low | Fixed |

Checked and complete: the 48 registered routes have their 47 page files (the glossary and its terms share one). All 138
concepts have their overview and seven tabs, and all 72 lookalike and 166 glossary pages are in the export. Unknown ids
fall through to `404.html`. The compiler reports 0 errors and 0 warnings. Relative links in the 153 Markdown files
resolve; the only paths to missing files are in the first review, which records their deletion. The v0.8.0 package
held no compiler caches.

## 2. Broken imports

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| BI8 | Client code imported `@/engines/grading` through its barrel, so a value import of the grade bands or the grade list brought the whole grader along: 4 to 6 KB gzip on every concept tab and on the checklist | Medium | Found while building Phase 8 and fixed in v0.8.0 (imports by file: `types`, `bands`, `grade` only in the scorecard, which loads on demand). v0.8.1 adds a lint rule: a value import of the barrel from client code fails |

Checked and unchanged since v0.5.1: no runtime cycles and the same one type-only cycle; no file unreachable that was not
already kept on purpose (the 38 Phase 2 contracts and foundation modules). The 646 exports without an importer (627
before) are almost all props types and vocabulary constants. `@testing-library/dom` shows as unused, but it is Testing
Library's required peer. The scenario barrel (`@/engines/scenario`) holds only contracts, so client code may import
types from it. The generator, the realizer and the grader reach the browser only through on-demand chunks.

## 3. State

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| ST6 | Library filters and the glossary search lived only in component state. Back from a concept reset them (in the browser: "1 of 20 concepts" came back as "20 concepts" with an empty search), and a filtered list could not be shared | Medium | Fixed: `lib/hooks/use-query-sync.ts` keeps them in the URL query (`?q=silver&family=killzone-model`). It reads them after mount, so the static HTML still lists every concept, and writes them with `replaceState`, so filtering adds no history entries. Parameters it does not own are kept. Component and end-to-end tests |
| ST7 | The filter chips offered every class, intent and level, so the A+ library offered Grab and Hybrid, which none of its models are; picking one emptied the list | Low | Fixed: the chips come from the library's own cards; values in the URL outside them are ignored |
| ST8 | Reset in the example viewer left autoplay running, which then stepped through the reset example's narrative | Low | Fixed: Reset stops it, like every other control |

Checked and correct: navigating between two concepts remounts the page's islands (the dynamic segment changes), so
practice answers and example state never leak from one concept to the next. `useScenario` drops results that arrive
after the cell has changed. The scorecard grades the bundle on screen, so it never disagrees with the chart beside it.

ST5, practice answers not saved, stays with Practice. It now includes the twenty grading questions.

## 4. Routing

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| RO2 | Phones and tablets could not reach any library. Below 1,024 px the sidebar is hidden. The Learn tab opened a page that listed only the ten tracks, which are placeholders, and the library links lived only in the sidebar. Only the search palette found the 138 concepts | High | Fixed: Learn is a hub. It lists the five libraries with their counts and tools (the pre-trade checklist), then compare, conditions and glossary, then the tracks. All of it comes from `LIBRARY_IDS` and the navigation tree, so a new library appears there by itself. The sidebar entry is now "Overview" |
| RO3 | Breadcrumbs are hidden on phones, so deep pages (a concept tab, a comparison, a glossary term, the checklist) had no way up except the browser's back | Medium | Fixed: on phones the top bar links to the page above ("‹ A+ trade models"), taken from the breadcrumb trail |
| RO4 | Adding a library meant editing pages that did not follow the library list: the compare page's rank table and family order, the sitemap's list of index pages, and each library page's hand-written links to the others. Those links had already drifted: the price action page did not link to the A+ library | Medium | Fixed: compare groups (`lookalikeGroups`), the sitemap, the Learn hub and the "Other libraries" links all follow `LIBRARY_IDS` and `LIBRARY_INDEX_ROUTES`. `tests/unit/libraries.test.ts` checks every library's route, navigation entry, sitemap entry, cards and lookalikes. The steps to add a library are in architecture §4 |

Checked and correct: deep links to the new routes survive onboarding (`/a-plus-models/checklist/`, a seeded A+ example,
an A+ lookalike, a new glossary term); a path that matches no route is refused. Breadcrumbs and the active navigation
put every concept under its own library. The 33-page smoke run found no console error, failed request or hydration
warning on either profile.

## 5. Component duplication

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| DU10 | The "Gate" chip and the points label were written twice, in the scorecard and in the checklist | Low | Fixed: `GateChip` and `FactorPoints` in `components/domain/chips` |
| DU11 | Session window labels were computed in three places: the grading card, the checklist page and the compiler's grading questions | Low | Fixed: `windowLabels()` in the session clock |
| DU12 | The glossary term page's concept links copied `RelatedConcepts` | Low | Fixed: reused |
| DU13 | The five library pages repeated the card filter and the lookalike count, and the copies had drifted: the price action page announced "72 lookalike comparisons", every pair in the academy, though 24 involve its concepts | Low | Fixed: `libraryCards()` and `libraryLookalikeCount()` in the library loader; `LibraryPage` renders the links to the other libraries, so pages pass only their own |
| DU14 | Six test files defined the same curated-example helper, and the component tests read the compiled bundles by hand | Low | Fixed: `curatedExample()` and working-directory paths in `tests/helpers/library.ts`, shared by unit and component tests |

Also seen and left alone: repetition inside the realizer, which goes with its split (PE6), the instrument table, and
record imports in the database layer.

## 6. Performance

JavaScript loaded on first paint, gzip level 9, modern browsers (as in the first review):

| Page | v0.5.1 | v0.8.0 | v0.8.1 | Budget |
| --- | --- | --- | --- | --- |
| Home, Learn | 294.8 KB | 297.5 KB | 297.7 KB | 310 KB |
| Glossary term | 296.3 KB | 298.9 KB | 299.4 KB | 310 KB |
| Library index | 298.0 KB | 300.8 KB | 301.6 KB | 315 KB |
| Pre-trade checklist | — | 304.2 KB | 304.5 KB | 315 KB |
| Concept overview | 318.3 KB | 323.4 KB | 324.1 KB | 335 KB |
| Concept examples tab | 320.2 KB | 325.5 KB | 325.8 KB | 335 KB |
| Lookalike comparison | 316.0 KB | 321.1 KB | 321.3 KB | 335 KB |
| Settings › Data and storage | 350.8 KB | 353.5 KB | 353.7 KB | 370 KB |
| Service worker precache (all 271 files) | — | — | 1,875 KB | 2,250 KB (new) |

The 0.2 to 0.8 KB that v0.8.1 adds pays for the query sync, the phone link up a level and the chips derived from each
library.

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| PE7 | The service worker's precache had no budget, and it grows with every library. It holds 271 files, 7.9 MB raw and 1.9 MB compressed, up from 6.7 MB raw in v0.5.1. Each library adds its index page and payloads (about 0.25 MB raw), and the compare index is the largest file at 370 KB raw | Medium | Fixed as a guard: `npm run perf:budget` also sums the compressed size of every precached file, with a budget of 2,250 KB. The library indexes stay precached, since they are the offline entry points |
| PE8 | The scenario inputs (rulebook, condition overlays and archetype modifiers: 8.5 KB raw) are serialized into every page that shows a generated chart: 920 pages (the overview and five tabs of each concept, the comparisons and the condition pages) | Low | Deferred to **Practice**: load them once with the runtime content chunks (MF8) |
| PE9 | The content compiler is one script of 1,370 lines (1,063 in v0.5.1) that gains a section with each library, and Practice adds chunk emission to it | Low | Deferred to **Practice**: split it into modules (load, concepts, examples, questions, write), with byte-identical output as the check |

Re-measured items from the first review:

- **PE5 is resolved.** The navigation manifest (31 KB raw, 7.3 KB gzip) is now in one chunk that every page loads. The
  lazy duplicate is gone.
- **PE3 remains.** The three navigations take 37 KB of a concept page's 152 KB of HTML (sidebar 26 KB, rail 6 KB,
  bottom bar 5 KB).
- **PE4 remains.** Dexie still loads before first paint on content pages.
- **PE6 remains.** `realize.ts` has grown to 4,051 lines, from 3,791.

Measured, not findings:

- The A+ scorecard causes no visible layout shift as it loads (CLS 0.001 on desktop, 0 on the phone), because it lands
  below the fold.
- The export is 1,421 pages and 324 MB, of which 182 MB is HTML, about 128 KB a page.
- The heaviest page is `/compare/` (370 KB raw, 39 KB gzip), mostly its 72 lookalike cards.

## 7. Deferred items by phase

| Phase | Items |
| --- | --- |
| Practice | MF8 runtime content chunks and `ContentLoader`, with the scenario inputs among them (PE8); ST5 saved answers, including grading questions; PE9 split the compiler |
| Curriculum and lesson player | MF9 modules and lessons that place all 138 concepts on the ten tracks |
| Chart engine, Chart Lab and Replay | PE6 split the realizer |
| Hardening | PE3 one navigation per breakpoint; PE4 deferred profile boot; budgets back toward the blueprint |

## 8. Verification of v0.8.1

| Check | Result |
| --- | --- |
| `npm run check` (types, lint, unit and component tests) | Passes: 27 test files, 191 tests |
| `npm run build` | 1,421 pages; the service worker precaches 271 files |
| `npm run perf:budget` | All 13 pages and the precache within budget |
| `npm run test:e2e` (desktop and phone) | 58 passed, 8 skipped by design (desktop-only keyboard, offline, backup and sidebar tests; the phone-only link up a level) |
| `npm run content:qa -- --min 1` | 17,388 of 17,388 cells pass |
| Example fingerprint, all 17,388 cells | Identical to v0.8.0, so `GENERATOR_VERSION` stays 1.6.0 |
| Compiled content | Identical to v0.8.0 apart from build timestamps |
| Clean install from the package | `npm ci`, check, build, budget and end-to-end pass |

## 9. Outside the code

- `npm audit --omit=dev` finds no vulnerabilities.
- Patch releases are out for `motion`, `@hookform/resolvers` and `vite`, and a minor one for `tw-animate-css`, none of
  them for security; they wait for the next phase's dependency update.
- npm still lists `next` 16.5.1 as the newest 16.5 release. The security release announced for the 16.5 line has not
  appeared yet, so the steps in the README (Versions) still apply once it does.
