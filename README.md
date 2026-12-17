# Institutional Liquidity Academy

Local-first ICT and Smart Money Concepts learning, analysis and simulation platform.
Next.js 16.5 · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui on Radix · Zustand · Motion · Lightweight Charts · IndexedDB (Dexie) · PWA (Serwist).

> Educational software only. Nothing in this project is financial advice, and simulated results are not real trading results.

## Status: v1.0.0, the complete release

Version 1.0.0 is the whole academy, audited concept by concept against the release brief
([`docs/release-audit.md`](docs/release-audit.md)):

- **172 concepts in six libraries**: liquidity (56), price action (37), inducement (23), sessions, SMT and timeframes
  (14, new), entry models (22) and A+ trade models (20). Every ICT, SMC and engineered-liquidity concept of the brief
  has its page, from buy-side and sell-side liquidity, internal and external range liquidity, the draw on liquidity,
  liquidity chains and reallocation, internal and external breaks, weak and strong highs and lows, expansion,
  compression and repricing, to structural, candle and algorithmic inducement, the Venom model and CISD, the sessions,
  killzones, midnight open and Judas swing, SMT divergence and continuation, correlated pairs, and liquidity nesting,
  stacking, alignment and conflict.
- **Every concept page** has the definition, the institutional objective, the smart money narrative, ten study
  examples (bullish, bearish, consolidation, trending, volatile, failed, trap, multi-timeframe, real market, risk
  management), the real-market walkthrough and a risk example sized on a 10,000 USD account, besides its mechanics,
  14 market conditions, 126 generated examples, timeframes, comparisons and practice.
- **The curriculum**: 10 tracks, 34 modules and 187 lessons with checkpoints and module assessments.
- **Practice**: daily, custom and timed quizzes with a review of every attempt; FSRS flashcards; ten pattern-recognition
  drills and the Learning Lab; the simulator, Replay and the Chart Lab; the journal and the playbook builder.
- **Progress, search and settings**: mastery, statistics, streaks and achievements from every source; offline search of
  the library and your own records; preferences for appearance, time, goals, risk and charts.
- **Artifacts** (Phase 14, [`docs/artifacts.md`](docs/artifacts.md)): 31 templates turn the library and your own records
  into PDF guides (liquidity, engineered liquidity, sessions, market structure, MSS, CHoCH, BOS, ICT, SMC, FVG, order
  blocks, breakers, mitigation blocks, SMT, AMD, PO3, silver bullet, Venom, A+ setups), the model playbook, trading
  checklists, study notes, flashcard packs, quiz, progress, simulator and journal reports, weekly and monthly reviews,
  personal playbooks and custom learning packages. Generated on the device, stored in IndexedDB with revisions and an
  export log, previewed, and exported as PDF, HTML, Markdown, CSV, artifact packages or one ZIP; shared from phones
  through the share sheet. Pages: dashboard, library, templates, builder, history and export manager.

