# Review after Phase 10 (v0.10.0 → v0.10.1)

Everything built through Phase 10 was reviewed before the next phase: the source tree of v0.10.0 (517 TypeScript files
in `src/`, `scripts/` and `tests/`), the 1,429-page static export, all 17,388 generated example cells, and the
simulator at run time. This is the third review, after [the one that followed Phase 5](phase-5-review.md) and
[the one that followed Phase 8](phase-8-review.md). It concentrated on what Phases 9 and 10 added: the Learning Lab,
the simulator with its execution and evaluation engines, and the CSV importer. It also re-measured the items the
earlier reviews deferred. The resulting architecture is recorded in [`../architecture.md`](../architecture.md).

**How it was checked**

- **Imports.** The import graph was built with the TypeScript compiler API, keeping runtime and type-only edges
  apart. It was checked for:
  - cycles;
  - unreachable files;
  - unused exports;
  - dependencies;
  - barrels reached from client code;
  - the modules each simulator page loads at first paint and on demand.
- **Routing.** The route registry was checked against `src/app/`. Deep links to the new query-driven routes were
  followed through onboarding. Reachability of every Trade Lab page was checked from the navigation on each screen
  size.
- **Smoke run.** 45 page types, plus a simulator session and its debrief, were opened on a desktop and a phone
  profile. Console errors, failed requests and hydration warnings counted as failures. A session was also started
  online, then reloaded, played, ended and debriefed offline.
- **State.** The session controller, its storage and the lab player were read for state that could be lost or
  overwritten: reloads, two tabs, markets changing under the ticket, and profile switches. The suspects were then
  confirmed in unit tests.
- **Duplication.** The repeated-block scan of the earlier reviews was run, then its matches were read, together with
  the formatters, the session times and the engines' shared helpers.
- **Performance.**
  - Gzip JavaScript per page and the service worker's precache.
  - Main-thread time, long tasks, frames and IndexedDB writes while a session plays, on desktop and with 4× CPU
    throttling, at the top speed.
  - The heaviest live view: a five-day backtest of imported 1-minute data on the 1-minute chart.
  - The importer's cost for the largest file it accepts.
- **Engine safety.**
  - A fingerprint of every example cell was taken before and after the changes: identical for all 17,388 cells.
  - The lab's round cells and the simulator's market draws were compared for 300 seeds: also identical.

Severity is graded as in the earlier reviews:

- **High:** a defect a visitor can hit today.
- **Medium:** a latent defect, a trap for the next phase, or a measurable cost.
- **Low:** tidiness.

Finding ids continue from the second review.

## Summary

| Category | Findings | Fixed in v0.10.1 | Deferred |
| --- | --- | --- | --- |
| Missing files | 3 | 3 | 0 |
| Broken imports | 1 | 1 (a guard; nothing was broken) | 0 |
| State | 5 | 5 | 0 |
| Routing | 1 | 1 | 0 |
| Component duplication | 4 | 4 | 0 |
| Performance | 4 | 4 | 0 |
| Outside the code | 1 | 1 | 0 |
| **Total** | **19** | **19** | **0** |

The one High finding is a familiar one: phones could not reach Phase 10's work from the navigation. The second
review's RO2 was the same failure for the libraries, and the cause was the same: navigation tests did not cover
phones for these pages (RO5).

Three of the five Medium findings are about state and performance in the simulator and the lab:

- A session or lab run played in two tabs lost moves or rounds without saying so (ST9).
- Playing a long session cost the main thread in proportion to the bars on the chart (PE10).
- Importing a large CSV file blocked the page while it was read and checked (PE13).

The other two: the session controller had no unit test (MF12), and Next.js had published a security release the
project did not have yet (OC1).

The items deferred by the earlier reviews remain with their phases (section 8). One of them moves: the realizer split
(PE6) was planned with "Chart engine, Chart Lab and Replay", and replay was built without it.

## 1. Missing files

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| MF12 | The session controller had no unit test. It saves, resumes and coalesces the clock, and it is the only state machine in the simulator. Only the end-to-end tests exercised it, and they cannot reach two tabs or a reload between a fill and its save | Medium | Fixed. `tests/unit/session-controller.test.ts` covers four cases: resume with the clock, position, trades and scores; one save per flush with its snapshot; an ended session; and two tabs. The controller takes an optional market loader (`ControllerDeps.loader`), so tests give it a market without the library or the worker. The fixture that builds a session on a curated example moved to `tests/helpers/simulator.ts`, which the evaluation tests now share |
| MF13 | `src/features/replay/` was still the Phase 2 placeholder, a replay store contract with bookmarks, event jumps and its own speeds. R35 made replay the simulator's free-replay mode, so the folder described a feature that will not exist | Low | Removed. The data model index was regenerated. The chart engine's replay contract (`chart-engine/replay/types.ts`) stays with the chart-engine phase |
| MF14 | Several notes no longer matched the code. The architecture's layer diagram listed the engines as "scenario generator, setup grader, taxonomy". The scenario client said the app shell forwarded its status, but `useScenario` did. The import form said the parser loaded with a file | Low | Fixed with the changes below |

