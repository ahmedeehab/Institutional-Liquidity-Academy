# Release audit (v1.0.0)

The master release audit of the Institutional Liquidity Academy: every ICT, SMC and engineered-liquidity concept the
release brief names, the educational depth of every concept page, the interactive learning systems, and the technical
checks. Version 1.0.0 is the complete release; this page records what it contains and how each part was verified.
The audit was run again after the artifact generation system (Phase 14, section 5) joined the release, and a final
integration and release verification (section 6) checked the eighteen release points; the technical results below are
from that final run.

## Result

| Area | Result |
| --- | --- |
| Concepts | 172 concept pages in six libraries (138 before the audit; 34 added). Every concept named in the brief is a concept page or, where the brief used a synonym, the page that teaches it (tables below). |
| Depth | Every concept page has its definition, institutional objective, smart money narrative and the ten study examples: bullish, bearish, consolidation, trending, volatile, failed, trap, multi-timeframe, real market and risk management. |
| Curriculum | 10 tracks, 34 modules, 187 lessons (172 concept lessons, 14 market-condition lessons, 1 walkthrough), a checkpoint in every concept lesson and an assessment for every module. |
| Practice | Quizzes (daily, custom, timed, module assessments, review of every attempt), FSRS flashcards (691 cards in six decks), 10 pattern-recognition drills over the Learning Lab, the simulator, journal, playbook builder and progress tracking. |
| Search | Every concept, lesson, glossary term, comparison, market condition, lab and page, plus the learner's journal entries and playbooks, searched offline in the browser. |
| Placeholders | None. Every route renders its feature; the placeholder components were removed. |
| Artifacts | 31 templates generate guides, checklists, study notes, flashcard packs, reports, playbooks and learning packages on the device; stored in IndexedDB with revisions and an export log; exported as PDF, HTML, Markdown, CSV, packages and ZIP, and shared from phones (section 5). |
| Final verification | All eighteen release points pass checks run on the final source; seven issues found on the way were fixed (section 6). |

## 1. Concept coverage

Each requested concept with the page that teaches it. "Added in v1.0" marks the 34 concepts written for this release;
each has the full concept format (classification, 14 market conditions, 9 example archetypes with QA-passed seeds,
11 body sections, at least 4 questions plus a generated chart question, at least 4 flashcards, a recipe for its
generated examples) and, for price action, inducement and entry models, a lookalike comparison.

### Liquidity

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Buy Side Liquidity | [Buy-Side Liquidity (BSL)](/concepts/buy-side-liquidity/) | Liquidity | Added in v1.0 |  |
| Sell Side Liquidity | [Sell-Side Liquidity (SSL)](/concepts/sell-side-liquidity/) | Liquidity | Added in v1.0 |  |
| Internal Liquidity | [Internal Range Liquidity (IRL)](/concepts/internal-range-liquidity/) | Liquidity | Added in v1.0 | also engineered-internal-liquidity |
| External Liquidity | [External Range Liquidity (ERL)](/concepts/external-range-liquidity/) | Liquidity | Added in v1.0 | also engineered-external-liquidity |
| Engineered Liquidity | [Engineered Liquidity](/concepts/engineered-liquidity/) | Liquidity | Added in v1.0 |  |
| Engineered Buy Side Liquidity | [Engineered Buy-Side Liquidity](/concepts/engineered-buy-side-liquidity/) | Liquidity | Present |  |
| Engineered Sell Side Liquidity | [Engineered Sell-Side Liquidity](/concepts/engineered-sell-side-liquidity/) | Liquidity | Present |  |
| Liquidity Generation | [Liquidity Generation](/concepts/liquidity-generation/) | Liquidity | Present |  |
| Liquidity Transfer | [Liquidity Transfer](/concepts/liquidity-transfer/) | Liquidity | Present |  |
| Liquidity Migration | [Liquidity Migration](/concepts/liquidity-migration/) | Liquidity | Present |  |
| Liquidity Delivery | [Liquidity Delivery](/concepts/liquidity-delivery/) | Liquidity | Present |  |
| Liquidity Harvesting | [Liquidity Harvesting](/concepts/liquidity-harvesting/) | Liquidity | Present |  |
| Liquidity Void | [Liquidity Voids](/concepts/liquidity-voids/) | Liquidity | Present |  |
| Liquidity Cascade | [Liquidity Cascades](/concepts/liquidity-cascades/) | Liquidity | Present |  |
| Liquidity Chain | [Liquidity Chains](/concepts/liquidity-chains/) | Liquidity | Added in v1.0 |  |
| Liquidity Reallocation | [Liquidity Reallocation](/concepts/liquidity-reallocation/) | Liquidity | Added in v1.0 |  |
| Draw on Liquidity | [Draw on Liquidity (DOL)](/concepts/draw-on-liquidity/) | Liquidity | Added in v1.0 | liquidity-attraction covers the magnet effect |