The final integration and release verification
([section 6 of the audit](docs/release-audit.md#6-final-integration-and-release-verification)) checked all eighteen
release points with tests run on the final source: scenario QA on every example cell, the unit, component and browser
suites on a desktop and a phone, a crawl of the built site, Chrome's installability check and a clean install.

Examples are generated markets, never invented history: each one is checked against its own ground truth, and Replay
plays your own imported prices. The 17,388 example cells of the earlier concepts are unchanged (generator 1.6.0).
See [`docs/architecture.md`](docs/architecture.md), [`docs/sessions-library.md`](docs/sessions-library.md),
[`docs/curriculum.md`](docs/curriculum.md) and [`docs/practice.md`](docs/practice.md).

## Phase 13, Progress Tracking (v0.13.0)

Phase 13 built progress tracking at `/progress/`, on home and on `/profile/`: one learning record from every part of
the academy, active study time, topic mastery, statistics, weekly and monthly progress, streaks and 35 achievements.
See [`docs/progress.md`](docs/progress.md).

## Phase 12, the Playbook Builder (v0.12.0)

Phase 12 built playbooks at `/playbooks/`: your setups written as rules. A playbook has twelve parts — about,
context, time, liquidity, trigger, entry, risk, targets, management, invalidation, checklist and examples — and each
rule section is a tree of "all of", "any of" and "not" over 33 features picked from a typed registry (the daily bias,
the session windows, news, the pool taken and how, the shift and its strength, SMT, the retracement and PD arrays,
the planned reward and more), so no one types code. Every edit is checked at once: contradictions, an invalidation
that would cancel every setup, a missing stop, targets that pay less than the minimum reward, risk above 2% (a warning)
or 10% (an error). The draft saves itself a second after the last change; a version is saved only without errors and
never changes after, with a changelog written from the differences. The checklist is written from the rules.

Six templates start from the library's entry and A+ models. The scanner plays a version on generated markets of its
setups — up to 192, in random or chosen conditions — trading each its own way (entry model, stop, targets,
management) on one-minute bars, and shows the trades, what each rule turned away and a baseline (every setup traded
without the rules), with a plain note that generated markets flatter every playbook. Each market opens in replay. A
version's figures come from the journal by source (live, backtest, simulator, never pooled) and from its scans, by
condition and session. Playbooks export to JSON, import, print, duplicate and archive.

The journal's plan checks a version's rules against what an entry records; the simulator can trade a session by a
playbook, with its checklist gating each entry at the ticket and the debrief showing which trades followed the plan;
example charts and journal trades go into a playbook's examples in one tap. Example output is unchanged (all 17,388
cells identical, generator 1.6.0), and so is every example's grade. See [`docs/playbooks.md`](docs/playbooks.md).

## Phase 11, the Journal (v0.11.0)

Phase 11 built the trading journal at `/journal/`. An entry records the trade (fills, stop, targets, fees, risk), its
liquidity context (session, conditions, HTF bias, draw on liquidity, classification, PD array, timeframes, stop
placement, entry timing), the plan (playbook version or the house A+ checklist, which grades the setup, and the planned
R), the outcome, psychology, screenshots with markup, Markdown notes, lessons and a review status. The editor works out
R, P&L, risk, holding time, the session and, from the simulator or stored bars, MAE and MFE as you type.

Trades arrive in one tap from the simulator's debrief or an example chart, each with a chart snapshot and its context
filled in from the market's ground truth, or from a broker's CSV report (MetaTrader, cTrader, TradingView and others)
through an import wizard with saved mapping profiles and a duplicate check. Tags combine the library's setups and
confluences, fifteen simulator mistakes and more, emotions, and tags of your own. Daily and weekly reviews open from
templates with the period's figures and the liquidity questions (which pool was targeted, was it engineered, where was
the trap).

Analytics show win rate with its range, expectancy, profit factor, drawdown, equity in R or money, the R distribution,
the cost of each mistake, breakdowns by session, playbook version, classification, condition, instrument, weekday and
hour, and a calendar heatmap, with no rates below ten trades. Four insights say where R leaks: losses outside the
session windows, entries before confirmation, stops inside the sweep, and drift from the playbook; each opens the
trades behind it. The journal exports to CSV, JSON (with screenshots if wanted) and a print view. With 5,000 imported
trades, analytics are ready in about a second. Example output is unchanged (all 17,388 cells identical, generator
1.6.0). See [`docs/journal.md`](docs/journal.md).

## Review after Phase 10 (v0.10.1)

v0.10.1 reviewed everything built through Phase 10 for missing files, broken imports, state, routing, duplicated
components and performance. It found 19 issues and fixed all of them. The most serious: on phones the Simulator and
Replay could not be reached from the navigation, because the Trade Lab's tabs were hidden. They now show on every
screen, and the Chart Lab lists the tools that work.