Checked and complete:

- The 52 registered routes have their 51 page files (the glossary and its terms share one).
- All 138 concepts have their overview and seven tabs, and the export has all 1,429 pages.
- The compiler reports 0 errors and 0 warnings.
- `docs/simulator.md` and the Phase 10 rows of the folder guide match the files.
- The v0.10.0 package held no compiler caches or build output.

## 2. Broken imports

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| BI9 | Nothing stopped client code from value-importing the barrels of the execution, evaluation or importers engines. The importers barrel brings Papa Parse. No page did so, but the content schemas imported `ORDER_TYPES` through the execution barrel, so the content compiler loaded the whole execution engine. The rule that keeps build-time modules out of the browser also skipped features' `lib/` folders, which are client code (the simulator's controller lives there) | Low | Fixed as a guard. A lint rule like R22 refuses value imports of the three barrels from client code, and the client rules now cover `src/features/*/lib/**`. The schema imports the order types by file |

Checked and unchanged since v0.8.1:

- There are no runtime cycles, and there is the same single type-only cycle.
- No file is unreachable that was not already kept on purpose (the Phase 2 contracts and foundation modules).
- The 676 exports without an importer (646 before) are almost all props types, engine vocabulary and the engines'
  public functions.

What each simulator page loads matches the design:

- The generator, the realizer, the chart and the importer load on demand.
- The session page carries the execution engine and the process scoring, about 110 KB of source.

## 3. State

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| ST9 | Nothing coordinated two tabs on one session or one lab run. In the simulator, the log's sequence check refused the second tab's saves. That tab kept playing under "This session could not be saved", and every move it made was dropped. In the lab, the last tab to answer wrote the whole run, so rounds answered in the other tab were lost without a word | Medium | Fixed with optimistic concurrency (R38). The simulator stops the tab that is behind, under "Playing in another tab". Its "Continue here" reloads the saved state and takes the session over; the other tab then stops at its next save. Lab saves are conditional on the round count (`labRuns.saveRound`), and a refused answer says that the run went on elsewhere. Unit tests cover both. Cross-tab locks (Web Locks) were not needed: nothing is overwritten, and the tab that is behind finds out at its first save |
| ST10 | Process scores lived only in the page. After a reload, a running session's average in the session list counted only the trades closed since the reload. The position panel lost the scores of earlier trades. The debrief corrected the average, but only once opened | Low | Fixed. Each trade's score is saved with the session's result (`processScores`) and restored on resume. Trades of the current market saved without one (by v0.10.0) are scored again. The debrief writes back every score |
| ST11 | The order ticket's draft and the price being picked outlived the market. The next market started with the previous one's prices: a new trading day in a challenge, or another instrument in a gauntlet (a EURUSD limit price on NQ) | Low | Fixed. The draft and the pick belong to the market they were made on |
| ST12 | The debrief did not warn when a session's markets came from an earlier generator version. The session page and the lab's run review do (R27). A regenerated market can differ from the one traded, so the review could disagree with the trades | Low | Fixed. The debrief shows the same notice |
| ST13 | The workers store's view of the scenario worker came only from concept pages (`useScenario`). The lab and the simulator called the worker client directly, and the client's comment credited the app shell | Low | Fixed. `components/charts/scenario-request.ts` is the app's one entry to the scenario client and forwards its status. Concept pages, the lab and the simulator all use it |

Checked and correct:

- A session resumes from its snapshot and the events after it, even when the snapshot was written by an older save.
- Each tab's sessions belong to the active profile. A profile switch makes a new controller, which does not find
  another profile's session and says so.
- Leaving or hiding the page saves pending events (`pagehide`, `visibilitychange`).
- A gauntlet keeps its clock running in a hidden tab at the browser's throttled timer rate, as designed.
- Backups, restores and profile deletion cover the sessions, their logs and imported data, chunks included.

## 4. Routing

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| RO5 | Phones could not reach the Simulator or Replay from the navigation. The bottom bar's Trade Lab opens the Chart Lab placeholder. The tabs that lead to Replay and the Simulator are hidden below 768 px, and the placeholder linked neither. Home linked the Chart Lab placeholder rather than the Simulator. The badge for an open session pointed phones at a page with no way to it. In the smoke run, both pages were "not reachable from /chart/" on the phone profile | High | Fixed (R37). The workspace tabs show on every screen; on phones they replace the visible title, which stays for screen readers. The Chart Lab lists the Trade Lab's working tools ("In the Trade Lab now"), and Home links the Learning lab and the Simulator. `tests/e2e/navigation.spec.ts` walks Trade Lab → Chart Lab → Replay → Simulator on both profiles |