### Structure

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| MSS | [Market Structure Shift (MSS)](/concepts/market-structure-shift/) | Price action | Present |  |
| CHoCH | [Change of Character (CHoCH)](/concepts/change-of-character/) | Price action | Present |  |
| BOS | [Break of Structure (BOS)](/concepts/break-of-structure/) | Price action | Present |  |
| Internal BOS | [Internal Break of Structure (iBOS)](/concepts/internal-bos/) | Price action | Added in v1.0 |  |
| External BOS | [External Break of Structure (eBOS)](/concepts/external-bos/) | Price action | Added in v1.0 |  |
| Weak Highs / Weak Lows | [Weak Highs and Weak Lows](/concepts/weak-highs-lows/) | Price action | Added in v1.0 |  |
| Strong Highs / Strong Lows | [Strong Highs and Strong Lows](/concepts/strong-highs-lows/) | Price action | Added in v1.0 |  |

### Order flow

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Displacement | [Displacement](/concepts/displacement/) | Price action | Present |  |
| Repricing | [Repricing](/concepts/repricing/) | Price action | Added in v1.0 |  |
| Expansion | [Expansion](/concepts/price-expansion/) | Price action | Added in v1.0 |  |
| Compression | [Compression](/concepts/price-compression/) | Price action | Added in v1.0 | also compression-inducement |
| Delivery Imbalance | [Delivery Imbalances](/concepts/delivery-imbalances/) | Liquidity | Present |  |

### Fair value gaps

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Fair Value Gap | [Engineered Fair Value Gaps](/concepts/engineered-fair-value-gaps/) | Liquidity | Present |  |
| Inverse Fair Value Gap | [Engineered Inverse Fair Value Gaps](/concepts/engineered-inverse-fair-value-gaps/) | Liquidity | Present |  |
| Consequent Encroachment | [Consequent Encroachment (CE)](/concepts/consequent-encroachment/) | Price action | Present |  |
| Balanced Price Range | [Balanced Price Range (BPR)](/concepts/balanced-price-range/) | Price action | Present |  |
| Volume Imbalances | [Volume Imbalances](/concepts/volume-imbalances/) | Price action | Present |  |
| Liquidity Voids | [Liquidity Voids](/concepts/liquidity-voids/) | Liquidity | Present |  |

### PD arrays

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Order Blocks | [Engineered Order Blocks](/concepts/engineered-order-blocks/) | Liquidity | Present | entry: order-block-entry |
| Breakers | [Engineered Breakers](/concepts/engineered-breakers/) | Liquidity | Present | entry: breaker-entry |
| Mitigation Blocks | [Engineered Mitigation Blocks](/concepts/engineered-mitigation-blocks/) | Liquidity | Present |  |
| Rejection Blocks | [Rejection Blocks](/concepts/rejection-blocks/) | Price action | Present |  |
| IFVG | [Engineered Inverse Fair Value Gaps](/concepts/engineered-inverse-fair-value-gaps/) | Liquidity | Present | entry: ifvg-entry |
| FVG | [Engineered Fair Value Gaps](/concepts/engineered-fair-value-gaps/) | Liquidity | Present | entry: fvg-ce-entry |
| BPR | [Balanced Price Range (BPR)](/concepts/balanced-price-range/) | Price action | Present | entry: bpr-entry |
| Liquidity Voids | [Liquidity Voids](/concepts/liquidity-voids/) | Liquidity | Present |  |