A session or lab run played in two tabs no longer loses moves or rounds: the tab that is behind stops and offers to
continue from where the other left it. Process scores survive a reload. Live charts keep a sliding window of bars, so a
long session no longer slows down as it plays. CSV files are read and checked in a worker.

Next.js is on its December security release (16.5.2). Example output is unchanged (all 17,388 cells identical). See
[`docs/reviews/phase-10-review.md`](docs/reviews/phase-10-review.md) and
[`docs/architecture.md`](docs/architecture.md).

Phase 10 built the simulator: trade generated markets bar by bar at `/simulator/` with a simulated account, in six modes —
**free replay** (also at `/replay/`), **guided scenarios** that stop at each turn of the market's story, **prop-firm
challenges** of 5 to 20 trading days under generic evaluation rules (daily loss, static or trailing drawdown, profit
target, minimum days, consistency, news and weekend rules, maximum risk a trade), **gauntlets** that play on their own,
**backtests** of your own CSV data (MetaTrader, TradingView, cTrader or HistData exports, imported in a worker) and the
Learning Lab's decision drills. Orders are market, limit, stop or stop-limit, each with a stop and up to three
targets (one-cancels-other, partial exits, break-even, stop moves picked on the chart), sized by risk. Fills walk the
1-minute bars inside every chart bar with gaps, spreads by session and news, slippage and commission (realistic,
conservative or ideal). Every closed trade gets a process score (context, timing, location, stop, target, risk,
management) against the setup its market was built around, and the debrief shows the equity curve, the process ×
outcome grid, the costliest habits, every trade on its market with the ground truth revealed, the setups taken and
missed, and a journal draft (since v0.11.0, one tap adds a trade to the journal). Sessions are event logs that save as they play and resume from their link. Example
output is unchanged (all 17,388 cells identical, generator 1.6.0). See [`docs/simulator.md`](docs/simulator.md).

Phase 9 built the Learning Lab: five hands-on exercises at `/lab/`, played on markets generated fresh for every round
and scored against each market's own ground truth. **Map the liquidity** before a take, **read the take** as it
replays, **call the draw** after the shift, **plan the trade** (entry, stop and target) and **grade the setup** with
the house A+ rubric. Runs draw from every library, one library or one concept, at three levels (foundation, standard,
institutional) and in any or one market condition; a run's seed fixes its markets, so a link replays it. Answers are
given on the chart or through form fields, revealed on the chart and scored part by part. Runs are saved to the
profile (a new `labRuns` table, schema version 2), resume from their link, log each round to the learning record and
can be reviewed round by round, every market regenerated exactly. The player loads the recipes and scenario inputs
from the first runtime content chunks (`public/generated/lab/`, about 27 KB compressed, precached). Example output is
unchanged (all 17,388 cells identical, generator 1.6.0). See [`docs/learning-lab.md`](docs/learning-lab.md).

Phase 8 built the A+ Trade Models library: 20 models in four families (higher-timeframe reversals, trend continuations,
killzone and time models, confluence stacks) at `/a-plus-models/`, each an entry model with every gate of a house A+
rubric in place. The rubric (`content/grading/rubric.yaml`: 12 factors, 13 points, 7 gates) is applied by a new pure
grader, `src/engines/grading`, to any generated setup with a trade plan. Every A+ example shows a setup scorecard,
factor by factor with evidence from the chart; every clean example grades A+, and the other 160 curated examples spread
across A+, A, B and C. Each model page says what makes it A+, practice adds a grading question per model, and
`/a-plus-models/checklist/` grades a setup of your own as you tick it. The engine learned to trend the daily history
with or against the setup and to enter the first gap of a shift; both are opt-in, so the 14,868 earlier example cells
are byte-identical and the generator stays at 1.6.0. See [`docs/a-plus-models.md`](docs/a-plus-models.md).

