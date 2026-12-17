# Simulator (Phase 10)

The specification lists the simulator as replay mode, fully functional simulations, trade execution, risk management,
professional prop-firm training and "all simulators". Blueprint §14 designed it: a session manager over an
event-sourced log, a market clock, order management with brackets, a fill engine with session-aware costs, positions
and an account, risk sizing, a prop-rules engine, process-first evaluation and a debrief. This phase builds all of it.

Sessions trade **generated markets** (the scenario engine's, regenerated from their cell, so every market has ground
truth) or the learner's **own imported data**. Every trade is scored on its process against what the market was built
to do, separately from what it made.

## Modes

| Mode | Markets | Clock | Rules | Notes |
| --- | --- | --- | --- | --- |
| **Free replay** | one, from every library, one library or one concept (137 concepts: those in the runtime chunks) | from the open of the setup's trading day (17:00 New York the evening before its take) to the end of the data | optional | `/replay/` starts the same session |
| **Guided scenario** | one | the same; stops at each turn of the market's story (its narrative steps) with what just happened | none | liquidity levels shown by default |
| **Prop challenge** | 5, 10 or 20 trading days, one market a day, concepts with a setup only | the setup's trading day, 17:00 to 17:00 New York | required (a preset) | the balance and the rules carry across days; a card between days |
| **Gauntlet** | 3, 5 or 10, concepts with a setup only | from 90 minutes before each take to an hour after its setup has played out | optional | plays on its own; cannot be paused, stepped or skipped |
| **Backtest** | a range of imported data: 1, 2, 3 or 5 trading days from a chosen day | bar by bar | optional | three days of history before the range |
| **Decision drill** | — | — | — | the Learning Lab's rounds (Phase 9); the simulator links there |

Markets are drawn from the session's seed with the lab's levels (foundation, standard, institutional archetypes) and a
fixed or random market condition, so the same settings draw the same markets. "Concepts with a setup" are those whose
recipe has an entry (a retrace after the take): the 122 that support the lab's plan exercise. The debrief's
**Again with new markets** draws a new seed from the same concepts; a backtest plays the same bars again.

## Trading