### Institutional delivery models

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| AMD | [Power of Three (Daily)](/concepts/power-of-three-daily/) | Entry models | Present | alias: AMD model |
| Power of Three | [Power of Three (Daily)](/concepts/power-of-three-daily/) | Entry models | Present | A+: a-plus-power-of-three |
| Venom | [Venom Model](/concepts/venom-model/) | Entry models | Added in v1.0 |  |
| Silver Bullet | [Silver Bullet](/concepts/silver-bullet/) | Entry models | Present | A+: a-plus-silver-bullet |
| Unicorn | [Unicorn Model](/concepts/unicorn-model/) | Entry models | Present | A+: a-plus-unicorn-smt |
| CISD | [Change in State of Delivery (CISD)](/concepts/cisd/) | Entry models | Added in v1.0 |  |

### Liquidity events

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Liquidity Sweep | [Liquidity Sweeps](/concepts/liquidity-sweeps/) | Liquidity | Present |  |
| Liquidity Grab | [Liquidity Grabs](/concepts/liquidity-grabs/) | Liquidity | Present |  |
| Liquidity Reclaim | [Liquidity Reclaims](/concepts/liquidity-reclaims/) | Liquidity | Present |  |
| Liquidity Breakout | [Liquidity Breakouts](/concepts/liquidity-breakouts/) | Liquidity | Present |  |
| Stop Hunts | [Stop Hunts](/concepts/stop-hunts/) | Liquidity | Present |  |
| Liquidity Raids | [Liquidity Sweeps](/concepts/liquidity-sweeps/) | Liquidity | Present | alias: raid; also stop-hunts |
| Failure Auctions | [Failure Auctions](/concepts/failure-auctions/) | Liquidity | Present |  |

### Inducement

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Structural Inducement | [Structural Inducement](/concepts/structural-inducement/) | Inducement | Added in v1.0 | with inducement-idm, fake-bos, fake-choch |
| Candle Inducement | [Candle Inducement](/concepts/candle-inducement/) | Inducement | Added in v1.0 |  |
| Session Inducement | [Session Inducement](/concepts/session-inducement/) | Inducement | Present |  |
| Algorithmic Inducement | [Algorithmic Inducement](/concepts/algorithmic-inducement/) | Inducement | Added in v1.0 |  |
| Engineered Inducement | [Engineered Inducement](/concepts/engineered-inducement/) | Liquidity | Present |  |