v0.8.1 reviewed everything built through Phase 8 for missing files, broken imports, state, routing, duplicated
components and performance: 17 findings, 15 fixed and 2 deferred to Practice. The most serious: on phones and tablets
no library could be reached from the navigation. Learn became the hub for the libraries, phones get a link one
level up, library filters and the glossary search survive the back button, and the service worker's install has a
budget. Library wiring follows one list, so the next library appears everywhere by itself. Example output is unchanged
(all 17,388 cells identical). See [`docs/reviews/phase-8-review.md`](docs/reviews/phase-8-review.md) and
[`docs/architecture.md`](docs/architecture.md).

Phase 7 built the Entry Models library: 20 models in four families (core ICT models, PD array entries, time and session
models, reversal and continuation models) at `/entry-models/`. Each is built like the other library concepts —
mechanics, classification, 14 condition cells, generated examples for 9 archetypes, multi-timeframe view, lookalike
comparisons, practice — and adds a model card: window, bias, setup and entry timeframes, entry type, checklist, stop,
target and typical reward. The scenario engine learned to trade only the overlap of a breaker and a gap (the unicorn)
and to place the entry at a zone's edge, midpoint or depth; both are opt-in, so the 12,348 earlier example cells are
byte-identical and the generator stays at 1.6.0. See [`docs/entry-models.md`](docs/entry-models.md).

Phase 6 built the Inducement Library: 20 concepts in four families (structural inducement, liquidity pools as
inducement, points of interest and decoys, trader traps) at `/inducement/`, with an engine that labels the IDM, places
it in front of a zone, runs a sweep into the point of interest and lets a decoy zone fail. See
[`docs/inducement-library.md`](docs/inducement-library.md).

v0.5.1 reviewed everything built through Phase 5 for missing files, broken imports, state, routing,
duplicated components and performance; the findings, fixes and deferred items are in
[`docs/reviews/phase-5-review.md`](docs/reviews/phase-5-review.md), and the architecture as it now stands — layers,
state ownership, routing, budgets, the decisions that changed the blueprint and the build order from here — is in
[`docs/architecture.md`](docs/architecture.md). Example output is unchanged (generator 1.6.0; all 9,828 example cells
are byte-identical to v0.5.0).

Phase 5 built the Price Action Library: 30 concepts in four families (market structure, candle behaviour, price
delivery arrays, price patterns), each read through the liquidity it takes and built like a Liquidity Library concept
— mechanics, classification, 14 condition cells, generated examples for 9 archetypes, multi-timeframe view, practice —
plus 21 lookalike comparisons across the ten dimensions and 35 new glossary terms. The scenario engine (generator
1.6.0) now draws candle formations, chart patterns, labelled swing structure and the new delivery arrays, and checks
each one against its house definition. See [`docs/price-action-library.md`](docs/price-action-library.md).

Phase 4 built the Liquidity Library: all 48 concepts of the Engineered Liquidity Framework, the comparison pages (6
class pairs × 10 dimensions), the 14 market-condition pages and the glossary. Examples are synthetic markets from a
seeded scenario engine, checked against their own ground truth. See
[`docs/liquidity-library.md`](docs/liquidity-library.md); content is authored as described in
[`content/README.md`](content/README.md).

Phase 3 built the foundation: onboarding, local profiles, every route of the blueprint, the three layouts, the theme
system, the command palette, the IndexedDB data layer with backup and restore, and offline support
([`docs/foundation.md`](docs/foundation.md)). Hosting notes are in [`docs/deployment.md`](docs/deployment.md).

## Requirements

- Node.js 22.12 or newer (`.nvmrc` pins 22), npm 10 or newer.
- For end-to-end tests: a Chromium browser. Either run `npx playwright install chromium`, or use an installed Google Chrome with `PLAYWRIGHT_CHANNEL=chrome`.
- No environment variables, accounts or keys. `.env.example` lists the one optional build setting.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

The first visit opens onboarding. Everything you enter stays in this browser's IndexedDB; nothing is uploaded.

### On a Mac with Apple silicon (M1 or later)

