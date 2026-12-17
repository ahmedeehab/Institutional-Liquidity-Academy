# Architecture (as built, v1.0.0)

This is the architecture of the code as it stands in the 1.0.0 release: the artifact generation system (Phase 14,
[`artifacts.md`](artifacts.md)) and the master release audit run again after it ([`release-audit.md`](release-audit.md));
the sixth library ([`sessions-library.md`](sessions-library.md)), the
curriculum and the study guide ([`curriculum.md`](curriculum.md)), and practice, search, settings and the Chart Lab
([`practice.md`](practice.md)); before it, Progress Tracking (Phase 13, [`progress.md`](progress.md)), the Playbook
Builder (Phase 12, [`playbooks.md`](playbooks.md)), the Journal (Phase 11, [`journal.md`](journal.md)), the review that
followed Phase 10 ([`reviews/phase-10-review.md`](reviews/phase-10-review.md)), the Simulator (Phase 10,
[`simulator.md`](simulator.md)), the Interactive Learning Lab (Phase 9, [`learning-lab.md`](learning-lab.md)), the
review that followed Phase 8 ([`reviews/phase-8-review.md`](reviews/phase-8-review.md)), the A+ Trade Models (Phase 8),
Entry Models (Phase 7), the Inducement Library (Phase 6) and the review after Phase 5
([`reviews/phase-5-review.md`](reviews/phase-5-review.md)). The Phase 1 blueprint is still the design reference;
where this page and the blueprint disagree, this page describes the code and the decision that changed it.

## 1. Layers and import rules

```
            app/ (routes, pages: server components)
              │  reads build-time data, composes features
              ▼
  features/<name>/   components (client islands + server parts), server.ts (build-time data)
              │
              ▼
  components/ · stores/ · config/ · lib/          shared UI, global state, configuration, utilities
              │
              ▼
  workers/ · db/ · content-runtime/ · schemas/    platform: worker clients and entries, IndexedDB, content access
              │
              ▼
  engines/ (pure TypeScript, no framework)        scenario generator, setup grader, lab, execution, evaluation,
                                                  journal, statistics, playbooks, CSV importers, mastery, progress,
                                                  taxonomy, types for later engines
```

| Rule | Enforced by |
| --- | --- |
| Engines import only other engines | ESLint `no-restricted-imports` (Blueprint §1.1) |
| The platform layer (`db`, `content-runtime`, `schemas`, `workers`) never imports UI or stores | ESLint |
| Features never import each other or the app layer; shared code never imports features | ESLint |
| Code that can reach the browser never value-imports build-time modules (`*.server.ts`, `features/*/server.ts`) or the full content manifest | ESLint `@typescript-eslint/no-restricted-imports` (type imports allowed) — new |
| Zod only through `@/schemas/zod` (strict CSP) | ESLint |
| Client code imports the grading engine by file (`types`, `bands`); its barrel brings the whole grader, which only code loaded on demand (the scorecard) may use | ESLint `@typescript-eslint/no-restricted-imports` (type imports allowed) — new in v0.8.1 |
| Client code imports the execution, evaluation and importers engines by file (the importers barrel brings Papa Parse); the client rules cover features' `lib/` code too | ESLint `@typescript-eslint/no-restricted-imports` (type imports allowed) — new in v0.10.1 |
| Client code imports the journal engine by file (its barrel brings capture, import, export and review code into every journal page); the repositories, which every page loads, import none of it | ESLint `@typescript-eslint/no-restricted-imports` (type imports allowed) — new in v0.11.0 |
| Client code imports the playbook engine by file: the builder takes the registry, trees, descriptions and validator; the market reading, trades and scans load on demand, and the journal's figures read time through `clock.ts`, not the reading | ESLint `@typescript-eslint/no-restricted-imports` (type imports allowed) — new in v0.12.0 |
| Client code imports the progress engine by file (its journal statistics bring the journal engine); the database layer imports only its statement vocabulary (`engines/progress/statements.ts`) | ESLint `@typescript-eslint/no-restricted-imports` (type imports allowed) — new in v0.13.0 |

**Imports by path, no barrels in features.** Pages import feature modules by path
(`@/features/concepts/components/concept-example`). The per-feature `index.ts` "public surface" files were removed:
features may not import each other at all, so the barrels served nothing and risked pulling server modules into
client bundles. Barrels remain for the pure layers (`@/engines/*`, and `@/chart-engine` for types), and as
conveniences for tests and scripts (`@/config`, `@/db`, `@/stores`, `@/schemas`, `@/content-runtime`); application
code imports those layers by file.

**Shared chart plumbing lives below the features.** Generated charts are needed by concept pages now and by quizzes,
drills and the simulator next, and features cannot share code with each other, so:

| Module | Layer | Role |
| --- | --- | --- |
| `workers/scenario-worker.ts` | platform | Worker entry: generates a scenario, transfers the bar arrays back |
| `workers/scenario-client.ts` | platform | One shared worker, LRU cache by `exampleKey`, main-thread fallback, status events |
| `components/charts/scenario-request.ts` | shared UI | The app's one entry to the client: concept pages, the lab and the simulator; forwards the worker's status into the workers store (new in v0.10.1) |
| `components/charts/use-scenario.ts` | shared UI | React hook over `scenario-request` |
| `components/charts/scenario-chart.tsx` | shared UI | Lightweight Charts pane and the annotation layer, loaded on demand through `lazy-scenario-chart.tsx` |
| `workers/import-worker.ts`, `import-client.ts`, `import-protocol.ts` | platform | The CSV import worker (v0.10.1): reads and checks a file off the main thread, keeps its rows, and returns a preview, then the checked bars (transferred) with their checksum, or a trade report's trades for the journal (v0.11.0); the same steps run in the page where workers are unavailable |
| `components/charts/equity-chart.tsx`, `trade-snapshot.ts` | shared UI | The equity curve in R or money (the debrief and the journal's analytics), and chart snapshots drawn with Canvas 2D from bars (the debrief's and the example charts' journal captures) (v0.11.0) |
| `lib/journal-capture.ts` | shared | Writes a captured journal entry with its snapshot in one transaction, for the simulator and concept features (v0.11.0) |
| `lib/playbook-examples.ts`, `components/domain/add-to-playbook.tsx` | shared | Adds an example chart or a journal trade to a playbook's draft, from concept pages, the journal and the playbook page (v0.12.0) |
| `components/domain/rule-check.tsx` | shared UI | A playbook version's rules checked against what a source knows: the journal's plan section and the simulator's ticket (v0.12.0) |
| `workers/scenario-client.ts` `generateScenarioOnce`, `components/charts/scenario-request.ts` `requestScenarioOnce` | platform, shared UI | A scenario generated without filling the LRU cache: a scan's hundreds of markets do not evict the pages' examples (v0.12.0) |
| `lib/progress-record.ts` (with `progress-log.ts` on demand), `components/domain/concept-visit.tsx` | shared | Records learning from any page: a concept view, a self-check answer, a card rating (v0.13.0) |
| `components/providers/progress-runtime.tsx`, `lib/activity-clock.ts`, `lib/progress-tracker.ts`, `lib/progress-sources.ts` | shared | Active time, and mastery, achievements and the snapshot after learning is recorded, for every feature (v0.13.0) |

## 2. Runtime topology

- **Static export** (`output: 'export'`, trailing slashes): 1,433 pages, every one prerendered; client islands hydrate.
  Query-driven routes (`?id=`, the lab player's run settings) are static shells.
- **Build-time content**: `npm run content` compiles `content/` into `src/generated/`; server components read it
  through `content-runtime/library.server.ts`. The one exception is the Learning Lab, whose player fetches its recipes
  and scenario inputs at run time from content-hashed chunks (below).
- **Browser**: the profile boot (Dexie, Zustand) on every page; the scenario worker on pages with charts; the import
  worker once a CSV file is chosen; the service worker precaches the shell (non-content routes and all JavaScript)
  and caches content pages on visit.

### Content artefacts

| File | Read by | Shipped to the browser |
| --- | --- | --- |
| `src/generated/manifest.json` (full: summaries, chunks, coverage) | build-time code via `content-runtime/catalog.ts` (static params, learn pages, sitemap) | no |
| `src/generated/nav-manifest.json` (ids, titles, families, aliases, track summaries) | client code via `content-runtime/nav-catalog.ts` (breadcrumbs, palette, backups) | yes, in every page (≈ 7 KB gzip in v0.8.1, one copy) |
| `src/generated/content/index.json`, `concepts/*.json` | `library.server.ts` at build | only what pages pass to client islands |
| `src/generated/content/qa-cache.json`, `qa-matrix.json` | the compiler and `content:qa` | no |
| `public/generated/lab/inputs.<hash>.json`, `<library>.<hash>.json` (scenario inputs and rubric; each library's recipes, chart timeframes, labs and grading blocks), listed in `index.lab.chunks` | the lab player and review via `content-runtime/chunks.ts` | yes, on demand: about 27 KB gzip for all six, precached |
| `public/generated/practice/<library>.<hash>.json`, `search.<hash>.json` (v1.0.0) | quizzes, flashcards, assessments, search, the artifact builder | yes, on demand, cached on first use |
| `public/generated/guides/<library>.<hash>.json`, `catalog.<hash>.json` (Phase 14: teaching content as artifact blocks, study guides, chart figures; the concept catalog and rubric) | the artifact builder | yes, on demand: about 520 KB gzip for all six, cached on first use (R91) |

**Runtime content chunks: first step taken (Phase 9).** The Learning Lab's chunks are the first public chunks: the
compiler writes them under content-hashed names after clearing the folder, the "up to date" check also requires them
to exist (and, since v1.0, fingerprints every folder the compiler imports from: `content/`, `scripts/content/`, all of
`src/engines/`, and `src/config/`, `src/content-runtime/`, `src/lib/` and `src/schemas/`), the service worker precaches
them (and serves any other `/generated/` file cache-first, since a hashed name never goes stale), and
`content-runtime/chunks.ts` loads each once per page and forgets a failed one so it can be retried. The rest of the decision stands for the Practice phase: a quiz builder, flashcard decks and search need
questions, cards and terms across all concepts in the browser, so the compiler should emit
`public/generated/{questions,cards,terms}/*.json` the same way and implement the blueprint's `ContentLoader` over
them, and the concept pages should take their scenario inputs from the lab's `inputs` chunk instead of their props.

## 3. State

| Store | Holds | Source of truth for | Persisted |
| --- | --- | --- | --- |
| `profile-store` | active profile, profile list, boot status | **preferences** (theme, motion, risk, chart, reminders) | profile record in Dexie |
| `ui-store` | applied theme and motion, sidebar, palette, sheets | sidebar state | `sidebarCollapsed` in `kv` |
| `settings-store` | device state: storage status (usage, persistence, backup due), install prompt, waiting update | device state only | no |
| `workers-store` | which workers are ready, tasks in flight, last worker error | worker status | no |

- **One home per fact.** Preferences live only in the profile store. The UI store applies theme and motion through a
  subscription to the profile store (boot, switch, update, rollback, other tabs), and the settings store reads the
  profile when it needs a reminder interval. Before the review the preferences were copied into three stores by hand
  in three code paths, an update did not reach the UI store, and `ui-store` and `profile-store` imported each other.
  The dependency now runs one way: `ui-store` → `profile-store`, `settings-store` → `profile-store`.
- **URL state.** Shareable view state lives in the URL. Example links carry `archetype`, `condition`, `seed` and
  `gv` (the generator version); a seed reproduces its chart only on the same
  generator version, so an older `gv` shows a notice instead of silently showing a different chart. Library filters
  and the glossary search (`q`, `family`, `class`, `intent`, `level`, `sort`) live in the URL too, through
  `lib/hooks/use-query-sync.ts`. It reads them after mount, so the static HTML stays the complete list, and writes them
  with `replaceState`, so filtering adds no history entries but the back button and shared links bring them back.
- **Island state never crosses concepts.** Concept pages share one route, but a different concept is a different
  dynamic segment, so the router remounts the page's islands: answers, example cells and filters start fresh.
- **Lab runs.** A run's settings live in its URL (`lab`, `scope`, `level`, `condition`, `rounds`, `seed`), and the
  player is remounted whenever the URL names another run. The run itself is in IndexedDB from its first answer
  (`labRuns`, schema version 2): settings, versions, and per round the market cell, response and score parts, never the
  market. The same link resumes a run left part-way; `?run=<id>` opens a saved one. An answer is saved only onto the
  run it was given on (`labRuns.saveRound` checks the round count), so two tabs cannot overwrite each other's rounds.
- **Journal.** Entries, pictures and reviews are in IndexedDB (`journalEntries`, `attachments`, `notes` with owner type
  `journal-review`); mapping profiles and custom tags in the profile's `kv` keys. The journal's filter and sort, its tab,
  the open entry and the calendar's month live in the URL (`q`, `from`, `to`, `kind`, `status`, `review`, `outcome`,
  `window`, `timing`, `stop`, `version`, `view`, `entry`, `month`…), read after mount like the library filters, so an
  insight's link opens the trades behind it. The pages read every live entry of the profile with one live query and
  filter, sort and analyse in memory with the journal engine's one matcher (R47, R50). The editor keeps its draft in React
  Hook Form and its pictures in component state until it saves; the save carries the revision it started from (R53).
- **Playbooks.** A playbook record holds its autosaved draft; versions are immutable records (`playbooks`,
  `playbookVersions`, schema version 2 unchanged). The builder holds the definition in component state and writes the
  draft a second after the last edit with the revision it holds (`PLAYBOOK_CONFLICT` when another tab moved it on),
  like the journal's editor (R62). Each version's latest scan is in the profile's `kv` (`playbook.scan.<versionId>`).
  The playbook page's version lives in the URL (`?version=`), the print view's too.
- **Simulator sessions.** A session is its header record and append-only event log (`simSessions`, `simEvents`); the
  state is the fold of the log, kept by a session controller (`features/simulator/lib/controller.ts`) outside React
  and read with `useSyncExternalStore`. The link (`?id=`) resumes a session from its snapshot and the events after it.
  A save is one transaction: the events and the header they lead to (snapshot, status, and the result with every
  trade's process score). A save that does not follow the stored log is refused: the session went on in another tab,
  so this one stops and offers to continue from there. The ticket's draft and the chart's pick target are component
  state, and belong to the market they were made on. With no profile, sessions live in the tab.
- **Progress.** The learning record (`progressEvents`) is the source; mastery records, achievements and the snapshot in
  `kv` (`progress.snapshot`) are derived from it by the tracker, and active time per day and area is in `activity`
  (schema version 3). The progress page computes its model in memory from every source with one live query; home
  and the profile read the snapshot. The progress view, period and key live in the URL (`view`, `period`, `key`).
  The activity clock is outside React, started by the progress runtime for the active profile and zone.
- **Server state.** None: everything the app knows about the user is in IndexedDB.

## 4. Routing

- The route registry (`config/routes.ts`) is the only list of paths; `href()` builds links, `matchRoute()` reads them.
- **Content decides some parents.** Concept pages share `/concepts/<id>/` across the six libraries; breadcrumbs and
  the active navigation item come from `routeChain()`, which puts each concept under its library's index
  (`LIBRARY_INDEX_ROUTES`: `/concepts/`, `/price-action/`, `/inducement/`, `/entry-models/`, `/a-plus-models/`).
- **Every page is reachable on every screen.** Below 1,024 px the sidebar is hidden, so each destination's page lists
  what the sidebar would: Learn is the hub for the libraries, the pages across them and the tracks; Practice, Trade
  Lab and Journal link their children. The Trade Lab's workspaces carry their tabs on every screen (on phones in place
  of the visible title), and its landing page, the Chart Lab, lists the tools that work today. On phones, where
  breadcrumbs are hidden too, the top bar links one level up. `tests/e2e/navigation.spec.ts` runs on the phone profile.
- **Deep links survive the first visit.** A visitor without a profile is sent to `/onboarding/?next=<path+query>`;
  after the profile is created, onboarding continues to `next` if `safeNextPath()` accepts it (a local path that
  matches a registered route, not onboarding itself), else to the dashboard.
- **Sitemap.** `app/sitemap.ts` lists every content page under `NEXT_PUBLIC_SITE_URL`; without it the sitemap is
  empty and `robots.txt` names none.
- `/favicon.ico` exists (browsers request it whatever the page links to).

**Adding a library.** Most of the wiring follows `LIBRARY_IDS` (`engines/core/taxonomy.ts`) and `LIBRARY_INDEX_ROUTES`
(`config/routes.ts`): breadcrumbs, the active navigation item, the Learn hub, the compare page's grouping, the sitemap,
the "Other libraries" links, the condition pages and the library loader's helpers. What remains by hand:

1. The taxonomy: the library id, its families and concept groups (`taxonomy.ts`), with their labels (`config/labels.ts`).
2. The index route: `ROUTES`, `LIBRARY_INDEX_ROUTES`, its route group, `ROUTE_META` (parent `learn`, in the palette),
   the navigation child under Learn, and an icon (`config/icons.ts`, `components/common/icon.tsx`).
3. The page: `app/(shell)/<library>/page.tsx` renders `LibraryPage` with `libraryCards('<library>')`.
4. A budget line for the index page in `scripts/perf/budget.ts`, and a library guide in `docs/`.

`tests/unit/libraries.test.ts` fails if a library misses its route, its place under Learn, its sitemap entry or its
cards.

## 5. Scenario engine rules

- `GENERATOR_VERSION` lives in `engines/scenario/version.ts`, so the UI can read it without loading the generator.
- A seed's output must not change without a version bump. Engine changes are checked by fingerprinting every
  existing example cell (bars on every timeframe, ground truth, QA) before and after: the zone refactor of the v0.5.1
  review and the Phase 6 additions left all 9,828 earlier cells byte-identical, the Phase 7 additions all 12,348
  cells of v0.6.0, and the Phase 8 additions all 14,868 cells of v0.7.0; Phases 9 and 10 and the v0.10.1 review's
  engine changes (a shared shuffle, formatters and session times) left all 17,388 cells identical.
- Zones carry a `role` (`array`, `range`, `consolidation`, `ote`, `equilibrium`); `arrayType` is meaningful only for
  `array`. Before, ranges and OTE bands were PD-array zones told apart by id prefixes.
- Every curated example passes QA at build time; `npm run content:qa` checks all 17,388 cells (CI runs it when
  content, the engine or the compiler change).
- **New engine behaviour is an opt-in recipe field.** Phase 6 added `idm`, `front`, `offset`, `poi`, `decoy` and recipe
  `news` this way, Phase 7 `overlap` and `entry` on a retrace, and Phase 8 recipe `htf` and `pick` on a retrace; with none of them set, the realizer takes exactly the old code path and draws the same random
  numbers, which the fingerprint proves. Each new behaviour brings its own QA check (a POI must contain the take's
  extreme; a decoy must close beyond its far edge).
- **Curated seeds prefer what the recipe teaches.** For recipes with a `poi` or a `decoy`, the compiler keeps the first
  QA-passing seed that also shows it (up to ten tries), and for an A+ model's clean example the first that grades A+;
  other recipes keep the first passing seed of four.
- **Sessions come from the profile.** The New York sessions' names, the windows the academy trades and the session
  opens are read from the session profile's windows (`sessionAt`, `inTradingWindow`, `sessionOpenMinutes` in the
  session clock); the simulator's clock, its process checks and its debrief use them, never minute literals.
- **Grading reads a scenario; it never writes one.** `engines/grading` takes a finished bundle and returns a report, so
  the A+ library added no generator behaviour beyond `htf` and `pick`. Curated grades are cached with the QA result,
  keyed on `GRADER_VERSION`, the rubric version and the model's grading block.

## 6. Performance budgets (revised)

The blueprint's 150 KB of JavaScript for content routes cannot be met while every page boots the local profile:
React and the Next.js runtime take about 130 KB on their own, and Dexie about 50 KB. The budgets below are enforced by
`npm run perf:budget` after every build (CI), counting the gzip JavaScript a modern browser loads for the page
(`noModule` polyfills excluded; chunks loaded on demand, such as the chart and the generator, excluded).

| Page | Budget | v0.5.0 | v0.5.1 |
| --- | --- | --- | --- |
| Home, Learn, glossary term | 310 KB | 301.5–302.8 KB | 294.8–296.3 KB |
| Library indexes (price action, inducement, entry models, A+ models), pre-trade checklist | 315 KB | 304.6 KB | 298.0 KB |
| Service worker precache, every file (new in v0.8.1) | 2,250 KB | — | — |
| Concept pages, comparisons | 335 KB | 319.9–324.1 KB | 316.0–320.2 KB |
| Settings › Data and storage (backup, Zod) | 370 KB | 357.5 KB | 350.8 KB |
| Learning lab home and lab guides (new in v0.9.0) | 330 KB | — | — |
| Lab player and run review (new in v0.9.0) | 345 KB | — | — |
| Simulator home, session, debrief; replay (new in v0.10.0) | 340, 345, 330, 320 KB | — | — |
| Service worker precache (raised in v0.10.0, R34) | 2,450 KB | — | — |
| Journal (list, calendar, reviews); entry editor; analytics (new in v0.11.0) | 345, 360, 345 KB | — | — |
| Journal import, daily and weekly review, print view (new in v0.11.0) | 330, 330, 330 KB | — | — |
| Service worker precache (raised in v0.11.0, R54) | 2,800 KB | — | — |
| Playbooks, builder, playbook page, print view (new in v0.12.0) | 330, 360, 350, 315 KB | — | — |
| Service worker precache (raised in v0.12.0, R69) | 3,100 KB | — | — |
| Progress, profile (new in v0.13.0) | 340, 320 KB | — | — |
| Service worker precache (raised in v0.13.0, R78) | 3,200 KB | — | — |
| Sessions library index (new in v1.0.0) | 315 KB | — | — |
| Practice, quizzes, quiz player, quiz result (new in v1.0.0) | 310, 325, 305, 300 KB | — | — |
| Flashcards, flashcard review, drills (new in v1.0.0) | 325, 305, 315 KB | — | — |
| Search, settings, Chart Lab (new in v1.0.0) | 325, 325, 330 KB | — | — |
| Track, module, lesson, module assessment (new in v1.0.0) | 310, 310, 320, 300 KB | — | — |
| Concept examples tabs; journal, entry, import, review (raised in v1.0.0, R81) | 337; 347, 362, 332, 332 KB | — | — |
| Service worker precache (raised in v1.0.0, R80) | 3,500 KB | — | — |
| Artifacts: dashboard, library, templates, builder, artifact, history, export manager (Phase 14) | 322, 331, 310, 340, 330, 317, 332 KB | — | — |
| Concept overview, examples tabs; data and storage; journal, import, review; playbook builder (raised in Phase 14, R93) | 337, 339; 372; 349, 335, 334; 362 KB | — | — |
| Service worker precache (raised in Phase 14, R92) | 3,900 KB | — | — |

v0.10.1 (the review after Phase 10): Home 298.4 KB, concept overview 324.5 KB, simulator home 327.7 KB, session
331.4 KB, debrief 313.6 KB, replay 303.9 KB; the precache 2,292 KB (323 files, with the import worker). The simulator
pages gain 0.5 to 1.6 KB (the shared formatters, the shared condition select, the importer's options; the import
worker's client and the chunking load with a file), concept pages 0.4 KB (the scenario client's one entry). Beyond
first paint, the review measured the simulator at run time: playing a session cost the main thread in proportion to
the bars on the chart until the live view got its window (R40), and an import ran its parser on the main thread until
it moved to a worker (R41); see the review, section 6.

v0.11.0 (Phase 11) adds the journal's six pages: the journal 342.3 KB (the list, the filter in the URL and the one
filter matcher; the filters panel, the calendar, the reviews tab, the detail drawer and the exports load when opened),
the entry editor 355.2 KB (React Hook Form and its first two sections; the Zod schema, the plan, psychology, review
and screenshot sections, the annotator and the Markdown preview load on demand), analytics 332.7 KB, the import wizard
328.3 KB, the review page 326.5 KB and the print view 297.0 KB. Shared pages gain 1.9 to 5.0 KB: the journal and attachment
repositories every page loads, the three new routes and their navigation, and the chunking of code the journal shares
with them (home 300.6 KB, concept overview 328.1 KB, simulator home 329.6 KB,
session 334.5 KB, debrief 318.6 KB with the capture button, replay 306.2 KB). Before the split, the journal pages
reached 405 KB (Zod with the custom tags, the editor's sections, the journal engine's barrel) and every page 306 KB
(the repository imported the engine's filter, with the instruments, the session clock and the zones); the
repository's own trade filter, Zod only for mapping profiles and on demand, and the journal engine's barrel guard
(R45, R54) brought them back. The precache grows from 2,292 KB to 2,737 KB (384 files): the six pages and their
chunks, so its budget rises to 2,800 KB (R54). At run time, with 5,000 imported trades in Chrome, the analytics page
is ready 0.95 s after navigation (1.8 s at 4× CPU throttling, longest task 0.36 s), the list 0.96 s (1.6 s, 0.37 s),
and typing in the search box makes no long task ([`journal.md`](journal.md)).

v0.12.0 (Phase 12) adds the playbooks' four pages: the list 322.4 KB, the builder 354.0 KB (the registry, the
validator and the rule editor with its searchable pickers), the playbook page 342.9 KB and the print view 304.8 KB;
the scanner (the market reading, the trade walk, the grader's measurements) and the journal figures load on demand.
Each page receives only the build-time data it shows, because a page's data is in its HTML and in two flight
payloads, and all three are precached: the templates' definitions on the list and the builder, their descriptions on
the list, and the rubric's thresholds without its factors (26 KB off the precache). The journal figures read time
through `clock.ts` instead of the market reading's module, and load on demand: 7 KB off the playbook page and the print
view (26 KB more in the precache, a copy per page). Shared pages gain 0.4 to
3.9 KB: "Add to a playbook" on example charts and in the journal's drawer (concept overview 329.4 KB, journal
342.8 KB), the plan's rule check (journal entry 357.1 KB, loaded with the plan section), and the session's playbook
loader and gate state (simulator session 338.4 KB; the gate and its rule check load only in a session traded by a
playbook). The precache grows from 2,737 KB to 3,038 KB (417 files): the four pages and the chunks they load on
demand, where Turbopack gives each page's on-demand chunk its own copy of a module it shares with another page (the
feature registry is in several), so its budget rises to 3,100 KB (R69). A draft scan in the builder was dropped (30 KB
with the reading's split): it was a second copy of the scanner, and scans are of saved versions, on the playbook page.

v0.13.0 (Phase 13) adds the progress page, 329.0 KB (the overview with the model and the engines; the other seven
views load together when the first is opened), and the profile page, 310.1 KB (it reads the tracker's snapshot). The
progress runtime mounts when the browser is idle and loads the activity clock and the tracker on demand; concept pages
carry the recorder (the writer loads with the first record). Other pages gain 0.4 to 2.5 KB: the activity and
learning repositories every page loads, and home's panel loader (home 303.5 KB, concept overview 330.6 KB, journal
343.2 KB, journal import 329.4 KB). Before the cuts every page gained 6 KB: the streak badge's rules with the zone
tables (now loaded after the page and reading days with the shell's own day key), the runtime in the shell, and the
mastery labels in `config/labels.ts` (R77). The precache grows from 3,038 KB to 3,119 KB (431 files): two pages, the
views, the tracker, the clock and the writer, with the mastery and progress engines in two copies (the tracker's and
the progress page's), so its budget rises to 3,200 KB (R78). Home and the profile first computed the whole model too,
two more copies (20 KB), until they read the snapshot.

v0.6.0 adds the inducement index to the check; every page grew by about 1.2 KB, the twenty new concepts and fifteen
terms in the navigation manifest, and all stay within budget (home 296.0 KB, concept pages 319.5–321.4 KB, data and
storage 352.0 KB). v0.7.0 adds the entry models index; the twenty models and thirteen terms add about 0.2 KB to every
page (home 296.2 KB, library indexes 299.4 KB, concept pages 319.8–321.6 KB, data and storage 352.2 KB). v0.8.0 adds the A+
index, the pre-trade checklist and an A+ examples tab to the check; the twenty models and seven terms add about 1.3 KB
to every page (home 297.5 KB, library indexes 300.8 KB, checklist 304.2 KB, concept pages 321.1–325.5 KB, data and
storage 353.5 KB). The grader loads with the scorecard, on demand; client code imports the grading types and the grade
bands by file (`engines/grading/types`, `engines/grading/bands`), because importing them through the barrel put the
whole grader on every concept tab and on the checklist (4 to 6 KB). v0.8.1 adds 0.2 to 0.8 KB (query sync, the
phone link up a level, filter chips from each library's cards) and a budget for the service worker's install: the
compressed size of every precached file, 1,875 KB in v0.8.1 (271 files). Each library adds its index page and its
payloads, about 0.25 MB raw, so the precache budget is what tells when the indexes should stop being precached.

v0.9.0 adds the lab's four pages to the check: the home 302.6 KB, a lab guide with its setup form 311.4 KB, the
player 301.2 KB and the review 300.4 KB; the lab engine, the generator and the chart load on demand. Other pages
change by −0.1 to +0.5 KB (home 298.2 KB, concept overview 324.0 KB, data and storage 354.3 KB): the navigation entry,
four routes' metadata and the lab icon. The five per-lab icons stay out of the shared icon map (`LabIcon` in the lab
feature), which every page carries; in the map they cost every page 0.6 KB. The precache is 2,065 KB (300 files): the
lab's home, player, review and chunks are in it, and the five lab guides (about 33 KB compressed each, with their
payloads) are cached on visit like other detail routes; precaching them too would have taken the install past
2,200 KB.

v0.10.0 adds the simulator's four pages: the home 326.1 KB (the setup form, sessions and data panels), a session
330.8 KB (the workspace, the execution engine and the process scoring of closed trades), the debrief 311.9 KB and the
replay page 303.4 KB; the chart, the generator and the CSV importer (with Papa Parse, 10 KB) load on demand. Other pages
are unchanged (home 298.3 KB). The precache grows from 2,065 KB to 2,275 KB (318 files): the four pages' chunks
(about 145 KB) and the importer, so its budget rises to 2,450 KB (R34).

The next reductions, in order of size: render one navigation per breakpoint instead of three in the HTML (37 KB of a
concept page's 152 KB); defer Dexie (about 50 KB) until after first paint on content pages; load the scenario inputs
(8.5 KB raw on 920 pages) once with the runtime content chunks instead of with every page.

## 7. Quality gates

| Gate | Command | Where |
| --- | --- | --- |
| Types, lint, unit and component tests | `npm run check` | CI on every push and pull request |
| Formatting | `npm run format:check` | CI |
| Build, JavaScript budgets and the precache budget | `npm run build && npm run perf:budget` | CI |
| End-to-end, desktop and phone | `npm run test:e2e` | CI (Chromium) |
| Every example cell | `npm run content:qa -- --min 1` | CI when `content/`, `src/engines/` or `scripts/content/` change |

## 8. Decisions made in the review

| # | Decision | Replaces |
| --- | --- | --- |
| R1 | Workers use a typed request/response message protocol; no RPC library (Comlink removed) | Blueprint §1 and §1.2: a worker pool called through Comlink |
| R2 | Preferences have one home (the profile); other stores derive by subscription | Blueprint §6.2 (chart and risk defaults in the settings store) and the Phase 3 copies in the UI and settings stores |
| R3 | Client code reads a lean navigation manifest; the full manifest stays at build time | One manifest imported everywhere |
| R4 | Build-time modules are guarded by lint, not by the `server-only` package, which would throw in the unit tests that read them | — |
| R5 | No feature barrels; features stay isolated; pages import feature modules by path | Phase 2 "public surface" `index.ts` files |
| R6 | Generated-chart plumbing (worker, client, hook) sits in the platform and shared UI layers | Feature-private `features/concepts/lib` |
| R7 | Example links carry the generator version | Unversioned `?seed=` links |
| R8 | Engine refactors must be fingerprint-identical, or bump `GENERATOR_VERSION` | — |
| R9 | JavaScript budgets 310/315/335/370 KB, enforced in CI | Blueprint §22.1 150 KB (unenforced) |
| R10 | Sitemap from `NEXT_PUBLIC_SITE_URL` | No sitemap |
| R11 | First visits keep their target through onboarding (`?next=`, validated) | Always to the dashboard |
| R12 | Zones carry a role; no id-prefix checks | `zone.id.startsWith('range')` and similar |
| R13 | Engine additions are opt-in recipe fields, proven by the fingerprint; the generator version moves only when existing output changes (Phase 6) | — |
| R14 | Each library's index route lives in one map, `LIBRARY_INDEX_ROUTES`, read by breadcrumbs, navigation and concept headers (Phase 6) | Price-action special cases in three places |
| R15 | An entry model's card is content: a `model:` block that the compiler requires for the entry models library and splits into data (`bundle.model`) and Markdown keys (Phase 7) | — |
| R16 | A model with a window anchors its take in it, and a unit test checks the New York time of every clean example's take (Phase 7) | — |
| R17 | Setup grading is a pure engine over finished scenario bundles, driven by a content rubric (`content/grading/rubric.yaml`) and a per-model `grading:` block; the same function grades the examples, the grading questions and the checklist (Phase 8) | — |
| R18 | Grades are versioned like examples: `GRADER_VERSION` and the rubric version key the cached grades, and a unit test regrades every clean example (Phase 8) | — |
| R19 | Every page is reachable on every screen size: the destination pages list their children, Learn is the hub for the libraries, and phones get a link one level up (v0.8.1 review) | Libraries reachable only from the desktop sidebar |
| R20 | List filters (library, glossary) live in the URL query, restored after mount and written with `replaceState` (v0.8.1 review) | Component state lost on back |
| R21 | Library wiring follows `LIBRARY_IDS` and `LIBRARY_INDEX_ROUTES` (compare groups, sitemap, Learn hub, cross links), checked by `libraries.test.ts` (v0.8.1 review) | Hand-written lists in four places |
| R22 | Client code imports the grading engine by file; lint refuses a value import of its barrel (v0.8.1 review) | Barrel imports |
| R23 | The service worker's precache has a budget (2,250 KB compressed) in `perf:budget` (v0.8.1 review) | Unbounded growth with each library |
| R24 | The Learning Lab is a pure engine (`engines/lab`) over finished scenario bundles: it builds each task from ground truth, scores a response in named parts, and chooses a run's rounds from its seed; `LAB_VERSION` is recorded on every run (Phase 9) | — |
| R25 | A concept supports a lab when its recipe allows it and at least four of its nine curated examples build the task; the compiler decides, caching the result with the example's QA entry under a hash of the lab engine's source (Phase 9) | — |
| R26 | Runtime content goes to `public/generated/` under content-hashed names, listed in the index and loaded through `content-runtime/chunks.ts`; the lab's chunks are the first (Phase 9) | Every page's content as props (§2) |
| R27 | Lab runs store market cells, not markets; the review regenerates them, and a run on an older generator says its markets may differ. Each round is also a progress event with source `lab` (Phase 9) | — |
| R28 | The chart stays one component: picking, learner marks and required prices are optional props (`onPick`, `marks`, `includePrices`), and every chart interaction has a form equivalent (Phase 9) | — |
| R29 | Schema changes add a version (`STORES_V2` spreads `STORES_V1`); a unit test opens a version 1 database and upgrades it (Phase 9) | — |
| R30 | The execution engine is a pure command layer over an event-sourced state: each command returns events that record facts (fills at their prices, closed trades with their excursions), the reducer needs no market data, and consecutive clock events coalesce; a unit test folds a log (coalesced and not) into the live state (Phase 10) | Recomputing fills on load |
| R31 | Fills walk the finest bars whatever the chart shows: a gap first, then open-low-high-close or open-high-low-close (adverse first when conservative); charts are bids, buys pay a session-dependent spread; costs are raw-spread account costs (Phase 10) | Filling on the chart's bars |
| R32 | Prop rules are generic presets checked at every bar's worst price; touching a floor closes the position at the floor and fails the session; a challenge is one market per trading day (Phase 10) | Checking rules at bar closes only |
| R33 | Process scores come from the market's ground truth (setup facts), weighted 20/15/15/15/15/10/10; checks a market cannot judge (imported data, a trade against the setup) are left out of the total, not failed (Phase 10) | Scoring by P&L |
| R34 | The precache budget rises to 2,450 KB with the simulator (Phase 10) | Leaving the simulator's pages out of the precache |
| R35 | Replay mode is the simulator's free-replay session: `/replay/` starts simulator sessions; the Chart Lab waits for the chart-engine phase (Phase 10) | A second replay player |
| R36 | Imported market data is parsed in the page by an on-demand importer and stored with the profile as 20,000-bar chunks with a checksum (Phase 10; parsing moved to a worker by R41) | Parsing in a worker (planned with the analysis worker) |
| R37 | Workspace tabs show on every screen size; the Trade Lab's landing page lists the tools that work, and Home links the Learning lab and the Simulator (v0.10.1 review) | Tabs from 768 px only |
| R38 | Sessions and lab runs are written with optimistic concurrency: a save that does not follow what is stored is refused, and the page that is behind stops (the simulator offers to continue there; the lab says the run went on). No cross-tab locks (v0.10.1 review) | Last writer wins (lab); refused saves while play went on (simulator) |
| R39 | A session save is one transaction: the events and the header they lead to (snapshot, status, result with every trade's process score) (v0.10.1 review) | Two header writes per save; scores kept in the page |
| R40 | Live charts keep the newest 2,000 bars of their timeframe, dropping the oldest 500 at a time (the only full redraw); markers are set only when they change (v0.10.1 review) | Every bar on every tick |
| R41 | CSV files are read and checked in the import worker, which keeps the rows; the page loads only the importer's options and storage helpers (v0.10.1 review, revising R36) | Parsing in the page |
| R42 | The trading sessions (names, traded windows, opens) come from the session profile through the session clock (v0.10.1 review) | Minute literals in four places |
| R43 | One house style for numbers in text: `engines/core/format.ts` for what engines write, followed by `lib/format` for the interface (R multiples "+1.50 R" with a true minus) (v0.10.1 review) | Three R and five price formatters |
| R44 | Client code imports the execution, evaluation and importers engines by file, like the grader (R22); the client rules cover features' `lib/` folders (v0.10.1 review) | — |
| R45 | The journal engine (`engines/journal`) owns the entry's domain shape, `JournalEntryData`; the database record extends it with its id, profile and record metadata. Builders (blank entry, capture, import, duplicate) live in the engine; client code imports it by file, and lint refuses its barrel (Phase 11) | The Phase 2 record as the only shape |
| R46 | Trade reports are read and parsed in the import worker with the bar importer's CSV reader; repeated header names are numbered (`Time (2)`). Mapping profiles are stored per profile in `kv`, checked with Zod loaded on demand. A duplicate is the same account, symbol, opening minute and size, or the same ticket on the account (Phase 11) | Parsing in the analysis worker (`previewJournalCsv`) |
| R47 | Journal analytics are computed in the page from the live entries, memoised by filter; `tradeAnalytics`, `previewJournalCsv` and `importMarketData` are removed from the analysis worker's contract until it exists (Phase 11) | Analytics in the analysis worker |
| R48 | Derivations run on every save. The point value (money per 1.0 of price per unit) is the one money factor: the instrument's tick value over tick size, implied by an imported trade's profit, or entered. R = net P&L ÷ initial risk, and without a point value R is read off the prices. MAE and MFE come from the simulator, or from a stored dataset that covers the trade (Phase 11) | — |
| R49 | Capture is one tap from the debrief (a trade or all) and from example charts (as an idea), deduplicated by session and trade, with a snapshot drawn with Canvas 2D from the bars; one shared writer (`lib/journal-capture.ts`). Closed simulator trades are not drafted into the journal automatically (Phase 11) | A draft for every `trade.closed` |
| R50 | One filter matcher (`engines/journal/filter.ts`) serves the list, calendar, analytics, print view and exports; the filter lives in the URL, and insights link to their trades with drill-down fields. The repository's own trade filter stays free of engine imports, which every page loads (Phase 11) | — |
| R51 | Reviews are notes (owner type `journal-review`, owner id `day:YYYY-MM-DD` or `week:YYYY-Www`) opened from templates with the liquidity questions; an entry's first review records a `reviewed` progress event from the journal (Phase 11) | A review table |
| R52 | Time zone offsets come from per-zone, per-year transition tables computed once from `Intl` (Phase 11) | `Intl` formatting per instant |
| R53 | An entry is saved in one transaction with its picture changes, under optimistic concurrency (the revision the editor loaded; `JOURNAL_CONFLICT` when it moved). Deleting an entry deletes its pictures; markup is flattened into the picture, which is re-encoded (Phase 11) | Separate writes |
| R54 | Budgets for the journal's pages; the precache budget rises to 2,800 KB; the journal's heavy parts load on demand (Phase 11) | — |
| R55 | The trader's notes are a safe Markdown subset (no HTML; links only to web pages and the app's own paths), read into the library's content tree and rendered with `ContentBlocks` (Phase 11) | — |
| R56 | One equity chart (`components/charts/equity-chart.tsx`) in R or money, for the debrief and the journal (Phase 11) | The simulator's own chart |
| R57 | The journal page's tabs are Entries, Calendar and Reviews; analytics is a page of its own, linked from the journal and from the navigation (Phase 11) | Blueprint §4: Entries, Calendar, Analytics tabs |
| R58 | One typed feature registry (v1.0.0: 33 features in 7 groups, each with its value type, operators, range and the sources that can read it) is the rule language's vocabulary; rules are `all`/`any`/`not` trees of conditions on it, evaluated three-valued, so a source that cannot read a feature leaves its conditions unknown, not failed (Phase 12) | Blueprint §18.2 predicates with a timeframe per condition |
| R59 | The market reading uses the grader's own measurements (`engines/grading/measure.ts`, extracted with every example grade unchanged) and the rubric's thresholds; a unit test checks that the reading and the grade agree factor by factor. Live readings never look past the clock (Phase 12) | A second set of detectors |
| R60 | Scans generate their markets uncached in the scenario worker and read and trade them in the page, one at a time between frames, stoppable; the `scanPlaybook` worker call is removed until the analysis worker exists. Imported datasets wait for the detection engine (Phase 12) | Scans in the analysis worker |
| R61 | A scan trades each market the playbook's own way (its entry model, stop, targets and management) on one-minute bars, the stop first when a bar reaches both, and reports a baseline (every setup traded the same way without the rules) beside its figures (Phase 12) | Matching setups without trading them |
| R62 | Versions are immutable; the draft autosaves a second after the last edit with optimistic concurrency (`PLAYBOOK_CONFLICT`), and errors block saving a version. Deleting a playbook keeps its versions for the entries linked to them. The draft lives in the builder's component state, like the journal editor's (Phase 12) | Blueprint §7: a `playbookDraft` Zustand store |
| R63 | The checklist is written from the rules, an item per top-level rule with an id that hashes it, followed by the trader's own items (Phase 12) | A checklist kept by hand |
| R64 | A version's figures come from the journal entries linked to it, by source (live, backtest, simulator; ideas left out), and from its latest scan, kept in `kv`; sources are never pooled (Phase 12) | One pooled win rate |
| R65 | Starter templates are content (`content/playbook-templates/`), compiled and validated with the library and passed to the list and the builder as build-time props (Phase 12) | — |
| R66 | A simulator session can trade by a playbook version: the ticket gates entries on its checklist (or an entry placed against the plan on purpose), the rules are read at the ticket (shown live in guided, free replay and backtest sessions), and each entry's check is kept with the session by its order id and carried into the debrief and the journal capture (Phase 12) | — |
| R67 | One shared writer adds examples (an example chart's cell, a journal trade, a scanned market) to a playbook's draft, from any feature (Phase 12) | — |
| R68 | The core label maps (conditions, classes, PD arrays, bias, pools, tiers, breaks) live in `engines/core/labels.ts`, so engines can write sentences with them; `config/labels.ts` re-exports them (Phase 12) | Label maps in `config/` only |
| R69 | Budgets for the playbook pages; each page gets only the build-time data it shows; the scanner and the journal figures load on demand; the precache budget rises to 3,100 KB (Phase 12) | — |
| R70 | Progress and mastery are pure engines (`engines/progress`, `engines/mastery`) over the structural shapes of the records; the statements' vocabulary lives in `engines/progress/statements.ts`, which the database records re-export, so the database carries nothing else of the engine (Phase 13) | Statement types in `db/records/learning.ts` |
| R71 | Active time is a table of its own, one record per profile and day with ms by area and the goal that day (`activity`, schema version 3, a tested upgrade); each write adds in a transaction (Phase 13) | Streaks from event days |
| R72 | The activity clock counts while the page is visible and its window focused, stops two minutes after the last input, books time to the route's area and the day in the profile's zone, and writes about once a minute and on hide (Phase 13) | — |
| R73 | Streaks count days with the goal met: each day keeps its own goal; one freeze per ISO week is spent automatically while a streak runs; today never breaks a streak; days before tracking began count when they have statements (Phase 13) | Any statement made a day count |
| R74 | Mastery is replayed from the whole learning record on every update (the tracker, the progress page); evidence weights by type and archetype; until the flashcard engine reports stability, retention is right answers 21 days apart (Phase 13) | Incremental updates with a daily consistency pass (§16.4) |
| R75 | Self-check answers are saved as quiz attempts (one per visit, the first answer to each question counts) with `answered` statements and question figures; concept views once a day; flashcard ratings on the practice tab as card statements (Phase 13) | Self-check answers not saved |
| R76 | Achievements are thresholds on facts computed from every source, unlocked once with their first time; the catalog is code (35 in eight categories), versioned (Phase 13) | Rules over event counts (§16.3) |
| R77 | Summary pages read a snapshot the tracker keeps in `kv`; the progress runtime mounts when the browser is idle and loads the clock and the tracker on demand; the streak badge loads its rules after the page (Phase 13) | Each page computing the model |
| R78 | Budgets for the progress and profile pages; the precache budget rises to 3,200 KB (Phase 13) | — |
| R79 | Lab rounds keep what their market held (`truth`: a classify round's class, a grade round's grades) for the confusion matrices; older rounds count by their score parts (Phase 13) | — |
| R80 | Practice content (questions, cards, their Markdown, recipes and slots per library) and the search index are runtime chunks in `public/generated/practice/`, cached by the service worker on first use and not precached; the precache budget rises to 3,500 KB for twelve new routes, the FSRS scheduler and the search engine (v1.0.0) | Precaching the 2 MB of practice content |
| R81 | Six page budgets rise by 2 KB: every page carries the navigation manifest, which grew with 34 concepts, their glossary terms and the curriculum's modules (v1.0.0) | — |
| R82 | The navigation manifest holds tracks and modules but no lessons; a lesson's breadcrumb title comes from its concept (`lesson id = concept id`) or condition (`condition-<id>`); module assessments pass their concept ids to the quiz (v1.0.0) | 187 lessons in every page |
| R83 | A sixth library, Sessions, SMT and Timeframes (`sessions`), between Inducement and Entry Models in `LIBRARY_IDS`, with a new family `smt`; its recipes use only the generator's existing vocabulary (v1.0.0) | Sessions as an Entry Models family |
| R84 | Every concept page carries a study guide built at build time from one generated example (the clean cell): the narrative, ten study examples linked to their cells, the real-market walkthrough and a risk example sized with `sizeByRisk`; no historical market data or trade is invented (v1.0.0) | Client-side generation of the guide |
| R85 | The curriculum is authored in `content/tracks/curriculum.yaml` and compiled with checks (every concept taught once, every module non-empty); concept, condition and walkthrough lessons; lesson progress in `lessonProgress` with `started` and `completed` statements (v1.0.0) | Hand-written lessons per concept |
| R86 | Quizzes use the text questions (chart recognition is the Learning Lab's and the drills'); assembly is seeded with shuffled options; an attempt stores the items exactly as shown; assessments, daily and timed quizzes pass at 70%; a timed quiz is closed with `finishQuizAttempt` (v1.0.0) | Chart questions in quizzes |
| R87 | Flashcards are scheduled by FSRS through one adapter (`engines/srs/scheduler.ts`), memory as plain numbers; the queue takes learning, due reviews, then 15 new cards a day interleaved by concept; decks by library; cram changes no schedule (v1.0.0) | SM-2 |
| R88 | Search runs MiniSearch in the page over about 660 library entries and the learner's journal entries and playbooks; no worker at this size (v1.0.0) | A search worker |
| R89 | Drills are fixed Learning Lab settings with a fresh seed, and their best score is read from lab runs; no separate drill engine (v1.0.0) | A drill player of its own |
| R90 | No placeholder remains: the placeholder components are deleted and `RelatedLinks` has its own module (v1.0.0) | — |
| R91 | Guide chunks: the compiler converts every concept's teaching content to artifact blocks, builds its study guide and a chart figure of its clean example, and writes them per library to `public/generated/guides/` with a catalog chunk (domains, prerequisites, classes, the rubric); runtime-cached, not precached. The study guide builder moves to `content-runtime/study-guide.ts`, shared by the concept pages and the chunks (Phase 14) | Generating scenarios in the browser for every guide; precaching 520 KB |
| R92 | The precache budget rises to 3,900 KB for seven routes and the generator, PDF writer, renderers and ZIP writer they load on demand, so artifacts are generated and exported offline (Phase 14) | Leaving the artifact pages out of the precache |
| R93 | Eight page budgets left within 1 KB rise by 2 KB (3 for the journal import): every page carries the artifact routes, their palette entries and five icons, 1.8 KB (Phase 14) | — |
| R94 | PDFs are written in the browser by the academy's own writer: PDF 1.7, the five standard fonts with their Adobe metrics in WinAnsi encoding (nothing embedded), vector charts, outline, contents links, Flate compression through fflate; deterministic. Other scripts are kept by the HTML export and the browser's print (Phase 14) | A PDF library (jsPDF, pdf-lib); embedding a Unicode font (hundreds of KB, shaping for Arabic) |
| R95 | IndexedDB schema 4: `artifacts` (light records with their history), `artifactRevisions` (one document per revision, the newest 25), `artifactExports` (the log with SHA-256); export files are not stored but rebuilt from their revision; artifacts are tombstoned and purged with their revisions and exports; all three in backups (Phase 14) | Storing every exported file; documents inside the artifact record |
| R96 | The preview is the HTML export's markup in a shadow root (the first twelve chapters of a long document), not an iframe: the same styles as the file, natural height and scrolling on phones, and nothing for the CSP's frame rules to block (Phase 14) | An iframe with `srcdoc`; a React renderer of every block |
| R97 | Generating saves: the builder stores every generated document as a new artifact, or as the next revision of the artifact being changed; restoring an older revision adds a revision (Phase 14) | A separate Save step |
| R98 | Sharing is the Web Share API with files where the browser supports it (Android, iOS), a download elsewhere, the HTML opened for printing, and the artifact package for other installations; there are no share links because there is no server (Phase 14) | Hosted links |

## 9. What v1.0.0 contains

| Area | v1.0.0 |
| --- | --- |
| Foundation | Next.js static export, App Router route groups (shell, workspace, focus), Zustand stores, Dexie schema 4, the event bus, the PWA with Serwist |
| Scenario engine | Seeded generation of every concept in 14 conditions and 9 archetypes with QA detectors; correlated markets, higher-timeframe history, sessions, news, structure labels |
| Libraries | 172 concept pages in six libraries (liquidity 56, price action 37, inducement 23, sessions, SMT and timeframes 14, entry models 22, A+ models 20), class and lookalike comparisons, 14 condition pages, 172 glossary terms, the pre-trade checklist |
| Study guide | Definition, institutional objective, smart money narrative, ten study examples, the real-market walkthrough and the risk example on every concept page |
| Curriculum | 10 tracks, 34 modules, 187 lessons with checkpoints, module assessments, lesson progress |
| Practice | Daily, custom, timed quizzes and assessments with review; FSRS flashcards; 10 drills; the Learning Lab's five exercises |
| Trade Lab | The Chart Lab, Replay on imported data, the simulator's six modes and its debrief |
| Journal and playbooks | The journal with capture, import, reviews and analytics; the playbook builder with versions, scans and checks |
| Progress | Mastery, statistics, streaks, achievements, the dashboard and profile, fed by every source above |
| Search and settings | Offline search of the library and personal records; preferences, backups and storage |
| Artifacts | 31 templates (19 concept and model guides, the PDF playbook, trading checklists, study notes, flashcard packs, quiz, progress, simulator and journal reports, weekly and monthly reviews, personal playbooks, learning packages) generated on the device, stored with revisions and an export log, previewed, and exported as PDF, HTML, Markdown, CSV, packages and ZIP, with sharing on phones |