### Sessions

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Asian Session | [Asian Session](/concepts/asian-session/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| London Session | [London Session](/concepts/london-session/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| New York Session | [New York Session](/concepts/new-york-session/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Killzones | [Killzones](/concepts/killzones/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Judas Swing | [Judas Swing](/concepts/judas-swing/) | Sessions, SMT and timeframes | Added in v1.0 | A+: a-plus-judas-swing |
| Midnight Open | [Midnight Open](/concepts/midnight-open/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Session Manipulation | [Session Manipulation](/concepts/session-manipulation/) | Sessions, SMT and timeframes | Added in v1.0 |  |

### SMT

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| SMT Divergence | [SMT Divergence](/concepts/smt-divergence/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| SMT Continuation | [SMT Continuation](/concepts/smt-continuation/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Correlated Pair Analysis | [Correlated Pair Analysis](/concepts/correlated-pair-analysis/) | Sessions, SMT and timeframes | Added in v1.0 |  |

### Multi-timeframe

| Requested | Concept | Library | Status | Notes |
| --- | --- | --- | --- | --- |
| Liquidity Nesting | [Liquidity Nesting](/concepts/liquidity-nesting/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Liquidity Stacking | [Liquidity Stacking](/concepts/liquidity-stacking/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Liquidity Alignment | [Liquidity Alignment](/concepts/liquidity-alignment/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Liquidity Conflict | [Liquidity Conflict](/concepts/liquidity-conflict/) | Sessions, SMT and timeframes | Added in v1.0 |  |
| Internal to External Transfers | [Internal-to-External Transfers](/concepts/internal-to-external-transfers/) | Liquidity | Present |  |
| External to Internal Transfers | [External-to-Internal Transfers](/concepts/external-to-internal-transfers/) | Liquidity | Present |  |

### The sixth library

Sessions, time, SMT and the multi-timeframe relationships had no library before the audit. They form the sixth
library, **Sessions, SMT and Timeframes** (`/sessions/`, 14 concepts in three families: time and sessions, SMT and
correlated markets, multi-timeframe liquidity). See [`sessions-library.md`](sessions-library.md).

## 2. Educational depth

Every concept page (`/concepts/<id>/`) carries the sections below. The concept's own content supplies the definition,
the objective, the mechanics and the condition notes; the study guide (`features/concepts/study.server.ts`) is built at
build time from the concept's clean generated example.

| Required | Where it is on the page | Coverage |
| --- | --- | --- |
| Definition | "Definition" (the concept's `## Definition`) | 172 / 172 |
| Institutional objective | "Institutional objective" (`## Institutional intent` and the classification's intent note) | 172 / 172 |
| Smart money narrative | "Smart money narrative": the clean example told step by step, with times, prices, ATR and R | 172 / 172 |
| Bullish example | Study example: the clean archetype in a bull market, with the concept's reliability there | 172 / 172 |
| Bearish example | Study example: the clean archetype in a bear market | 172 / 172 |
| Consolidation example | Study example: the clean archetype in a sideways market | 172 / 172 |
| Trending example | Study example: the clean archetype in a trending market | 172 / 172 |
| Volatile example | Study example: the clean archetype in a volatile market | 172 / 172 |
| Failed example | Study example: the failed archetype, in its curated condition | 172 / 172 |
| Trap example | Study example: the trap archetype | 172 / 172 |
| Multi-timeframe example | Study example: the multi-timeframe archetype | 172 / 172 |
| Real-market example | "Real-market example": timeframes, structure to mark, the session window, confirmation, entry, invalidation, and practice on the learner's own imported prices in Replay | 172 / 172 |
| Risk management example | "Risk management example": the clean example's entry, stop and target sized for a 10,000 USD account at 1% (direction, stop distance in ticks, position size, risk and reward in money and R), with the stop and management rules | 159 sized, 13 rule-based |

Each study example opens the examples tab on its cell (archetype and condition), where the chart is generated, checked
and narrated. The 13 concepts without a trade plan in their clean example (for example candle anatomy or liquidity
cascades) are context traded through a model: their risk section gives the stop rule and the sizing rule instead.

**Real prices.** The academy ships no historical market data, and no historical trade is invented. Every example is
generated and passes a QA check that the concept really happened on it; the real-market section is the walkthrough for
finding the concept on a live chart, and Replay plays the learner's own imported price history bar by bar.

## 3. Interactive learning

| System | Route | What it does |
| --- | --- | --- |
| Quiz system | `/practice/quizzes/`, `/practice/quizzes/play/`, `/practice/quizzes/result/` | Daily quiz (10 questions, the same all day), custom quizzes by library (10, 20 or 30, timed or not), questions mixed across concepts with shuffled answers, immediate feedback, saved attempts with a full review; module assessments use the same engine |
| Flashcard system | `/practice/flashcards/`, `/practice/flashcards/review/` | FSRS scheduling (ts-fsrs), six library decks, 15 new cards a day interleaved across concepts, learning steps, four ratings with their intervals, cram mode, keyboard shortcuts |
| Pattern recognition | `/lab/`, `/practice/drills/` | The Learning Lab's five exercises on generated markets, and ten focused drills with best scores |
| Simulator | `/simulator/`, `/replay/` | Six modes, the execution and evaluation engines, the debrief |
| Journal | `/journal/` | Entries, capture, CSV import, reviews, analytics, exports |
| Playbook builder | `/playbooks/` | Rules over a typed feature registry, versions, scans, checklists |
| Progress tracking | `/progress/`, `/profile/` | Mastery, statistics, streaks, achievements; quizzes, assessments, flashcard ratings and lessons feed it |
| Search | `/search/` and the command palette | Library and personal records, offline |
| Curriculum | `/learn/…` | Tracks, modules, lessons with checkpoints, module assessments, lesson progress |
| Chart Lab | `/chart/` | Any concept in any condition and archetype, with overlays, timeframes and the narrated replay |
| Settings | `/settings/` | Appearance, time zone, daily goal, trading and risk defaults, charts, backups, privacy |
| Artifacts | `/artifacts/` and its library, templates, builder, artifact page, history and export manager | 31 templates from the library and the learner's records, customized, generated, previewed, stored with revisions, exported and shared ([`artifacts.md`](artifacts.md)) |

## 4. Technical audit

| Check | Result |
| --- | --- |
| Placeholder routes | Fifteen placeholder pages (learn track, module, lesson and assessment; practice hub, quizzes, quiz player and result, flashcards and review, drills and drill player; search; settings; Chart Lab) replaced by their features; `RoutePlaceholder`, `WorkspacePlaceholder` and `ChartContextPreview` deleted |
| Content compiler | 172 concepts, 2,408 condition cells, 1,548 example slots, 880 questions, 691 cards, 172 glossary terms; guide chunks for all 172 concepts (six libraries and the catalog, about 520 KB gzip); 0 errors, 0 warnings |
| Compiler cache | Found in the re-audit: the guide chunks made the content compiler depend on the artifact and execution engines, which its up-to-date check did not cover. The check now fingerprints every folder the compiler imports from (all engines, config, lib, schemas), so editing any of them compiles again instead of keeping stale chunks; the output is unchanged |
| Determinism | All 17,388 example cells of the 138 earlier concepts are identical to the previous release, and all 21,672 cells are unchanged by the artifact system (fingerprint of bars, ground truth, narrative and QA) |
| Type check, lint, tests | `npm run check`: TypeScript strict, ESLint with zero warnings, 542 unit and component tests in 54 files |
| End-to-end | Playwright on the production build, desktop and Pixel 7: 122 tests, 111 passed, 11 skipped (tests that apply to one device only) |
| Build | Static export: 1,983 prerendered routes (1,979 HTML pages); the service worker precaches the shell (522 files, 3,859 KB gzip) |
| Links | 178,641 internal links and assets across the 1,979 pages resolve, and every `#` fragment names an element on its page |
| Dependencies | `npm audit`: no vulnerabilities; every imported package declared, none declared unused; unused source files removed (section 6) |
| Performance budgets | Every page and the precache within budget (`npm run perf:budget`); raises recorded as R80, R81, R92 and R93 in [`architecture.md`](architecture.md) |
| IndexedDB | Schema version 4 (33 tables): the artifacts, their revisions and the export log are new, and the upgrade from schema 3 is tested; quiz attempts, card states, review logs and lesson progress use the existing tables |
| PWA and offline | The shell is precached, with the artifact pages and the generator, PDF writer and exporters they load; practice chunks, guide chunks and the search index are cached on first use |
| Clean install | From the release archive in an empty folder: `npm install`, `npm ls` and `npm audit`, `npm run check` (542 tests), `npm run build`, the budgets, `npm run dev` serving 19 pages, and the whole Playwright suite on that build (111 passed, 11 skipped) |

## 5. Artifact generation (Phase 14 re-audit)

The artifact generation system joined version 1.0.0 before its release: the dashboard (`/artifacts/`), library,
builder, templates, history and export manager, 31 templates, and the documents, their revisions and the export log in
IndexedDB ([`artifacts.md`](artifacts.md) describes how it works). The master audit was then run again in full;
sections 1 to 4 hold the results of that run, and the table below records the six checks the request named.

| Check | How it was verified | Result |
| --- | --- | --- |
| All exports work | Unit tests build all 31 templates, from the compiled guide chunks and from empty and filled learner records, and render each one to PDF, HTML, Markdown and the artifact package, its datasets to CSV, and all of it to a ZIP. In the browser, Playwright downloads the PDF, Markdown, ZIP and package from the builder, imports the package back, exports two artifacts as one ZIP from the export manager and rebuilds a past export, identical byte for byte (SHA-256). | Pass |
| PDF generation works | All 31 templates were generated from the real content and written as PDFs: every file passes `qpdf --check`, pypdf reads its metadata, outline and pages, and the pages were inspected by eye (cover, linked contents, chapters, charts, tables, checklists, cards, statistics). The longest render, the 84-page PDF playbook, took 221 ms; the full ICT concept guide runs to 172 pages (483 KB). In the browser test the downloaded guide starts `%PDF-1.7`, ends with `%%EOF` and has more than 20 pages. The same revision always gives the same bytes. | Pass |
| Artifact storage works | IndexedDB schema 4 adds `artifacts`, `artifactRevisions` and `artifactExports` (33 tables). Repository tests cover revisions (the newest 25 kept), owner checks, the export log with page counts, and tombstones purged with their revisions and exports; the upgrade from schema 3 keeps every record, and backups carry the three tables. In the browser, a generated artifact appears in the library with its page count, revisions, export log and history. | Pass |
| Mobile export works | On the Playwright phone project (Pixel 7) a guide is generated, previewed and downloaded as a PDF, and a checklist PDF goes through the Web Share API: the share sheet receives one `application/pdf` file starting `%PDF-1.7`, and the export log records it as shared. The test stands in for the device's own share sheet and records what it was given. Phones that cannot share files download them instead. All seven artifact pages open on the phone viewport without console errors. | Pass |
| No build errors | `npm run build`: the content compile, the static export of 1,983 routes and the service worker, exit 0, in the working copy and from the release archive in an empty folder. | Pass |
| No TypeScript errors | `npm run typecheck` (TypeScript strict with `noUncheckedIndexedAccess`) and the type check inside `next build`: no errors; ESLint: no warnings. | Pass |

The PDF writer uses the five standard PDF fonts in WinAnsi encoding. Western European text and the usual typographic
marks are drawn as written; other accented letters lose their accents, and arrows and mathematical signs are spelled
out (`->`, `>=`). Other scripts (Arabic, Chinese, emoji) cannot be drawn: the export panel says how many characters
were left out, and the HTML export, which the browser can print to PDF, keeps every character.

## 6. Final integration and release verification

The last review of the release, across all fourteen phases and the audit above. Every result in this section comes
from a check that was run on the final source on 16 December 2026; where something could not be run here, the section
says so. The browser checks ran in Google Chrome, as a desktop (1280 × 800) and as a Pixel 7 (Playwright's emulation),
against the production build served with the release headers (`serve.json`).

### The eighteen release points

| # | Point | Checks run | Result |
| --- | --- | --- | --- |
| 1 | Every feature implemented | The route table against the pages (64 routes, 63 pages, none missing on either side; route metadata for every route; the 31 routes the navigation names all exist); no placeholder text in any of the 1,979 exported pages; the browser crawl (856 pages on a desktop, 187 on a phone); the whole Playwright suite | Pass |
| 2 | Every ICT and SMC concept included | The 77 requested concepts of section 1 resolve to 70 concept pages, all compiled; 172 concepts in six libraries | Pass |
| 3 | Engineered liquidity fully integrated | The 27 engineered-liquidity concepts each have examples, at least four questions and four flashcards, a lesson, search entries, a place in the artifact guides and Learning Lab exercises (the mitigation block had none; fixed, below) | Pass after fix |
| 4 | Complex candlestick examples in every module | `npm run content:qa -- --min 1`: all 21,672 example cells (172 concepts × 9 archetypes, among them complex, messy, advanced, multi-liquidity and multi-inducement, × 14 conditions) generated and passing their QA check. The crawl opened all 172 concept pages and all 187 lessons and found the generated example drawn and passing QA on each. Three of the 34 modules (Orientation and the two market-condition modules) had no chart in their lessons; fixed, below | Pass after fix |
| 5 | Bullish, bearish, consolidation and volatile conditions | Within that QA run, the bull, bear, sideways and volatile cells of every concept (6,192 cells) all pass; the condition pages and lessons draw an example pinned to their condition | Pass |
| 6 | All entry triggers | 41 entry triggers (structure shifts, liquidity events, PD array entries, candle triggers and the complete models) map to 51 concepts, all compiled and passing QA on all 126 cells; all 42 entry and A+ models carry an entry type, timeframes, a full checklist, stop, target and reward range; the execution engine's tests fill market, limit, stop and stop-limit orders, gaps and triggers included | Pass |
| 7 | Sweep, grab, reclaim and breakout comparisons | A browser test opens all six class pairs from the Compare page, on desktop and phone: both examples drawn and passing QA, all ten dimensions filled for both classes, both concept lists linked | Pass |
| 8 | Interactive charts | Browser tests: the examples tab across archetypes, conditions, narrative steps and deep links; the Chart Lab; lab rounds answered on the chart; the replay and simulator charts; the 359 examples the crawl drew | Pass |
| 9 | Learning Lab | Lab engine and run unit tests (task building, scoring, determinism); four browser tests per device: guides, a whole run resumed after a reload and reviewed, one round of every other lab, a broken link | Pass |
| 10 | Simulator | Execution, evaluation and session unit tests; five browser tests per device: free replay with a reload, guided scenario, prop challenge, gauntlet, backtest of imported CSV data | Pass |
| 11 | Trading journal | Journal engine, entry form and analytics unit tests; three browser tests per device: a trade logged, filtered, reviewed and exported; a history imported with its mapping kept; an example chart journaled | Pass |
| 12 | Playbook builder | Playbook engine and scan unit tests (rules, evaluation, versions, exchange, scans); two browser tests per device: a playbook built from a template, edited, saved, scanned, exported, imported and printed, then used in the journal and simulator | Pass |
| 13 | Progress tracking | Progress, mastery and capture unit tests; a browser test per device: learning recorded and shown on the progress page, home and the profile | Pass |
| 14 | Artifact Center | Artifact engine, template and storage unit tests (all 31 templates built and rendered); four browser tests on the desktop and three on the phone (section 5) | Pass |
| 15 | PDF generation and downloads | Unit tests render all 31 templates to valid PDFs; in the browser a guide downloads as a PDF of more than 20 pages, Markdown, ZIP and package files download, two artifacts export as one ZIP, a past export is rebuilt byte for byte, and Share hands a PDF to the share sheet | Pass |
| 16 | IndexedDB storage | Database tests (33 tables, upgrades from versions 1, 2 and 3 with data kept), the repository and backup tests; in the browser, work kept across reloads, and a backup, delete-everything and restore | Pass |
| 17 | Mobile navigation | A new phone test taps from the bottom bar through each hub to all 20 sections, out of the Trade Lab workspaces and into the five pages of the account sheet. It failed at first: no tap path led to Artifacts or Playbooks; fixed, below. The crawl found no page wider than a phone screen | Pass after fix |
| 18 | PWA installation | Chrome's own installability check (`Page.getInstallabilityErrors`) reports no errors; the manifest parses without errors; the service worker registers at `/` and controls the page; the icons are the sizes they declare; the offline browser test passes; the preview server sends the documented headers, redirects `/learn` to `/learn/` and returns 404 for unknown paths | Pass |

### Dependencies, imports, routes and configuration

| Check | Result |
| --- | --- |
| Installed packages | `npm ls` reports no missing or invalid packages (npm marks two optional WebAssembly packages of `sharp` as extraneous; a clean install shows the same) |
| Vulnerabilities | `npm audit`: none. A moderate advisory in `semver`, used only by development tools, was fixed by `npm audit fix` |
| Declared and imported packages | Every imported package is declared; `immer` was declared but never imported and was removed |
| Imports | TypeScript and ESLint (with the layering rules) pass; an import-graph scan found twelve source files nothing imported (unused view-model types from the first phases, a scroll area, an evidence meter, a query notice and an invariant helper) and they were removed, with the evidence meter's now unused props type. Two files are reached without a static import and stay: the CSV import worker (loaded with `new URL`) and the chart engine's type index |
| Routes and links | Route table, pages, metadata and navigation agree (above); 178,641 internal links and assets across the 1,979 exported pages resolve, every `#` fragment names an element on its page, and the crawl checked the links on each rendered page as well |
| Configuration | `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, `playwright.config.ts`, `serwist.config.mjs`, the manifest and `serve.json` read and exercised by the runs above. The two GitHub workflows could not be run here; every command they run was run locally, and the QA workflow's cell count and duration were brought up to date |

### Issues found and fixed

1. **Mobile navigation.** On phones and tablets, where the sidebar is hidden, nothing linked to the Artifact Center or to
   Playbooks. Home now links to Artifacts and the journal's header to Playbooks; the phone test covers every section.
2. **Lessons without a chart.** The orientation lesson now opens a complex generated market, and every market-condition
   lesson draws the condition's showcase example, shared with the condition pages.
3. **Engineered mitigation blocks** had no Learning Lab exercise, because every lab needed a liquidity take and a
   mitigation block takes none by definition. The draw, plan and grade labs now also start from a structure break;
   every other concept's labs are unchanged (all 1,548 curated examples were rebuilt and compared), and all 172 concepts
   now have a lab.
4. **A placeholder fallback.** The comparison pages could still print "Example coming with the … concept"; a missing
   example now fails the build instead.
5. **Pages without a main heading.** The crawl found six pages with no level-one heading: onboarding, and the journal
   entry and playbook pages when nothing is chosen or the record is missing. Each now has one, rechecked on both
   devices.
6. **Dead code and packages.** Twelve unused files and the unused `immer` package removed; the `semver` advisory fixed.
7. **Stale documentation.** The deployment guide (concept count, library indexes, the QA run's length, what is stored),
   the QA workflow's comment, the Learning Lab guide (lab support, the mitigation block) and the progress guide's test
   notes now match the release.

### What was not run here

- **Other browsers and real devices.** The browser tests and the crawl ran in Google Chrome only, the phone as Chrome's
  Pixel 7 emulation. Safari and Firefox, a physical phone's own share sheet and the operating system's install prompt
  were not available; the share sheet was stood in for, and installability was checked by Chrome itself.
- **GitHub Actions.** The workflows need GitHub's runners; their steps were run locally instead.

### Final runs

| Run | Result |
| --- | --- |
| Content compile and scenario QA | 0 errors, 0 warnings; 21,672 of 21,672 cells pass (`--min 1`) in about 7 minutes |
| `npm run check` | TypeScript strict, ESLint with no warnings, 542 unit and component tests in 54 files |
| `npm run format:check` | Clean |
| `npm run build`, `npm run perf:budget` | 1,983 routes, 1,979 HTML pages; all 55 page budgets and the precache (522 files, 3,860 of 3,900 KB) within budget |
| Link check | 178,641 internal references, none broken |
| Browser crawl | 856 pages on a desktop and 187 on a phone: no console or page errors, no failed requests, no link to a missing page, nothing wider than the phone's screen, and every concept page and lesson (359) with its generated example drawn and passing QA. Its one finding, the six pages without a main heading, was fixed and those pages crawled again on both devices |
| Playwright, desktop and Pixel 7 | 122 tests on the clean install's build: 111 passed, 11 skipped (tests that run on one device only) |
| Clean install from the release archive | From the archive in an empty folder: `npm install`, `npm ls` and `npm audit` (no problems, no vulnerabilities), `npm run check` (542 tests), `npm run build`, the budgets, `npm run dev` serving 19 pages (home, sessions, a concept, quizzes, flashcards, search, settings, the Chart Lab, a track, five artifact pages, onboarding, the journal, playbooks, the orientation lesson and a condition lesson), and the whole Playwright suite above. The one code change after that run, removing an unused type, was checked again there with `npm run check` |
