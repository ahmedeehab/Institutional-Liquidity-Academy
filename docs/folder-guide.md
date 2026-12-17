# Institutional Liquidity Academy — Phase 2 folder structure and data models

Dec 15, 2026 · @Sarah Gabr

> **The final release verification (v1.0.0)** removed twelve source files that nothing imported: the view-model `types.ts` files of `src/features/chart-lab/`, `compare/`, `concepts/`, `conditions/`, `onboarding/`, `profile/` and `settings/`, `src/components/content/types.ts`, `src/components/common/query-notice.tsx`, `src/components/domain/evidence-meter.tsx`, `src/components/ui/scroll-area.tsx` and `src/lib/invariant.ts`, and the `EvidenceMeterProps` type. It added `src/features/concepts/showcase.server.ts` (the example that shows a market condition, shared by the condition pages and lessons) and `tests/e2e/release.spec.ts`; see [`release-audit.md`](release-audit.md), section 6. Seventeen folders of the blueprint tree hold only a `.gitkeep`, by design: `content/quizzes/`, `content/drills/` and `content/assessments/` stay as validated places for hand-written definitions (each has its schema, and `tests/unit/content-map.test.ts` keeps the folders), while the release assembles quizzes from every concept's questions, defines its ten drills in `src/features/practice/lib/drills.ts` and builds each module's assessment from its lessons; `content/assets/` waits for `::diagram` images, which no lesson needs because every chart is generated; `scripts/scenarios/` and `tests/golden/` were superseded by the scenario QA matrix (`scripts/content/qa-matrix.ts`) and the scenario engine's tests; `scripts/search/` by `scripts/content/practice.ts`, which writes the search index; `src/features/chart-lab/` by the Chart Lab in `src/features/concepts/components/chart-lab.tsx`; `src/features/onboarding/` by `src/components/profile/` (the onboarding card and profile form, shared with the profile menu); `src/features/profile/` by `src/features/progress/components/profile-overview.tsx`; and the `hooks/` folders of `compare/`, `concepts/`, `conditions/` and `settings/`, whose pages render on the server or read the settings store.
>
> **Phase 14 (v1.0.0, artifacts)** added the artifact engine `src/engines/artifacts/` (`types.ts` the document model; `catalog.ts`, `catalog-text.ts` and `concept-sets.ts` the 31 templates; `settings.ts`; `text.ts`; `dates.ts`; `from-content.ts`; `figure.ts`; `charts.ts`; `palette.ts`; `pdf/` with `metrics.ts`, `encoding.ts`, `fonts.ts`, `file.ts`, `layout.ts`, `render.ts`; `render/` with `html.ts`, `svg.ts`, `markdown.ts`, `csv.ts`; `export.ts`), the guide chunks (`scripts/content/guides.ts` into `public/generated/guides/`, typed in `src/content-runtime/guide-types.ts`, loaded by `chunks.ts`), the study guide builder moved to `src/content-runtime/study-guide.ts` and `study-types.ts`, the tables `artifacts`, `artifactRevisions` and `artifactExports` (`src/db/records/artifacts.ts`, `src/db/repositories/artifacts.ts`, `STORES_V4`, schema version 4), the package schema `src/schemas/artifact.ts`, the feature `src/features/artifacts/` (`server.ts`, `types.ts`; `lib/` for sources, generation, storage, exporting, the picker's concepts and the builders in `lib/builders/`; `hooks/`; `components/` for the dashboard, library, templates, builder and its sections, preview, export panel, artifact page, history, export manager and import) and the routes under `src/app/(shell)/artifacts/`; see [`artifacts.md`](artifacts.md).
>
> **v1.0.0 (the release audit)** added the sixth library (34 concepts and recipes in `content/`, the sessions families in `src/engines/core/taxonomy.ts`, `/sessions`), the curriculum (`content/tracks/curriculum.yaml`, compiled with the practice chunks and the search index by `scripts/content/practice.ts` into `public/generated/practice/`), the study guide (`src/features/concepts/study.server.ts`, `lib/study.ts`, `components/study-guide.tsx`, `components/chart-lab.tsx`), the quiz, FSRS and search engines (`src/engines/quiz/assemble.ts`, `score.ts`; `src/engines/srs/scheduler.ts`, `queue.ts`; `src/engines/search/search.ts`), the shared practice players (`src/components/practice/`), the features `src/features/practice/` (quizzes, flashcards, drills), `src/features/learn/` (tracks, modules, lessons, checkpoints, assessments), `src/features/search/` and `src/features/settings/components/preferences-form.tsx`, and `src/lib/practice-content.ts`. The Phase 2 stubs `src/features/quiz/`, `flashcards/`, `drills/` and `dashboard/` and the placeholder components were removed; see [`release-audit.md`](release-audit.md) and [`architecture.md`](architecture.md).
>
> This guide records the tree as Phase 2 delivered it. Phase 3 filled in configuration, routes, layouts, components, stores and the database layer; see [`foundation.md`](foundation.md). Phase 4 added the Liquidity Library: authored content in `content/` (48 concepts, recipes, defaults, comparisons, glossary), the compiler in `scripts/content/` (its output goes to `src/generated/`, not `public/generated/`), the scenario engine in `src/engines/scenario/`, the chart in `src/components/charts/` and `src/chart-engine/primitives/`, and the library pages; see [`liquidity-library.md`](liquidity-library.md). Phase 5 added the Price Action Library on the same structure: 30 more concepts and recipes in `content/`, `content/comparisons/lookalikes.yaml`, the `/price-action` route, `src/features/compare/lookalikes.server.ts` and `components/lookalike-table.tsx`, and pattern QA in `src/engines/scenario/pattern-checks.ts`; see [`price-action-library.md`](price-action-library.md). The per-file list in [`data-model-index.md`](data-model-index.md) is regenerated from the current source.
>
> **Changed by the post-Phase 5 review (v0.5.1)** — see [`architecture.md`](architecture.md) and [`reviews/phase-5-review.md`](reviews/phase-5-review.md). The per-feature `index.ts` barrels, `src/lib/index.ts`, `src/lib/result.ts`, `src/lib/theme/chart-theme.ts` and `src/workers/index.ts` are gone; pages import feature modules by path. Workers talk through the typed message protocol in `src/workers/contracts.ts`, not Comlink. The scenario worker and its client moved to `src/workers/`, the `useScenario` hook to `src/components/charts/`. `comlink`, `concurrently`, `fast-check` and `remark-rehype` were removed and `@types/mdast` added. Rows below that say otherwise describe Phase 2.
>
> **Phase 6** added the Inducement Library: 20 concepts and recipes in `content/`, 19 lookalike pairs, 15 glossary terms, the `/inducement` route (`src/app/(shell)/inducement/`), the inducement families in `src/engines/core/taxonomy.ts`, `LIBRARY_INDEX_ROUTES` in `src/config/routes.ts`, and opt-in inducement fields in the scenario engine (`src/engines/scenario/realize.ts`, `recipe.ts`); see [`inducement-library.md`](inducement-library.md).
>
> **Phase 7** added Entry Models: 20 models and recipes in `content/` (each `concept.yaml` with a `model:` block), 12 lookalike pairs, 13 glossary terms, the `/entry-models` route (`src/app/(shell)/entry-models/`), the four entry model families in `src/engines/core/taxonomy.ts`, `EntryModelProfile` in `src/content-runtime/library-types.ts`, the model card (`ModelCard` in `src/features/concepts/components/concept-sections.tsx`), and opt-in `overlap` and `entry` fields on a retrace in the scenario engine (`realize.ts`, `ground-truth.ts`); see [`entry-models.md`](entry-models.md).

> **Phase 8** added A+ Trade Models: 20 models and recipes in `content/` (each `concept.yaml` with `model:` and `grading:` blocks), the house rubric in `content/grading/rubric.yaml` (schema `src/schemas/content/grading.ts`), 20 lookalike pairs, 7 glossary terms, the setup grader in `src/engines/grading/` (`types.ts`, `bands.ts`, `grade.ts`), the `/a-plus-models` route and the pre-trade checklist (`src/app/(shell)/a-plus-models/`, `src/features/grading/components/pre-trade-checklist.tsx`), the setup scorecard (`src/features/concepts/components/setup-scorecard.tsx`), the grading card (`GradingCard` in `concept-sections.tsx`), the grading question type `grade-setup`, the four A+ families in `src/engines/core/taxonomy.ts`, and opt-in recipe `htf` and retrace `pick` fields in the scenario engine (`generate.ts`, `realize.ts`); see [`a-plus-models.md`](a-plus-models.md).

> **Review after Phase 8 (v0.8.1)** — see [`reviews/phase-8-review.md`](reviews/phase-8-review.md). New: `src/lib/hooks/use-query-sync.ts` (filters in the URL), `tests/unit/libraries.test.ts` (cross-library wiring), `tests/component/library-filters.test.tsx`, `tests/e2e/navigation.spec.ts`. The Learn page (`src/app/(shell)/learn/page.tsx`) is the hub for the libraries; `LibraryPage` takes a `library` prop and links the other libraries itself; `lookalikeGroups()` lives in `src/features/compare/lookalikes.server.ts`; `libraryCards()` and `libraryLookalikeCount()` in `src/content-runtime/library.server.ts`; `GateChip` and `FactorPoints` in `src/components/domain/chips.tsx`; `windowLabels()` in `src/engines/scenario/session-clock.ts`; `curatedExample()` in `tests/helpers/library.ts`.

> **Review after Phase 10 (v0.10.1)** — see [`reviews/phase-10-review.md`](reviews/phase-10-review.md). New: the import worker (`src/workers/import-worker.ts`, `import-client.ts`, `import-protocol.ts`); `src/engines/importers/options.ts` (formats, zones and limits) and `storage.ts` (chunks and the checksum), split from `ohlcv.ts`; `src/engines/core/format.ts` (the house style for prices and R multiples in engine text) and `src/engines/core/zones.ts` (moved from `importers/zones.ts`, imported by file); `src/components/charts/scenario-request.ts` (the app's one entry to the scenario client); `src/components/domain/market-condition-select.tsx`; in the simulator, `lib/import.ts` (importing, split from `lib/datasets.ts`), `components/challenge-badge.tsx` and `components/missing-session.tsx`; `tests/unit/session-controller.test.ts` and `tests/helpers/simulator.ts`. Removed: the Phase 2 placeholder `src/features/replay/` (replay is the simulator's free-replay mode, R35). The session clock gained `sessionAt`, `inTradingWindow` and `sessionOpenMinutes`; the seeded PRNG `shuffle`; the lab's selection `inScope`.
>
> **Phase 11** added the journal: the journal engine `src/engines/journal/` (`types.ts`, `taxonomy.ts`, `derive.ts`, `excursions.ts`, `entry.ts`, `capture.ts`, `import.ts`, `samples.ts`, `filter.ts`, `review.ts`, `export.ts`), analytics and insights in `src/engines/statistics/` (`analytics.ts`, `insights.ts`), the trade-report importer `src/engines/importers/journal.ts` (run in the import worker), zone offset tables in `src/engines/core/zones.ts`, the attachments repository and the journal repository's whole-journal reads and one-transaction saves (`src/db/repositories/`), the feature `src/features/journal/` (`server.ts`, `types.ts`, `lib/` for storage, the form and its Zod schema, the URL, tags, mapping profiles, import, export, reviews and the checklist; `hooks/`; `components/` for the editor and its sections, the screenshot gallery and annotator, the Markdown notes, the list, filters, calendar, reviews, drawer, tags dialog, import wizard, analytics and print view), the pages `/journal/`, `/journal/entry/`, `/journal/analytics/`, `/journal/import/`, `/journal/review/` (`src/app/(shell)/journal/`) and `/journal/print/` (`src/app/(focus)/journal/print/`), the shared `src/components/charts/equity-chart.tsx` (moved from the simulator) and `trade-snapshot.ts`, `src/lib/markdown.ts`, `src/lib/images.ts`, `src/lib/journal-capture.ts`, and the capture code in the simulator (`lib/journal.ts`, `hooks/use-debrief-journal.ts`) and concept features (`lib/journal-idea.ts`, `components/journal-idea-button.tsx`); see [`journal.md`](journal.md).
>
> **Phase 12** added playbooks: the playbook engine `src/engines/playbook/` (`types.ts` rewritten; `registry.ts`, `tree.ts`, `evaluate.ts`, `describe.ts`, `validate.ts`, `checklist.ts`, `definition.ts`, `exchange.ts`, `clock.ts`, `reading.ts`, `trade.ts`, `scan.ts`, `journal.ts`), the grader's measurements shared with it (`src/engines/grading/measure.ts`), the core label maps moved to `src/engines/core/labels.ts`, six templates in `content/playbook-templates/` compiled by `scripts/content/playbooks.ts`, the export schema `src/schemas/playbook.ts`, the playbook repository rewritten (drafts, immutable versions, conflicts, duplicate, import), the feature `src/features/playbooks/` (`server.ts`, `types.ts`, `lib/` for storage, the JSON exchange, the scan loop and stored scans; `hooks/`; `components/` for the list, the builder and its sections and panels, the rule tree editor, the playbook page, the scan panel, the document and statistics shared with the print view), the pages `/playbooks/`, `/playbooks/edit/`, `/playbooks/view/` (`src/app/(shell)/playbooks/`) and `/playbooks/print/` (`src/app/(focus)/playbooks/print/`), the shared `src/components/domain/rule-check.tsx` and `add-to-playbook.tsx`, `src/lib/playbook-examples.ts` and `src/lib/stable-keys.ts`, and the playbook parts of the journal (the plan's rule check, version labels) and the simulator (`lib/playbook.ts`, `lib/gate.ts`, `hooks/use-session-playbook.ts`, `components/playbook-gate.tsx`); see [`playbooks.md`](playbooks.md).
>
> **Phase 10** added the simulator: the execution engine (`src/engines/execution/`: `instrument.ts`, `presets.ts`, `market.ts`, `orders.ts`, `state.ts`, `rules.ts`, `session.ts`, `select.ts`), process scoring and the debrief (`src/engines/evaluation/`: `setup.ts`, `process.ts`, `debrief.ts`), statistics (`src/engines/statistics/summary.ts`), the CSV bar importer (`src/engines/importers/ohlcv.ts`, `zones.ts`), the feature `src/features/simulator/` (`lib/` for the session controller, storage, markets, setup, ticket, chart marks, data import and debrief; `hooks/`; `components/` for the workspace, ticket, position, account, log, clock, overlays, setup, sessions, data, debrief, trade review and replay), the pages `/simulator/`, `/simulator/session/`, `/simulator/debrief/` and `/replay/`, `update` and `remove` on the simulator repository, and live views, fill markers and a time offset on `ScenarioChart`; see [`simulator.md`](simulator.md).
>
> **Phase 9** added the Interactive Learning Lab: the lab engine in `src/engines/lab/` (`types.ts`, `select.ts` for the recipe rules and round choice, `tasks.ts` for the tasks built from ground truth, `score.ts`), the five labs and three levels in `content/lab/labs.yaml` (schema `src/schemas/content/lab.ts`), the compiler stage `scripts/content/lab.ts` and its runtime chunks in `public/generated/lab/` (loaded by `src/content-runtime/chunks.ts`; their types in `library-types.ts`), the `labRuns` table (`src/db/records/lab.ts`, `src/db/repositories/lab.ts`, `STORES_V2` in `src/db/stores.ts`, schema version 2), the routes `/lab/`, `/lab/[lab]/` (`src/app/(shell)/lab/`), `/lab/play/` and `/lab/run/` (`src/app/(focus)/lab/`), the feature `src/features/lab/` (`server.ts`, `types.ts`, `lib/` for settings, rounds, formatting and storage, `hooks/` for the chunks, rounds and replays, and `components/` for the player, the five rounds, the setup form, the history, the review and the cards), and `onPick`, `marks` and `includePrices` on `ScenarioChart`; see [`learning-lab.md`](learning-lab.md).