Checked and correct:

- Deep links survive onboarding: `/simulator/session/?id=`, `/simulator/debrief/?id=`, `/replay/` and a lab run's
  link with its settings. A path that matches no route is refused.
- The smoke run over 45 page types, a session and its debrief found no console error, failed request or hydration
  warning on either profile, apart from the intended 404.
- Offline:
  - A session started online reloads, plays, ends and opens its debrief.
  - Replay, the simulator home and the lab player open from the precache.
  - The links' prefetches fail offline (29 console errors in the run). Navigation then falls back to full page
    loads, which the service worker serves. This was so before and is unchanged.

## 5. Component duplication

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| DU15 | The New York sessions were re-encoded as minute literals in four places in Phase 10's code. The session profile already holds them. The copies were: the workspace's session names, the process check's trading windows, the debrief's breakdown windows, and the clock's session opens for "skip to the next session". The breakdown's names already differed from the workspace's ("New York" against "New York AM") | Low | Fixed (R42). `sessionAt`, `inTradingWindow` and `sessionOpenMinutes` in the session clock read the profile's windows. A profile with other hours now moves all four together |
| DU16 | There were three formatters for R multiples: the shared `lib/format` wrote "+1.50R", the simulator "+1.50 R", and the debrief "+0.00 R" for zero. There were five for prices: the shared one, the lab feature's, the lab engine's, the ground truth's, and an unused one in the execution engine. The simulator also formatted money with its own code, with a hyphen for minus where the shared formatter uses a true minus | Low | Fixed (R43). `engines/core/format.ts` holds the house style for numbers the engines write into text, and `lib/format` follows it (a space before R and a true minus). The simulator's money, R and percent helpers delegate to `lib/format`, and the lab feature uses the core price formatter |
| DU17 | The engines repeated small helpers. The Intl time-zone offset was computed twice (importer and market clock). The empty bar columns were built twice (importer and bars). The scope filter and the seeded shuffle were written twice (the lab's rounds and the simulator's markets) | Low | Fixed: `core/zones.ts` (`zoneOffsetAt`), `emptyColumns`, `inScope` and `Prng.shuffle`. The lab's round cells and the simulator's market draws are identical for 300 seeds, and the fingerprint is unchanged |
| DU18 | Smaller repeats in the interface. The challenge outcome badge was written three times (end card, debrief, session list). The missing-session notice was written twice (session and debrief routes). The market-condition select was written twice, across two features (lab and simulator setups) | Low | Fixed: `ChallengeBadge`, `MissingSession`, and `components/domain/market-condition-select.tsx` for the shared select |

The realizer's internal repetition was also seen and left alone; it goes with its split (PE6).

## 6. Performance

JavaScript loaded on first paint, gzip level 9, modern browsers:

| Page | v0.8.1 | v0.10.0 | v0.10.1 | Budget |
| --- | --- | --- | --- | --- |
| Home, Learn | 297.7 KB | 298.3 KB | 298.4 KB | 310 KB |
| Library index | 301.6 KB | 302.2 KB | 302.3 KB | 315 KB |
| Concept overview | 324.1 KB | 324.1 KB | 324.5 KB | 335 KB |
| Settings › Data and storage | 353.7 KB | 354.4 KB | 354.8 KB | 370 KB |
| Lab player | — | 301.3 KB | 302.2 KB | 345 KB |
| Simulator home | — | 326.1 KB | 327.7 KB | 340 KB |
| Simulator session | — | 330.8 KB | 331.4 KB | 345 KB |
| Simulator debrief | — | 312.2 KB | 313.6 KB | 330 KB |
| Replay | — | 303.4 KB | 303.9 KB | 320 KB |
| Service worker precache | 1,875 KB | 2,276 KB | 2,292 KB | 2,450 KB |

Where the increases come from:

- **Simulator pages (+0.5 to +1.6 KB):** the shared formatters, the condition select and the import's options. The
  import worker's client and the chunking load with a file.