| | |
| --- | --- |
| Order types | market, limit, stop, stop-limit; good until cancelled or for the trading day |
| Brackets | every entry carries a stop and one to three targets with shares of the position (100, 50/50, 50/25/25 by default); the stop and targets go live when the entry fills; one-cancels-other: the stop cancels the targets, a target shrinks the stop to what is left, the last target cancels the stop |
| Positions | one at a time, one working entry at a time (a new order replaces the working one, keeping it if the replacement is refused) |
| Sizing | by risk (0.25, 0.5, 1 or 2% of the balance, rounded down to the instrument's step, with a warning when the smallest size risks more) or by size |
| Managing | move the stop (by typing or tapping the chart; it must stay beyond the price), break-even, move or cancel a target, close at the market |
| Prices | the chart shows bids; the ask line is drawn; buys fill at the ask. Every price is rounded to the instrument's tick |
| Clock | play (1 to 16 chart bars a second), step one chart bar, skip to the next session open (Asia, London, New York, New York PM) or an hour; any timeframe from 1 minute to daily, the last bar still forming; Space, → and N |

Every order the engine refuses comes back with the reason in a sentence ("A buy limit goes below the ask (1.08512); for
a buy above it, use a stop order"), and the ticket's preview is the engine's own bracket for the current quote: size,
money at risk and each target's reward in R.

### How orders fill

The clock plays the finest bars (1-minute bars for generated markets, the imported file's own bars) whatever the
chart shows, so orders fill in the order price reached them. Inside each bar:

1. The gap from the previous close to the open comes first: an order it crosses fills at the open (a stop at the open
   plus slippage, a limit at its price or better), and the bracket of an entry filled there is checked at once.
2. The path runs open → low → high → close for an up bar and open → high → low → close for a down bar; the
   **conservative** model visits the extreme against the position (or the working entry) first.
3. Stops fill at their price plus slippage; limits at their price, only when the bid trades a tick through it
   (`through`) or touches it (`touch`); a stop-limit becomes a limit when its stop trades.

| Preset | Spread | Slippage (stops and market orders) | Limits | Commission |
| --- | --- | --- | --- | --- |
| **Realistic** (default) | by session: FX 0.2 pips, 0.6 in Asia, 3 at the 17:00 rollover; index futures 1, 3 and 6 ticks; gold $0.12, $0.30, $0.80; ×3 within 5 minutes of high-impact news | 1 tick + 3% of the 1-minute ATR, ×4 around news | through | $3.50 a lot (FX, metals), $2 a contract (index futures), each fill |
| **Conservative** | as realistic | 2 ticks + 6% of the ATR | through; adverse extreme first | as realistic |
| **Ideal** | none | none | touch | none |

Costs are raw-spread account costs, the kind prop firms use. A first build used 0.8-pip FX spreads with commission (a
standard account's spread and a raw account's commission together); only 18 of 39 model entries of the entry and A+
models filled at their exact level. With raw spreads 30 of 39 fill under the realistic preset and 38 of 39 under the
ideal one; the misses are limits whose bid touched the level by less than the spread, which is how limits miss.

## Prop-firm rules

Generic rule sets modelled on common evaluation programmes, named by what they are, not by any firm:

| Preset | Target | Daily loss | Maximum drawdown | Minimum days | Also |
| --- | --- | --- | --- | --- | --- |
| One-step evaluation | 10% | 4% of the day's starting balance | 6%, trailing the equity high-water mark until the floor reaches the starting balance | 3 | best day at most 50% of the profit; no weekend holding; 2% risk a trade at most |
| Two-step evaluation, phase 1 | 8% | 5% | 10% from the start | 4 | 2% risk a trade at most |
| Two-step evaluation, phase 2 | 5% | 5% | 10% from the start | 4 | 2% risk a trade at most |
| Funded account | — | 5% of the day's higher of balance and equity | 10% from the start | — | no new trades 2 minutes either side of high-impact news; no weekend holding; 1% risk a trade at most |

- Equity is checked at every bar's worst price for the open position (after its entry, when it opened in that bar)
  and after every fill. Touching the daily-loss or drawdown floor closes the position where equity met the floor
  (inside the bar), cancels working orders, fails the challenge and ends the session.
- The high-water mark is equity at each bar's close; the trailing floor follows it.
- Each challenge day's market ends at 17:00 New York, where an open position closes (prop accounts that allow holding
  overnight are modelled day by day).
- A challenge passes when the balance reaches the target with no position open, enough trading days (days a position
  was opened) and the consistency rule met; at the last day's end it has passed or failed. Ending early abandons it.
- An order over the maximum risk a trade is refused, and so is a stop moved past it. Holding over a weekend (a break of
  more than 36 hours) closes the position at the last price before it, recorded as a rule event. Orders inside a news
  window are refused; fills there are recorded.
- The account panel shows each rule as a gauge: how much of each limit is used, how far the target is.

## Evaluation and the debrief

Each closed trade is checked against the setup its market was built around (Blueprint §14.4), read from ground truth
by `setupFacts`: the main take and the extreme it printed, the displacement that confirmed it, the model's own trade
(entry, stop, target) and the liquidity the move delivered to.

| Check | Weight | Passes when | Mistakes it can tag |
| --- | --- | --- | --- |
| Context | 20 | the trade is in the setup's direction, after the take began and before the move delivered | against the setup, chasing |
| Timing | 15 | after the take finished and the displacement confirmed it; in a killzone; not within 5 minutes of high-impact news | entering before confirmation, outside the killzones, into news |
| Location | 15 | at the model's entry, or in the half of the leg from the take's extreme | chasing the move |
| Stop | 15 | beyond the model's stop (or the take's extreme), and not over 2.5 times the distance it needs | stop inside the setup |
| Target | 15 | at the liquidity the move was drawn to (short of it is fine at 2 R or more) | targets short of or past the liquidity |
| Risk | 10 | the planned risk (up to 1.1×), and no larger trade within 15 minutes of a loss | oversizing, revenge trading |
| Management | 10 | the stop never widened; no break-even before 1 R; no exit by hand at under half the plan when price went on to the target | moving the stop away, break-even too early, cutting winners short |

The total is the weighted share of the checks that could be made: imported data has no ground truth, so a backtest's
trades are scored on risk, the target's reward and management; a trade against the setup leaves its location and stop
unjudged and has its target scored on reward. **Good process** is 70 or more, and each trade lands in one of four
quadrants: good process and a win (earned), good process and a loss (a normal loss), poor process and a win (lucky),
poor process and a loss.

The debrief (`/simulator/debrief/?id=`) shows the result in R and money, trades, win rate with its sample size and
95% Wilson interval, average process, expectancy, profit factor and the deepest drawdown in R; the equity curve; the
four quadrants; the costliest habits (net R of the trades with each mistake); every trade in review on its market
with the ground truth revealed, its fills, its levels, the process checks with their reasons and the key moments in
time order; the setups each market offered, taken or not, with what the model's trade did; and a journal draft in
Markdown to copy. Since v0.11.0 each trade in the debrief has a **Journal** button, and **Add all to the journal**
adds every trade not yet there: the entry gets the trade's fills, stop, targets, costs, process score, mistakes,
excursions and a chart snapshot, and its context (session, condition, classification, HTF bias, draw, PD array, entry
timing, stop placement) from the market's ground truth. A trade already in the journal links to its entry instead. The
capture code loads with the first tap ([`journal.md`](journal.md), R49).

**Trading by a playbook** (v0.12.0, R66, [`playbooks.md`](playbooks.md)). The setup form offers the profile's
playbooks at their current versions. With one chosen, the ticket shows the version's checklist above the order, and
an entry is refused until every item is ticked, unless "Place it against the plan" is ticked on purpose. Guided
scenarios, free replays and backtests also show the version's rules read on the market at the clock (what has formed
by then, and the ticket's own prices); challenges and gauntlets read the rules only when the order goes in, so the
reading does not tell the trader what to see. Each entry's check (the ticks and their share, the rules' verdict and
the conditions failed, the override) is kept with the session by the entry order's id, saved with the result as the
session goes and restored on resume; a trade finds its check through its first entry fill. The debrief adds a
playbook section (trades that followed the plan and against it, with their R, and the checklist's average share) and
a Plan column; a journaled trade carries the version and its ticked checklist, and `trade.closed` names the version.
The gate and the market reading load only in a session traded by a playbook.

## Sessions

- **Event log.** A session is a header record (`simSessions`) and an append-only log (`simEvents`): every command
  returns events that record facts (a fill at its price, a closed trade with its excursions), and the state is their
  fold, so a folded log equals the live state. Consecutive clock moves are coalesced (each carries absolute values);
  orders, fills and trades are written at once, clock moves every two seconds. Each save is one transaction: the
  events and the header they lead to (the snapshot of the state, the status, and the result with every closed trade's
  process score). A session resumes from its snapshot and the events after it, from the same link, with its scores.
- **Two tabs.** A save whose events do not follow the stored log is refused: the session was played on in another tab
  or window. The tab that is behind stops ("Playing in another tab"); **Continue here** loads the session as saved and
  takes it over, and the other tab stops at its next save. Nothing is overwritten.
- **Without a profile** sessions live in the tab and end when it reloads; the pages say so.
- **Learning record.** Each closed trade is a progress event (`verb: traded`, `objectType: trade`, source
  `simulator`, the concept, archetype, condition and timeframe, the process score as the result) and a `trade.closed`
  app event. The progress page's simulator statistics read these trades, a trade at a process of 70 or more is right
  evidence for its concept's mastery, and ten at an average of 80 make a mastered concept institutional
  ([`progress.md`](progress.md)). An ended session asks the tracker to look again (challenges, gauntlets).
- **Markets** are regenerated from their cell (`generatorVersion` is recorded; a session begun on an older generator
  says its markets may differ). The instrument a seed chose is recorded when the market opens.

## Imported data

`Your data` on the simulator's home imports a CSV of bars: MetaTrader exports (tab-separated, `<DATE>` and `<TIME>`
columns, UTF-16 or UTF-8), TradingView, cTrader and HistData files (semicolons, compact `20250114 170000` times).
The importer runs in its own worker, started when a file is chosen, so a large file never freezes the page: the worker
keeps the file's rows and sends the page a preview, then the checked bars (transferred, not copied) with their
checksum; browsers without workers run the same steps in the page. It detects the delimiter, a header and the decimal
separator, guesses the
columns and the time format (Unix seconds or milliseconds, year-month-day with an optional offset, day-month-year,
month-day-year, compact), places wall-clock times in the file's zone (UTC, broker time, New York, London, Central
Europe, Chicago, Tokyo; daylight saving included), checks every bar (a high below the low is refused; a high or low
inside the open or close is widened and counted), sorts and drops repeated times, detects the base timeframe (1, 5 or
15 minutes, 1 or 4 hours, daily) and reports gaps other than weekends. The bars are stored with the profile in chunks
of 20,000 with a checksum. Files up to 40 MB and 500,000 rows.