## Summary

Phase 2 turns the approved blueprint into a real repository skeleton: every folder exists, and the complete type layer is written in TypeScript and compiles under strict mode. No pages, components or engine logic are implemented yet.

The package contains:

- Every folder of the blueprint tree, with a `.gitkeep` where Phase 2 had no code yet. Later phases filled most of them; the ones still empty in v1.0.0 are listed, with where their work is done, in the first note above.
- Type files for every engine, the chart engine, persistence, workers, stores, features, config and the content runtime.
- The Dexie declaration for all 28 IndexedDB tables.
- Zod schemas for every authored content file, the backup format, CSV mappings and chart deep links. Each schema is checked at compile time against its interface, so validators and types cannot drift apart.
- `package.json` with pinned versions, `tsconfig.json`, a Vitest config and 17 unit tests.

### Changes from the approved blueprint

| Change | Why |
| --- | --- |
| Added `src/engines/content/` | Content models (concept, lesson, question, card) are used by engines, the content runtime and features, so they belong in the pure layer |
| Added `src/engines/quiz/` | Question assembly and scoring are pure logic; the blueprint named a Quiz Engine but gave it no engine folder |
| Added `src/engines/importers/` | CSV mapping types are needed by the analysis worker, which cannot import from features |
| Rulebook types live in `src/engines/core/rulebook.ts` | Detection, classification, scenario QA and evidence all read the same rulebook |
| Added `src/schemas/` | Runtime validation for data crossing a trust boundary: authored content, backups, CSV mappings, URLs |
| Added `content/archetypes/` | The 9 archetype modifiers from §8 needed a home |
| Added `content/quizzes/` and `content/drills/` | Named quizzes and timed drills are referenced by modules, lessons and unlock rules, so each needs a validated home |
| Added `docs/` and `scripts/docs/` | This folder guide and a data model index that is regenerated from the source, so it cannot go stale |
| Timeframe ids are `MN1, W1, D1, H4, H1, M15, M5, M1` | Avoids "1M" meaning both one minute and one month; display labels stay as in the spec |
| Next.js, Serwist, Tailwind, shadcn/ui, ESLint and Playwright configs move to Phase 3 | Phase 3 can verify them with `npm run dev`; Phase 2 ships only what the type layer needs |
| ESLint packages left out until Phase 3 | `eslint-config-next` 15.5.29 supports only ESLint 9, which npm now marks deprecated |
| `ts-fsrs` pinned to 5.x | 6.x requires Node 24; the project targets Node 22.12 or newer |
| Added `fake-indexeddb` as a dev dependency | Lets tests open and query the real Dexie schema in Node |