1. Install Node.js 22 for Apple silicon, for example with Homebrew (`brew install node@22`, then add it to your `PATH`
   as Homebrew explains) or with nvm (`nvm install` in the project folder reads `.nvmrc`). `node -v` should print
   v22.12 or newer, and `node -p process.arch` should print `arm64`.
2. Unzip the archive; it holds one folder, `institutional-liquidity-academy`. In Terminal, `cd` into that folder and run
   `npm install`, then `npm run dev` and open http://localhost:3000.
3. For the production build with the service worker and the install prompt: `npm run build`, then `npm start`.
4. For the browser tests: `npx playwright install chromium` once, then `npm run build` and `npm run test:e2e`.

`package-lock.json` lists the prebuilt Apple silicon (`darwin-arm64`) packages of every native dependency (Next.js's
SWC compiler, esbuild, Rolldown, Tailwind's oxide engine, Lightning CSS, sharp and resvg), so `npm install` downloads
them and nothing is compiled on the Mac. The first `npm run dev` or `npm run build` compiles the content for a few
seconds before it starts.

The service worker is registered only in production builds, so offline use and the install prompt need a build:

```bash
npm run build        # static export to out/, then the service worker (out/sw.js)
npm start            # serves out/ on http://localhost:3000 with the production headers from serve.json
```

## Scripts

| Script                            | What it does                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`                     | Next.js dev server (Turbopack)                                                                                     |
| `npm run content`                 | Compiles `content/` into `src/generated/` and the runtime chunks (runs first in dev, build, typecheck, lint, test) |
| `npm run content:qa`              | Generates all 21,672 example cells and reports scenario QA per concept (about 7 minutes)                           |
| `npm run build`                   | `next build` (static export to `out/`), then `serwist build` writes `out/sw.js` with the precache                  |
| `npm start`                       | Serves `out/` with the security and cache headers in `serve.json`                                                  |
| `npm run typecheck`               | Generates route types, then strict `tsc` for the app and for the service worker                                    |
| `npm run lint` / `lint:fix`       | ESLint 10 with type-aware rules, React, hooks, accessibility, Next.js and the layering rules                       |
| `npm run format` / `format:check` | Prettier                                                                                                           |
| `npm test` / `test:watch`         | Vitest: unit tests (Node, fake IndexedDB) and component tests (happy-dom, Testing Library)                         |
| `npm run test:e2e`                | Playwright against the production build, on a desktop and a phone profile (run `npm run build` first)              |
| `npm run check`                   | `typecheck`, `lint` and `test` together: the gate for every change                                                 |
| `npm run perf:budget`             | JavaScript per page (gzip) against the budgets in `scripts/perf/budget.ts`; run after `npm run build`              |
| `npm run icons`                   | Regenerates the PWA icons from the SVG source in `scripts/pwa/generate-icons.ts`                                   |
| `npm run docs:models`             | Regenerates `docs/data-model-index.md` from the source                                                             |

## Where things are

| Folder                                                               | Holds                                                                                                                                         |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                                                           | Routes: three layout groups (`(shell)`, `(workspace)`, `(focus)`), 63 pages, metadata, manifest                                               |
| `src/components/`                                                    | `ui/` (shadcn/ui primitives), `common/`, `domain/` (trading chips and numbers), `layout/`, `profile/`, `providers/`                           |
| `src/stores/`                                                        | Global Zustand stores: UI, profile, settings, workers                                                                                         |
| `src/db/`                                                            | Dexie database (schema version 4, 33 tables), repositories, storage, maintenance, backup and restore                                          |
| `src/lib/`                                                           | Utilities: formatting, time zones, ids, hotkeys, event bus, broadcast, diagnostics, theme helpers, hooks                                      |
| `src/config/`                                                        | Route registry and metadata, navigation, shortcuts, labels, icons, app config                                                                 |
| `content/`                                                           | Authored content: 172 concepts, recipes, the curriculum, conditions, archetypes, comparisons, glossary, rulebook, rubric, labs, templates     |
| `scripts/content/`                                                   | Content compiler, Markdown compiler and the example QA matrix                                                                                 |
| `src/generated/`, `public/generated/`                                | Compiler output (git-ignored): manifest, compiled concepts, library index, QA cache; the lab, practice and guide chunks, the search index     |
| `src/content-runtime/`                                               | `nav-catalog.ts` (browser: ids, titles), `catalog.ts` and `library.server.ts` (build time only)                                               |
| `src/engines/scenario/`                                              | Seeded scenario engine: path builder, event realizer, ground truth, narrative and QA                                                          |
| `src/engines/grading/`, `src/features/grading/`                      | Setup grader (the A+ rubric applied to a generated trade plan) and the pre-trade checklist                                                    |
| `src/engines/lab/`, `src/features/lab/`                              | Learning Lab: tasks from ground truth, scoring, round choice; the player, the five rounds, run review and history                             |
| `src/engines/execution/`, `evaluation/`, `statistics/`, `importers/` | Simulator engines: orders, fills, account, prop rules and sessions; process scores and the debrief; statistics; CSV import                    |
| `src/features/simulator/`                                            | Simulator: session controller and storage, the workspace (chart, clock, ticket, position, account, log), setup, debrief                       |
| `src/engines/journal/`, `src/features/journal/`                      | Journal: derivations, capture, import, taxonomy, filter, reviews, exports; the editor, list, calendar, analytics, import                      |
| `src/engines/playbook/`, `src/features/playbooks/`                   | Playbooks: feature registry, rule trees, checks, checklist, market reading, scans; the builder, playbook page, print view                     |
| `src/engines/mastery/`, `progress/`, `src/features/progress/`        | Progress: mastery tracing and gates, streaks, periods, statistics, achievements; the progress page, home's panel, the profile                 |
| `src/features/concepts/`, `compare/`, `conditions/`, `glossary/`     | Library UI: example viewer (Web Worker), multi-timeframe stack, practice, comparison and lookalike tables                                     |
| `src/components/charts/`, `src/chart-engine/`                        | Scenario chart on Lightweight Charts 5 and its annotation layer                                                                               |
| `src/sw/`                                                            | Service worker source                                                                                                                         |
| `src/workers/`                                                       | Scenario and CSV import workers, their clients (main-thread fallbacks) and the message contracts                                              |
| `src/engines/quiz/`, `srs/`, `search/`, `src/features/practice/`     | Quiz assembly and scoring, the FSRS scheduler and review queue, search; quizzes, flashcards, drills (shared players in `components/practice`) |
| `src/features/learn/`, `search/`, `settings/`                        | Curriculum pages (tracks, modules, lessons, checkpoints, assessments), the search page, preferences                                           |
| `src/engines/artifacts/`, `src/features/artifacts/`                  | Artifacts: document model, templates catalog, PDF writer, HTML, Markdown, CSV and ZIP exports; the 31 builders, storage, the seven pages      |
| `tests/`                                                             | `unit/`, `component/`, `e2e/`, shared `helpers/`                                                                                              |
| `scripts/perf/`, `.github/workflows/`                                | JavaScript budget check; CI (check, format, build, budget, end-to-end) and the scenario QA workflow                                           |
| `docs/`                                                              | Architecture as built, reviews, library guides, foundation guide, deployment notes, folder guide, data model index                            |

## Versions

`next` is pinned with `~16.5.2`, so installs pick up 16.5 patch releases. 16.5.2 is Next.js's December 2026 security
release; v0.10.1 moved to it from 16.5.1. For the next patch, update both packages and rebuild:

```bash
npm install next@~16.5 @next/eslint-plugin-next@^16.5
npm run check && npm run build
```

TypeScript stays on 5.9: typescript-eslint 8.76 supports TypeScript from 4.8.4 up to (not including) 6.1, so TypeScript 7 waits until the lint stack supports it.