## Pages

| Route | Layout | What it does |
| --- | --- | --- |
| `/simulator/` | shell, Trade Lab | The modes (each with its settings), your sessions to resume or review, your data and the importer, how fills and the rules work |
| `/simulator/session/?id=` | workspace | The session: chart and clock, the ticket, the position, the account and its rules, notes and the log |
| `/simulator/debrief/?id=` | workspace | The debrief |
| `/replay/` | workspace | Replay a generated market, a guided one or your data; the same sessions |

The Chart Lab (`/chart/`) stays a placeholder until the chart-engine phase; it lists the Simulator and Replay, and the
Trade Lab's tabs lead between the three on every screen size.

## Code

| Where | What |
| --- | --- |
| `src/engines/execution/` | types and events; `instrument` (ticks, money, sizing); `presets` (fill models, rule sets, modes); `market` (a market from a scenario window or imported bars, the New York clocks, the chart's bars with the forming bar, excursions, costs by session); `orders` (validation, brackets); `state` (the fold); `rules` (floors, the pass check, gauges); `session` (the commands and the fill engine); `select` (drawing markets, mode windows) |
| `src/engines/evaluation/` | `setup` (setup facts from ground truth), `process` (the checks), `debrief` (opportunities, mistakes, the summary, the journal draft, statistics samples) |
| `src/engines/statistics/summary.ts` | Wilson intervals, summaries, the equity curve, distributions, histograms |
| `src/engines/importers/` | `ohlcv` (the CSV parser), `options` (time formats, zones and limits, without the parser), `storage` (chunks and the checksum); wall-clock times in IANA zones are in `engines/core/zones.ts` |
| `src/workers/import-worker.ts`, `import-client.ts` | The import worker and its client (preview, checked bars, the main-thread fallback) |
| `src/features/simulator/` | `lib/controller` (the session controller; its market loader can be replaced in tests), `lib/storage` (saves and conflicts), `lib/markets`, `lib/setup`, `lib/ticket`, `lib/chart`, `lib/datasets` (the list), `lib/import` (importing, loaded with a file), `lib/debrief`, `lib/gate` and `lib/playbook` (the playbook gate's state, the ticket's reading and each entry's check; v0.12.0); hooks and components |
| `src/components/charts/scenario-chart.tsx` | gained live views (`viewKey`: bars appended and the forming bar updated in place), fill markers (set only when they change), a time offset for imported data, the last price, and price lines moved in place. The simulator's live chart keeps the newest 2,000 bars of its timeframe, dropping the oldest 500 at a time |

Tests: `execution-engine` (27: sizing, brackets, the fill walk, partial targets, break-even, stop-limits, costs, the
rules, day orders, the forming bar and its window, the fold), `simulator-evaluation` (8), `simulator-sessions` (8),
`session-controller` (4: resume with scores, one save per flush, an ended session, two tabs), `ohlcv-import` (13, with
the import client), the repository's session saves, component tests of the ticket, position, account, setup and equity
curve (7), and `simulator.spec.ts` end to end on desktop and phone (5 × 2: a free replay with a reload and its
debrief, a guided stop, a challenge into day 2, a gauntlet, an imported backtest from the replay page);
`navigation.spec.ts` reaches the simulator and replay from the Trade Lab on both.

## Limits

- One position and one working entry at a time; no hedging, scaling in, partial fills, swaps or financing.
- Inside a bar the path is a heuristic; a trade's excursions include the whole bar it opened in.
- An imported market's chart axis uses New York's offset at the session's start (a session crossing a daylight-saving
  change shows times an hour off after it); the clock, sessions and trading days follow daylight saving exactly.
- Generated markets are January–February with New York on standard time, as the generator makes them.
- A file near the importer's limit takes a few seconds to read and check on a phone (in the worker, with the page
  responsive).