The layering rule gains one line: `src/schemas` may import engine types and Zod, and nothing in `src/engines` imports `src/schemas`.

One decision is needed before Phase 3: whether to stay on Next.js 15, whose security releases end on 31 January 2027, or start on 16.5. Details are under [Verification](#verification).

## Root files and configuration

The root holds only what the type layer needs to install, compile and test. Framework configuration arrives in Phase 3, when `npm run dev` can prove it works.

| File | Purpose | Dependencies |
| --- | --- | --- |
| `package.json` | Name, version 0.2.0, Node 22.12 or newer, scripts, and the full dependency set pinned now so Phase 3 adds no new resolutions | npm |
| `package-lock.json` | The exact installed tree; `npm ci` reproduces it | npm |
| `tsconfig.json` | Strict compiler settings: ES2022, bundler resolution, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `@/*` mapped to `src/*`, Next.js plugin entry | TypeScript 5.9 |
| `vitest.config.mts` | Test runner: `@` alias, `tests/unit/**/*.test.ts`, Node environment | Vitest, Vite |
| `.nvmrc` | Node 22 for nvm and fnm | — |
| `.gitignore` | Dependencies, Next.js output, generated content, service worker output, build info, test reports, env files | — |
| `README.md` | What this phase contains, the check commands, where things live | — |

### Scripts

| Script | Runs | Purpose |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` | Compiles every file in strict mode, including the 43 schema-to-interface checks |
| `npm test` | `vitest run` | 17 unit tests: vocabulary counts, schema parsing, the content folder map, the IndexedDB schema |
| `npm run check` | Both of the above | The gate every later phase must pass |
| `npm run docs:models` | `tsx scripts/docs/model-index.ts` | Regenerates `docs/data-model-index.md` from the source |

### Dependencies

| Package | Version | Used in |
| --- | --- | --- |
| `next` | 15.5.29, exact | App Router with static export (Phase 3); see Verification |
| `react`, `react-dom` | ^19.3.1 | UI |
| `zod` | ^4.6.7 | `src/schemas` |
| `dexie`, `dexie-react-hooks` | ^4.4.7, ^4.4.0 | `src/db`, live queries in features |
| `zustand`, `immer` | ^5.1.0, ^11.2.14 | `src/stores` and feature stores |
| `lightweight-charts` | ^5.4.0 | `src/chart-engine` only |
| `motion` | ^15.0.2 | Animation, imported from `motion/react` |
| `ts-fsrs` | ^5.4.2 | Behind the SRS scheduler adapter |
| `minisearch` | ^7.2.0 | Search worker and index build |
| `comlink` | ^4.4.2 | Calls into Web Workers |
| `papaparse` | ^5.7.2 | Journal and market-data CSV import |
| `fflate` | ^0.8.4 | Backup archives |
| `date-fns`, `@date-fns/tz` | ^4.4.0, ^1.5.0 | Session clocks in New York time |
| `react-hook-form`, `@hookform/resolvers` | ^7.93.0, ^7.0.17 | Journal, playbook and settings forms, validated by the same Zod schemas |
| `@tanstack/react-virtual` | ^3.15.0 | Long lists: journal, glossary, search |

Development dependencies: TypeScript \~5.9.3; Vitest ^5.1.2 with Vite ^8.4.3, fake-indexeddb ^6.2.9, fast-check ^4.11.0 and Testing Library; Playwright ^1.66.0; Tailwind CSS ^4.3.5 with `@tailwindcss/postcss`; Serwist ^9.6.0 (`serwist`, `@serwist/next`, `@serwist/cli`) with esbuild; unified, remark-parse, remark-gfm, remark-directive, remark-rehype and yaml for the content compiler; tsx, concurrently and Prettier.

### Added in Phase 3

`next.config.ts` (static export, Serwist), `postcss.config.mjs`, `components.json` (shadcn/ui), `eslint.config.mjs`, `playwright.config.ts`, `.prettierrc`, and the `dev`, `build`, `lint` and content build scripts listed in the blueprint appendix.

## content/

Authored data only: YAML and Markdown, no code. Every file is validated by a schema in `src/schemas/content`, and the content compiler will fail the build when a published concept is missing a required cell. Each folder holds a `.gitkeep` now; the content itself is written in a later phase.

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `content/` | Root of all authored content | `README.md`: the path, schema and interface for every file type | — |
| `rulebook/` | Versioned house definitions: swing parameters, sweep, grab, reclaim and breakout rules, liquidity score weights, condition thresholds | `rulebook.v<N>.yaml` | `RulebookSchema` → `Rulebook` |
| `domains/` | The 13 learning domains | `<domain>.yaml` | `DomainSchema` → `Domain` |
| `concepts/` | One folder per concept, including the 48 framework concepts | `<id>/concept.yaml`, `body.md`, `conditions.yaml` (all 14 conditions), `examples.yaml` (all 9 archetypes), `questions.yaml`, `flashcards.yaml` | `ConceptFileSchema`, `ConceptBodySchema`, `ConceptConditionsFileSchema`, `ConceptExamplesFileSchema`, `QuestionsFileSchema`, `FlashcardsFileSchema` |
| `recipes/` | Scenario recipes: regime script, engineered events, news, constraints | `<recipe>.yaml` | `ScenarioRecipeSchema` → `ScenarioRecipe` |
| `conditions/` | The 14 market conditions and their generator overlays | `<condition>.yaml` | `MarketConditionDefinitionSchema` |
| `archetypes/` | The 9 example archetypes and their modifiers | `<archetype>.yaml` | `ArchetypeDefinitionSchema` |
| `comparisons/` | Base comparison matrix: 6 pairs × 10 dimensions | `base-matrix.yaml` | `ComparisonMatrixFileSchema` |
| `tracks/` | The 10 curriculum tracks, their modules and lessons | `<track>/track.yaml`, `<track>/<module>/module.yaml`, `<track>/<module>/<lesson>.md` | `TrackSchema`, `ModuleSchema`, `LessonFrontMatterSchema`; lesson directives through `DIRECTIVE_ATTRIBUTE_SCHEMAS` |
| `glossary/` | Terms, aliases and related concepts | `terms.yaml` | `GlossaryFileSchema` |
| `playbook-templates/` | Starter playbooks a user can copy | `<template>.yaml` | `PlaybookTemplateSchema` |
| `quizzes/` | Named quizzes referenced by modules, lessons and unlock rules | `<quiz>.yaml` | `QuizDefinitionSchema` |
| `drills/` | Timed chart-recognition drills built from question templates | `<drill>.yaml` | `DrillDefinitionSchema` |
| `assessments/` | Placement test, track exams and module exams | `<assessment>.yaml` | `AssessmentDefinitionSchema` |
| `assets/` | SVG diagrams and images used by `::diagram` | `*.svg`, `*.webp` | None; the compiler checks that referenced files exist |

`src/schemas/content/index.ts` holds the glob-to-schema map (`CONTENT_FILE_SCHEMAS` and `MARKDOWN_PART_SCHEMAS`). A unit test fails if a content folder has no schema or a schema glob has no folder.

## public/, scripts/, docs/ and tests/

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `public/` | Static files served unchanged | Subfolders only | — |
| `public/icons/` | PWA icons (192, 512, maskable) and the Apple touch icon | `.gitkeep` | Generated by `scripts/pwa` in Phase 3 |
| `public/fonts/` | Self-hosted fonts, so the app renders offline without a font CDN | `.gitkeep` | — |
| `public/generated/` | Compiled content: manifest, chunks and search index. Build output, not committed | `.gitkeep` | Written by `scripts/content` and `scripts/search`; read by `src/content-runtime` |
| `scripts/` | Node build scripts, run with tsx | Subfolders only | tsx |
| `scripts/content/` | Content compiler: validate every file, compile Markdown to block trees, write chunks, manifest and coverage report | `.gitkeep` | `src/schemas`, unified and remark, yaml |
| `scripts/scenarios/` | Golden scenario generation and QA against ground truth | `.gitkeep` | Scenario and detection engines |
| `scripts/search/` | Builds the search index from compiled content | `.gitkeep` | MiniSearch, `src/engines/search` |
| `scripts/pwa/` | Icon generation and precache checks for the Serwist build | `.gitkeep` | Serwist |
| `scripts/docs/` | Writes `docs/data-model-index.md` from the source | `model-index.ts` | tsx, Node `fs` |
| `docs/` | Project documentation | `folder-guide.md` (this doc as Markdown), `data-model-index.md` | — |
| `tests/` | Tests that live outside `src` | Subfolders only | Vitest, Playwright |
| `tests/unit/` | Node tests for vocabularies, schemas, the content map and the database | `taxonomy.test.ts`, `schemas.test.ts`, `content-map.test.ts`, `database.test.ts` | Vitest, fake-indexeddb |
| `tests/golden/` | Seed-to-ground-truth fixtures that catch generator regressions | `.gitkeep` | Scenario engine |
| `tests/component/` | React component tests | `.gitkeep` | Testing Library (Phase 3) |
| `tests/e2e/` | Browser flows: navigation, offline use, install, backup round trip | `.gitkeep` | Playwright (Phase 3) |

## src/engines/

The framework-free domain layer. An import scan confirms that nothing here imports React, the DOM, Dexie, Zod or any npm package, so every engine can run unchanged in a Web Worker, on the main thread or in Node tests. Each folder holds its types now; the logic lands beside them in later phases. Every folder has an `index.ts` that re-exports its types.

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `core/` | Shared vocabulary: branded ids, UTC time, units, timeframes, bars, sessions, the spec's taxonomies (48 concepts, 14 conditions, 9 archetypes, 13 domains), annotations, drawings, the rulebook, `Result` and the seeded PRNG | `ids.ts`, `time.ts`, `units.ts`, `timeframes.ts`, `market.ts`, `sessions.ts`, `taxonomy.ts`, `annotations.ts`, `drawings.ts`, `rulebook.ts`, `primitives.ts`; v0.10.1: `format.ts` (prices and R multiples in engine text), `zones.ts` (IANA zones, imported by file) | None |
| `scenario/` | Seeded generator contracts: recipe, condition overlay, archetype modifier, generation request and progress, the bundle with ground truth, narrative and QA report | `recipe.ts`, `bundle.ts`, `generator.ts` | core |
| `detection/` | Swings, pools, PD arrays, structure breaks and displacement, each stamped with when it formed and when it was confirmed | `types.ts` | core |
| `classification/` | Sweep, grab, reclaim, breakout and hybrid classification; sequence patterns; model recognition | `types.ts` | core |
| `comparison/` | Comparison matrix cells and counterfactual twins with their separating signals | `types.ts` | core, scenario |
| `conditions/` | Market condition features and labels per window | `types.ts` | core |
| `mtf/` | Resampling, forming candles, timeframe relationships, confluence | `types.ts` | core |
| `statistics/` | Trade samples, summaries, breakdowns, equity curve, calendar, insights | `types.ts`; `summary.ts` (Phase 10: Wilson intervals, summaries, the equity curve, distributions, histograms) | core |
| `evidence/` | Probability and reliability from observations: Wilson intervals, minimum sample size, strata | `types.ts` | core, statistics |
| `execution/` | Simulator orders, fills, positions, accounts, fill models, prop-firm rules, the event log and snapshots | `types.ts`, `events.ts`; Phase 10: `instrument.ts`, `presets.ts`, `market.ts`, `orders.ts`, `state.ts`, `rules.ts`, `session.ts`, `select.ts` | core, scenario, lab |
| `evaluation/` | Process score, outcome quadrant, mistake tags, key moments, debrief | `types.ts`; Phase 10: `setup.ts`, `process.ts`, `debrief.ts` | core, execution, scenario, statistics |
| `srs/` | FSRS memory state, deck settings, review queue and session plan, scheduler adapter | `types.ts` | core; `ts-fsrs` only inside the adapter |
| `mastery/` | Knowledge tracing with breadth gates (Phase 13): parameters per evidence type and archetype weights, statements as evidence, the replay of a concept and its levels, the domain radar, the competency matrix and weak spots | `types.ts`, `config.ts`, `evidence.ts`, `model.ts`, `analysis.ts` | core, progress (statement types) |
| `progress/` | Progress tracking (Phase 13): the statements' vocabulary, calendar days and ISO weeks, goals and streaks, day, week and month totals, statistics for quizzes, recognition, the simulator and the journal, learning progress by library, the facts, the achievement catalog and the snapshot | `statements.ts`, `types.ts`, `inputs.ts`, `calendar.ts`, `dates.ts`, `activity.ts`, `periods.ts`, `practice.ts`, `recognition.ts`, `simulator.ts`, `journal.ts`, `learning.ts`, `facts.ts`, `achievements.ts`, `snapshot.ts` | core, mastery, lab, grading (types), journal, statistics |
| `paths/` | Unlock rules, path graph and node states, progress snapshot, recommendations, placement, custom paths | `types.ts` | core, mastery |
| `playbook/` | The feature registry, rule trees and their three-valued evaluation, validation, the checklist, descriptions, exchange, the market reading, the trade walk, scans and the journal's figures (Phase 12) | `types.ts`, `registry.ts`, `tree.ts`, `evaluate.ts`, `describe.ts`, `validate.ts`, `checklist.ts`, `definition.ts`, `exchange.ts`, `clock.ts`, `reading.ts`, `trade.ts`, `scan.ts`, `journal.ts` | core, grading, execution, evaluation, journal, scenario, statistics |
| `search/` | Search documents, facets, queries, hits, synonyms, index config | `types.ts` | core |
| `quiz/` | Question instances, responses, scorers, assembled quizzes, results, adaptive selection | `types.ts` | core, content |
| `importers/` | CSV dialects and column mappings for journal and OHLCV imports, previews, row errors | `types.ts`; Phase 10: `ohlcv.ts` (the bar parser, with `papaparse`); v0.10.1: `options.ts`, `storage.ts` (zones moved to `core/zones.ts`) | core, scenario (bars) |
| `content/` | Content models: concept, curriculum, compiled blocks, questions and quizzes, flashcards, reference data | `concept.ts`, `curriculum.ts`, `blocks.ts`, `questions.ts`, `flashcards.ts`, `reference.ts` | core, scenario, comparison, evidence, paths, playbook, srs |
| `artifacts/` | Artifacts (Phase 14): the document model, the 31 templates and their settings, the content converter and chart figures, chart geometry, the PDF writer, HTML, Markdown and CSV renderers, exports, packages and ZIP | `types.ts`, `catalog.ts`, `catalog-text.ts`, `concept-sets.ts`, `settings.ts`, `text.ts`, `dates.ts`, `from-content.ts`, `figure.ts`, `charts.ts`, `palette.ts`, `export.ts`, `pdf/`, `render/` | core, content, scenario (types), progress (calendar); `fflate` |

The engines depend on each other without cycles. From the bottom up: `core`, then the single-purpose engines, then `evidence`, `paths`, `playbook` and `comparison`, then `content`, and `quiz` at the top.

## src/chart-engine/

The adapter between the engines and TradingView Lightweight Charts 5.4. Together with the chart components that wrap it, this is the only code allowed to import the library. The controllers are written in Phase 3; these interfaces fix what they must do. The TradingView attribution logo is on by default (`attributionLogo: true`), as the library's licence requires.

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `chart-engine/` | Barrel export | `index.ts` | All subfolders |
| `core/` | Chart context decoded from the URL, theme, price formatting, UTC time adapter, panes, the `ChartController` interface and its events | `types.ts` | engines/core, lightweight-charts |
| `feeds/` | Bar feeds for scenarios, imported datasets and replay windows | `types.ts` (`DataFeed`, `FeedDescriptor`, `BarWindowRequest`) | chart-engine/core, engines/core |
| `primitives/` | Overlays drawn through series and pane primitives: zones, levels, markers, paths, bands | `types.ts` (`OverlayPrimitive`, `PrimitiveFactory`) | engines/core, lightweight-charts |
| `layers/` | Overlay layers with their toggles, order and level of detail | `types.ts` (`LayerConfig`, `LayerRegistry`) | engines/core |
| `drawing/` | User drawing tools, snapping, interaction modes, change events | `types.ts` (`DrawingController`, `DrawingSession`) | engines/core |
| `replay/` | Replay cursor, speeds from 1× to 25×, bookmarks, event ticks, frames | `types.ts` (`ReplayController`, `ReplayFrame`) | engines/core, engines/mtf |
| `sync/` | Crosshair and time sync across panes and timeframes | `types.ts` (`SyncGroup`, `SyncController`) | chart-engine/core, engines/core |
| `a11y/` | Text descriptions of the chart for screen readers | `types.ts` (`ChartDescription`, `Describer`) | engines/core |

## src/db/, src/schemas/ and the runtime folders

Persistence, validation and the plumbing between engines and features. Dexie owns durable data; Zustand stores hold only UI and session state.

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `db/` | IndexedDB through Dexie: database name, schema version 1, index strings for all 28 tables, the typed `IlaDatabase` class | `schema.ts`, `index.ts` | dexie, db/records |
| `db/records/` | One record type per table, grouped by area: profile and settings, learning, practice, journal, playbooks, simulator, charts, market data, caches, notes and bookmarks, (Phase 9) lab runs and (Phase 13) active time per day. Also the table map and the list of backed-up tables (28 since Phase 13) | `base.ts`, `profile.ts`, `learning.ts`, `practice.ts`, `journal.ts`, `playbooks.ts`, `simulator.ts`, `charts.ts`, `market-data.ts`, `caches.ts`, `personal.ts`, `index.ts` | Engines: core, content, execution, mastery, paths, playbook, quiz, srs, statistics |
| `db/repositories/` | Repository interfaces: paging, CRUD and one repository per area | `types.ts` | db/records, engines |
| `db/backup/` | Backup format: manifest, import modes, issues, report, progress | `types.ts` | db/records, engines/core |
| `db/migrations/` | Future schema upgrades, one file per version | `.gitkeep` | Dexie |
| `schemas/` | Zod schemas for every trust boundary, each checked at compile time against its interface: primitives, backups, CSV mappings, chart deep links | `assert.ts`, `primitives.ts`, `backup.ts`, `csv-mapping.ts`, `chart-context.ts`, `index.ts` | zod, engines, db, chart-engine/core |
| `schemas/content/` | Schemas for every authored file and directive, plus the glob map the compiler uses | `rulebook.ts`, `scenario.ts`, `shared.ts`, `concept.ts`, `curriculum.ts`, `questions.ts`, `flashcards.ts`, `reference.ts`, `directives.ts`, `index.ts` | zod, schemas, engines |
| `content-runtime/` | Manifest, chunk and loader contracts; compiler diagnostics and the coverage report | `types.ts`, `index.ts` | Engines: core, content, paths, scenario |
| `workers/` | Worker names and the typed request/response messages of the scenario, analysis and search workers. Since v0.5.1 also the scenario worker entry and its client (`scenario-worker.ts`, `scenario-client.ts`); since v0.10.1 the CSV import worker (`import-worker.ts`, `import-client.ts`, `import-protocol.ts`) | `contracts.ts` | Engines |
| `stores/` | Global Zustand store contracts: UI, profile, settings, workers. Feature stores live in each feature | `types.ts`, `index.ts` | db/records, engines/core, lib, workers |
| `lib/` | App event bus (lesson completed, card reviewed, trade closed and the rest), storage status, diagnostics, URL codec | `events.ts`, `types.ts` | Engines: core, srs |
| `config/` | Route registry (43 routes, their layout groups and query parameters), navigation, shortcuts, feature flags, app config | `routes.ts`, `types.ts`, `index.ts` | engines/core |
| `generated/` | Typed output of the content build, such as the id lists static routes are built from. Not committed | `.gitkeep` | scripts/content |

## src/app/, src/features/ and src/components/

No pages are written in this phase. `src/app` has the full route tree as folders, `src/features` has the state and view-model contracts each page will use, and `src/components` has the shared prop types.

### src/app/

Three layout groups match the blueprint's navigation: `(shell)` has the sidebar on desktop and bottom navigation on phones, `(workspace)` is the full-bleed chart layout, and `(focus)` is the distraction-free player. Route folders hold a `.gitkeep` now and get one thin `page.tsx` each in Phase 3. Folders that are only path segments, such as `(focus)/learn/[track]/[module]/`, never hold a page.

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `app/` | Root of the App Router | `README.md`; Phase 3 adds `layout.tsx`, `globals.css`, `manifest.ts`, `sw.ts`, `error.tsx`, `not-found.tsx` | Next.js |
| `(shell)/` | Shell layout; the dashboard at `/` | Subfolders; Phase 3 adds `layout.tsx`, `page.tsx` | components/layout, features/dashboard |
| `(shell)/learn/`, `[track]/`, `[module]/` | Track list, track map, module overview | `.gitkeep` | features/learn |
| `(shell)/concepts/`, `[concept]/`, `[tab]/` | Concept library and the seven concept tabs | `.gitkeep` | features/concepts |
| `(shell)/compare/`, `[pair]/` | Comparison hub and the six pairs | `.gitkeep` | features/compare |
| `(shell)/conditions/`, `[condition]/` | The 14 market conditions | `.gitkeep` | features/conditions |
| `(shell)/glossary/`, `[term]/` | Glossary and term pages | `.gitkeep` | content-runtime |
| `(shell)/practice/` with `quizzes/`, `flashcards/`, `drills/` | Practice hub and its three sections | `.gitkeep` | features/quiz, flashcards, drills |
| `(shell)/simulator/` | Simulator hub: modes, sessions, imported data, how fills and rules work | `page.tsx` (Phase 10) | features/simulator |
| `(shell)/journal/` with `entry/`, `analytics/` | Journal list, entry editor (`?id=`), analytics | `.gitkeep` | features/journal |
| `(shell)/playbooks/` with `edit/`, `view/`; `(focus)/playbooks/print/` | Playbook list, builder (`?id=`), playbook page (`?id=&version=`), print view (Phase 12) | `page.tsx` | features/playbooks |
| `(shell)/progress/`, `search/`, `profile/` | Progress dashboard and views (`?view=`, since Phase 13), search (`?q=`), the profile and its achievements (Phase 13) | `page.tsx` | features/progress, search |
| `(shell)/settings/` with `data/` | Settings, and data management: backup, import, storage | `.gitkeep` | features/settings |
| `(shell)/about/`, `disclaimer/` | About page and risk disclaimer | `.gitkeep` | — |
| `(workspace)/` | Chart layout | Subfolders; Phase 3 adds `layout.tsx` | chart-engine |
| `(workspace)/chart/`, `replay/` | Chart Lab (placeholder) and replay (Phase 10: starts simulator sessions) | `page.tsx` | features/chart-lab, simulator |
| `(workspace)/simulator/session/`, `debrief/` | Live simulator session and debrief (`?id=`) | `page.tsx` (Phase 10) | features/simulator |
| `(focus)/` | Player layout | Subfolders; Phase 3 adds `layout.tsx` | components/layout |
| `(focus)/onboarding/` | First-run setup and placement | `.gitkeep` | features/onboarding |
| `(focus)/learn/[track]/[module]/[lesson]/`, `assessment/` | Lesson player and module assessment | `.gitkeep` | features/learn, quiz |
| `(focus)/practice/quizzes/play/`, `result/` | Quiz player (`?id=`) and result (`?attempt=`) | `.gitkeep` | features/quiz |
| `(focus)/practice/flashcards/review/` | Review session (`?deck=`) | `.gitkeep` | features/flashcards |
| `(focus)/practice/drills/play/` | Drill player (`?id=`) | `.gitkeep` | features/drills |
| `offline/` | Offline fallback page | `.gitkeep` | Serwist |

### src/features/

All 18 feature folders share one shape: `types.ts` (state, actions and view models) and `components/` and `hooks/` folders for Phase 3. (Phase 2 also gave each an `index.ts` barrel; the v0.5.1 review removed them, since features may not import each other.) Features may import engines, the chart engine, db, stores, lib, config and components, but not each other; they talk through the event bus and stores.

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `dashboard/` | Home: continue learning, due reviews, journal snapshot | `types.ts`: `DashboardViewModel`, `ContinueLearningCard`, `JournalSnapshot` | Engines: core, paths |
| `onboarding/` | First-run steps and the draft profile | `types.ts`: `OnboardingState`, `OnboardingDraft`, `ONBOARDING_STEPS` | db/records, engines/core |
| `learn/` | Track map, module overview, lesson player, checkpoints | `types.ts`: `TrackMapViewModel`, `LessonPlayerState`, `CheckpointState` | Engines: content, paths |
| `concepts/` | Concept library, concept page, example gallery | `types.ts`: `ConceptPageViewModel`, `ConceptLibraryFilters`, `ExampleGalleryFilters` | config; engines: content, evidence, mastery |
| `compare/` | Pair comparison and twin playback | `types.ts`: `ComparePageViewModel`, `ComparePageState` | engines/comparison |
| `conditions/` | Condition pages with each concept's behaviour | `types.ts`: `ConditionPageViewModel`, `ConditionConceptRow` | engines/content |
| `chart-lab/` | Chart workspace: panes, side panel, overlays | `types.ts`: `ChartWorkspaceState`, `PaneState`, `SIDE_PANEL_TABS` | chart-engine, db/records |
| `simulator/` | The simulator (Phase 10), which is also replay (R35; the Phase 2 `replay/` placeholder was removed in v0.10.1): session controller, storage, markets, setup, ticket, chart marks, the data list and importing, debrief loading; the workspace, ticket, position, account, log, setup, sessions, data, debrief and replay components | `server.ts`, `types.ts`, `lib/`, `hooks/`, `components/` | Engines: execution, evaluation, statistics, importers, lab, scenario; db; workers |
| `journal/` | Views, filters, entry editor, analytics | `types.ts`: `JournalFiltersState`, `EntryEditorState`, `JournalAnalyticsState` | db/records, engines/statistics |
| `playbooks/` | Playbooks (Phase 12): the list, the builder with autosave, the playbook page with scans and figures by source, the print view; storage, JSON exchange, the scan loop | `server.ts`, `types.ts`, `lib/`, `hooks/`, `components/` | Engines: playbook, grading (measurements), execution (markets), journal, statistics, scenario; db; workers |
| `quiz/` | Quiz session | `types.ts`: `QuizSessionState`, `QuizSessionActions` | engines/quiz |
| `flashcards/` | Review session and deck summaries | `types.ts`: `ReviewSessionState`, `ReviewCardView`, `DeckSummary` | Engines: srs, content |
| `drills/` | Timed drill session | `types.ts`: `DrillSessionState`, `DrillSessionActions` | Engines: quiz, content |
| `progress/` | Progress tracking (Phase 13): the progress page and its eight views, home's "Today" panel, the profile page; the shared model and the snapshot hooks | `server.ts`, `types.ts`, `labels.ts`, `lib/model.ts`, `hooks/` (`use-progress`, `use-progress-profile`, `use-snapshot`), `components/` (`progress-page`, `overview`, `views` with the seven others, `charts`, `goal-ring`, `parts`, `today-panel`, `today-loader`, `profile-overview`) | Engines: mastery, progress, journal (taxonomy); db; lib (progress sources) |
| `search/` | Search box, results, filters | `types.ts`: `SearchState`, `SearchActions` | engines/search |
| `profile/` | Profile list and switching | `types.ts`: `ProfilePageViewModel`, `ProfileListItem` | engines/core |
| `settings/` | Settings sections, storage breakdown, backup and import | `types.ts`: `DataManagementState`, `SETTINGS_SECTIONS`, `StorageBreakdownRow` | db/backup, db/records, engines/importers |
| `artifacts/` | Artifacts (Phase 14): the dashboard, library, templates, builder, artifact page, history and export manager; the 31 template builders, data loading, generation, storage and exporting | `server.ts`, `types.ts`, `lib/` (`sources.ts`, `generate.ts`, `storage.ts`, `exporting.ts`, `concepts.ts`, `builders/`), `hooks/`, `components/` | Engines: artifacts, progress, mastery, statistics, journal, playbook, quiz; content-runtime; db; schemas |

### src/components/

| Folder | Purpose | Files inside | Dependencies |
| --- | --- | --- | --- |
| `ui/` | shadcn/ui primitives, generated in Phase 3 | `.gitkeep` | shadcn/ui, Tailwind |
| `layout/` | App shell, top bar, bottom navigation, focus shell, breadcrumbs | `types.ts` | config, React |
| `domain/` | Trading chips and readouts: classification badge; timeframe, condition, archetype and session chips; evidence meter; price, R-multiple and P&L text; since v0.10.1 the market-condition select of the lab and the simulator | `types.ts` | Engines: core, evidence |
| `content/` | Renderer for compiled lesson blocks and the 12 directive components | `types.ts` | engines/content, React |
| `common/` | Empty state, error panel, stat tile, confirm dialog, motion presets | `types.ts` | React |

## Data model index

`src` holds 149 TypeScript files. Between them they declare 492 interfaces, 263 type aliases and 221 exported values (vocabulary constants, Zod schemas, registries, the database class and two helpers), and no interface name is used twice. The per-file list is in `docs/data-model-index.md`, which `npm run docs:models` regenerates from the source.

| Area | Files | Interfaces | Type aliases | Exported values | Main models |
| --- | --- | --- | --- | --- | --- |
| `src/engines` | 56 | 272 | 202 | 92 | `Bar`, `SessionProfile`, `Annotation`, `Rulebook`, `ScenarioRecipe`, `ScenarioBundle`, `LiquidityInteraction`, `EvidenceReport`, `Order`, `Position`, `ClosedTrade`, `PlaybookDefinition`, `Concept`, `QuestionItem`, `FlashcardItem` |
| `src/chart-engine` | 9 | 42 | 10 | 5 | `ChartController`, `ChartContext`, `OverlayPrimitive`, `DataFeed`, `ReplayController`, `DrawingController` |
| `src/db` | 16 | 66 | 20 | 21 | `ProfileRecord`, `ProgressEventRecord`, `CardStateRecord`, `JournalEntryRecord`, `SimSessionRecord`, `IlaDatabase`, `BackupManifest` |
| `src/schemas` | 16 | 0 | 2 | 89 | 84 Zod schemas, joined to their interfaces by 43 compile-time checks |
| `src/content-runtime` | 2 | 12 | 3 | 0 | `ContentManifest`, `ContentChunk`, `ContentLoader`, `CoverageReport` |
| `src/workers` | 2 | 6 | 2 | 1 | `ScenarioWorkerApi`, `AnalysisWorkerApi`, `SearchWorkerApi` |
| `src/stores` | 2 | 9 | 5 | 0 | `UiStore`, `ProfileStore`, `SettingsStore`, `WorkersStore` |
| `src/lib` | 3 | 6 | 2 | 0 | `AppEventMap`, `EventBus`, `UrlCodec` |
| `src/config` | 3 | 5 | 8 | 6 | `ROUTES`, `NavItem`, `FeatureFlags`, `AppConfig` |
| `src/features` | 36 | 54 | 7 | 6 | One state and view-model set per feature |
| `src/components` | 4 | 20 | 2 | 1 | Props for layout, domain, content and common components |

### How the layers depend on each other

1. `engines/core` depends on nothing.
2. The other engines depend on core and on each other, without cycles and without npm packages.
3. `chart-engine` adds Lightweight Charts; `db` adds Dexie.
4. `schemas` adds Zod and may read engine, db and chart types. Nothing in `engines` imports `schemas`.
5. `content-runtime`, `workers`, `lib`, `config` and `stores` build on the engines and db.
6. `features` and `components` add React and use everything above; features never import each other.
7. `app` (Phase 3) composes features and components only.

### One model end to end

A scenario recipe shows how the pieces connect. `content/recipes/<id>.yaml` is validated by `ScenarioRecipeSchema` into a `ScenarioRecipe`. A lesson's `::scenario` directive or a chart link decoded by `ChartContextSchema` names it with a seed as a `ScenarioRef`. The scenario worker (`ScenarioWorkerApi.generate`) returns a `ScenarioBundle` with bars per timeframe and its `GroundTruth`. The analysis worker turns the bars into an `AnalysisResult` of detections, `LiquidityInteraction`s and model recognitions, which the chart engine draws as `OverlayPrimitive`s. Answers and trades are stored as `ProgressEventRecord`s and `JournalEntryRecord`s, which feed `ConceptMastery` and the `EvidenceReport`.

## Verification

Every check below was run on the delivered tree, after a clean install from the lockfile on Node 22.

| Check | How | Result |
| --- | --- | --- |
| Install | `npm ci` | 360 packages, no errors |
| Strict compile of every file | `npm run typecheck` | 0 errors |
| Schemas match interfaces | 43 compile-time `Assert<Same<…>>` checks | All pass; a drifted field fails the compile |
| Unit tests | `npm test` | 4 files, 17 tests, all pass |
| Layering | Import scan of `src` | No engine imports an npm package or `src/schemas`; no cycles between engines; no feature imports another feature |
| Framework coupling | Search of `src` | No file imports `next` yet |

What the tests prove:

- **Vocabularies** match the spec: 48 framework concepts in families of 15, 10, 11 and 12; 13 domains; 14 conditions; 9 archetypes; 8 timeframes; 6 comparison pairs; 10 dimensions; 6 timeframe relationships; 10 tracks.
- **Content schemas** reject a concept missing one of the 14 conditions or 9 archetypes, and a recipe anchored to an unknown event (with the exact path of the error). Nested unlock rules parse, and directive attributes such as `seed="4821"` and `tf="H4, M15"` become typed values.
- **Boundary schemas** decode a scenario chart link into a typed context, reject a link without a seed, and validate geometry and backup manifests.
- **The content map** has a schema for every content folder and a folder for every schema.
- **The database** opens with all 28 tables, backs up 26 of them (not the two caches), and answers compound and multi-entry index queries.

### Versions to settle before Phase 3

- **Next.js 15 support ends on 31 January 2027.** The support policy extended Next.js 15 security releases to that date. The security release scheduled for 15 December 2026 fixes eight high-severity issues and is announced for the 16.5.x line; when this was checked that day, npm still listed 15.5.29 as the newest 15.5 patch. Nothing in Phase 2 imports `next`, so the choice costs nothing yet: start Phase 3 on 16.5.x, or keep the spec's Next.js 15 and plan the move before February.
- **ESLint** is left out for now: `eslint-config-next` 15.5.29 supports only ESLint 9, which npm marks deprecated. The lint stack is chosen with the Next.js line.
- **TypeScript** is pinned to 5.9.3 for Next.js 15; revisit it with the Next.js decision.
- **ts-fsrs** stays on 5.x, because 6.x requires Node 24 and the project targets Node 22.12 or newer.

### Not in Phase 2

Pages, React components, engine logic, worker entry files, authored content, and the Next.js, Tailwind, Serwist and shadcn/ui configuration that `npm run dev` needs.

Sources: [Next.js support policy](https://nextjs.org/support-policy) · [Upcoming Next.js December security release](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026)