- **Concept pages (+0.4 KB):** the one entry to the scenario client.
- **Precache:** gains the import worker.

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| PE10 | Playing a session redid work over every bar on the chart at each clock tick (ten a second). The bars were copied, the annotation layer rebuilt its time map, and the fill markers were set again, which makes the markers plugin read the series' whole data. Lightweight Charts' own work per update also grows with the bars. Measured on a five-day backtest's 1-minute chart (about 10,000 bars) at 16 bars a second, two runs: 72–82% of the main thread with 4× CPU throttling, with long tasks up to 94 ms, and 18–21% on desktop | Medium | Fixed (R40). The live chart keeps the newest 2,000 bars of its timeframe and drops the oldest 500 at a time; that drop is its only full redraw (`viewBars(…, window)`). Markers are set only when they change. Afterwards, on the same data and side by side with v0.10.0: 51–55% with 4× throttling (script time −45%, no long tasks), 13–15% on desktop, and a heap about a quarter smaller |
| PE11 | Each save wrote the session header twice. The event append rewrote it to move `lastSeq`, then the update wrote the snapshot, making 18 header writes in 20 seconds of play | Low | Fixed (R39). One transaction appends the events and writes the header they lead to (`appendEvents(events, patch)`), halving the writes. It is also the write that can be refused when another tab has moved on (ST9) |
| PE12 | The navigation badges read four tables in one live query. Every save of a playing session (every two seconds), in any open tab, re-ran the 400-day streak scan | Low | Fixed. There is one live query per table; a session save re-runs only the count of open sessions |
| PE13 | CSV import ran on the main thread. For the largest file the importer accepts (500,000 rows, 25 MB), the steps measured 0.7–0.85 s to read, 0.6–0.9 s to check, and 0.2–0.3 s for chunking with the checksum. Each step was one long task, and they take about four times longer on a mid-range phone | Medium | Fixed (R41, revising R36). The import worker reads and checks the file and computes the checksum. The page holds a preview and the checked bars, which are transferred rather than copied. The parser and Papa Parse never load in the page, except in the fallback for browsers without workers. Afterwards, checking and saving the largest file make no long task. Reading cannot be measured the same way: the test harness's own hand-over of a 25 MB file blocks the page for about 3 s, and that is not the app's |

Re-measured items from the earlier reviews:

- **PE3 remains.** The three navigations take 36 KB of a concept page's 125 KB of HTML.
- **PE4 remains.** Dexie still loads before first paint on content pages.
- **PE6 remains.** `realize.ts` still has 4,051 lines. Replay was built without the split, so it moves to the chart
  engine phase.
- **PE8 remains.** 920 pages carry the scenario inputs.
- **PE9 remains.** The compiler has 1,430 lines (1,370 in v0.8.1), plus the lab stage in its own module (154 lines).

Measured, not findings:

- Playing generated markets on the 5-minute chart at 16 bars a second keeps 60 frames a second with no long task. It
  costs 17% of the main thread on desktop and 47% with 4× throttling.
- A session keeps each market it opened in memory, about 0.5 MB each; a 20-day challenge holds about 10 MB.
- The debrief regenerates each opened market in the worker, with its progress shown.
- Importing 21,600 rows takes about a second.

## 7. Outside the code

| # | Finding | Severity | Resolution |
| --- | --- | --- | --- |
| OC1 | Next.js published its December security release on 15 December 2026 as 16.5.2. It fixes eight vulnerabilities, high severity among them, in 16.0.0–16.5.1. The project was on 16.5.1, and the README's Versions section was still waiting for the release | Medium | Fixed. `next` and `@next/eslint-plugin-next` were updated to 16.5.2 and rebuilt. A static export serves no route handlers, which removes several of the advisories, but the client router ships in every page. The README now records the update |

- `npm audit --omit=dev` finds no vulnerabilities.
- Patch releases are out for `motion`, `@hookform/resolvers`, `vite` and `tw-animate-css`, none of them for security.
  They wait for the next phase's dependency update.

## 8. Deferred items by phase

| Phase | Items |
| --- | --- |
| Practice | MF8 runtime content chunks and `ContentLoader`, with the scenario inputs among them (PE8); ST5 saved answers, including the grading questions; PE9 split the compiler |
| Curriculum and lesson player | MF9 modules and lessons that place all 138 concepts on the ten tracks |
| Chart engine and Chart Lab | PE6 split the realizer (previously planned with replay) |
| Hardening | PE3 one navigation per breakpoint; PE4 deferred profile boot; budgets back toward the blueprint |

## 9. Verification of v0.10.1

| Check | Result |
| --- | --- |
| `npm run check` (types, lint, unit and component tests) | Passes: 36 test files, 309 tests |
| `npm run build` | 1,429 pages; the service worker precaches 323 files |
| `npm run perf:budget` | All 21 pages and the precache within budget |
| `npm run test:e2e` (desktop and phone) | 78 passed, 8 skipped by design. One run made while heavy measurements loaded the machine missed the glossary search after going back; that test passed alone three times and in a clean full run on Next.js 16.5.2 |
| Example fingerprint, all 17,388 cells | Identical to v0.10.0, so `GENERATOR_VERSION` stays 1.6.0 |
| Lab round cells and simulator market draws, 300 seeds | Identical to v0.10.0 |
| Compiled content | Identical to v0.10.0 apart from build timestamps and the QA cache's keys, which include the lab engine's source hash; the cached results themselves are identical |
| Clean install from the package | `npm ci`, check, build and budgets pass |
