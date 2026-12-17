# The journal (Phase 11)

The journal records every trade and idea with its liquidity context, plan, outcome, psychology and review (Blueprint
§15), works out what the numbers imply, and turns the entries into analytics and insights that say where a trader
leaks R. It lives at `/journal/` with five more pages: the entry editor, analytics, the import wizard, daily and weekly
reviews, and a print view. Everything is stored in the active profile on the device.

## Pages

| Route | What it does |
| --- | --- |
| `/journal/` | Entries, calendar and reviews tabs. The filter (search, dates, kind, status, review status, outcome, direction, instrument, session and session windows, classification, conditions, tags, mistakes, entry timing, stop placement, playbook version) and the sort live in the URL. Phones get cards, tablets a table, desktops a table with a detail drawer. Exports (CSV, JSON, JSON with screenshots, the print view) and the trader's own tags are here. |
| `/journal/entry/?id=<id>` | The entry editor; `id=new` starts one (`&kind=idea`, `&date=2026-12-16` preset it). |
| `/journal/analytics/` | Summary tiles, insights, equity in R and money, the R distribution, mistakes by cost, breakdowns by every dimension and a twelve-month calendar heatmap, over the same URL filter. |
| `/journal/import/` | The CSV import wizard with saved mapping profiles and the duplicate check. |
| `/journal/review/?day=<date>` or `?week=<iso week>` | A daily or weekly review: the period's figures and trades, and a review note from a template. |
| `/journal/print/` | The filtered entries laid out for paper or PDF (up to 200 at a time). |

## The entry

`engines/journal/types.ts` owns the domain shape, `JournalEntryData`; the database record (`db/records/journal.ts`)
adds its id, profile and record metadata (R45). Every field of §15.2 is there:

- **Trade:** kind (live, simulated, backtest, idea), instrument, direction, entry and exit fills (price, size, time),
  stop, targets, fees, risk amount and percent, the point value, and a status (planned, open, closed, cancelled).
- **Context:** session (chosen, or read from the New York clock), market conditions, HTF bias, draw on liquidity,
  trigger classification, PD array, timeframes, and two facts the insights compare: where the stop sat against the
  sweep's extreme, and whether the entry waited for confirmation.
- **Plan:** the playbook version and its checklist, or the house A+ rubric as a checklist that grades the setup (A+ to
  C) with the same rules as the pre-trade checklist; the planned R. With a version chosen, its rules are checked
  against what the entry records as it is filled in (v0.12.0, [`playbooks.md`](playbooks.md)); conditions the journal
  does not record (the take, the shift, the entry's level) show as not known. Archived and deleted playbooks are
  offered only to entries already linked to them, and keep their labels.
- **Outcome:** R, gross and net P&L, MAE and MFE in R, holding time, exit reason.
- **Psychology:** the state before the trade, emotions, rules broken, confidence 1–5.
- **Media and notes:** screenshots (uploaded, pasted or dropped; captioned; marked up with pen, arrows, boxes, levels
  and text, flattened into the picture), Markdown notes, lessons learned.
- **Review:** status (to review, reviewed, flagged), review notes, mistakes.

The record mirrors the playbook, the classification, concepts, mistakes and tags at the top level for the database's
indexes; the repository keeps the classification in step with the context on every write.

## Derivations (R48)

`engines/journal/derive.ts` works the figures out from the entry's own numbers on every save (and live in the editor):

- **Status and times** from the fills: no fills is a plan, exits short of the size an open trade, the full size closed;
  opened at the first entry, closed at the last exit. A cancelled entry stays cancelled.
- **P&L** = price moved on the closed size × the point value. The **point value** (money per 1.0 of price per unit) is
  the single money factor: the instrument's tick value over its tick size for the academy's instruments, the broker's
  own figure read off an imported trade's profit (so P&L matches the platform's, conversions included), or entered.
- **Risk** = stop distance × size × point value; entered when there is no stop. **R** = net P&L ÷ risk. Without a point
  value, an entered risk amount turns R into money, fees included; with neither, P&L stays empty and R is read off the
  prices before fees.
- **Holding time**, **planned R** (final target over the risk), and the **session** from the New York clock with its
  daylight saving (a chosen session wins).
- **MAE and MFE** come from the simulator for captured trades; for others, from the profile's imported bars when a
  dataset of the instrument covers the trade (at its base timeframe; the opening bar counts whole).

Symbols are normalised (`eurusd.m`, `EUR/USD` → EURUSD; `US100.cash` → NAS100; `GOLD` → XAUUSD).

## Capture (R49)

One tap adds a trade with its context already filled in:

- **From the simulator's debrief:** "Journal" on a trade, or "Add all to the journal". The session, condition,
  classification (the take's resolution), HTF bias and draw (from the setup facts), PD array (the latest array whose
  zone holds the entry), concepts, scenario reference, process score, mistakes, entry timing and stop placement (from
  the process checks) come from the market's ground truth. A trade already captured is not added twice (by session and
  trade). The capture code loads with the first tap.
- **From an example chart:** "Journal as an idea" on a concept's examples saves the example as a planned idea with the
  model's levels, the scenario and a link back to the example. It loads only when tapped.

Each capture carries a **chart snapshot**: the candles around the trade with its entry, stop, targets and exit, drawn
with Canvas 2D from the bars (`components/charts/trade-snapshot.ts`), so the picture is the same on every device and
needs no chart on screen. Captured entries are written with their picture in one transaction
(`lib/journal-capture.ts`). The simulator's `trade.closed` event still fires; the journal does not draft entries from
it automatically, because a draft for every simulated trade would bury the trades worth reviewing.

## Import (R46)

The wizard reads a platform's trade or position report (MetaTrader 4 and 5, cTrader, TradingView, NinjaTrader and the
like) in the import worker, next to the bar importer, with the same CSV reader and time formats:

1. Choose the file. Duplicate header names become `Time (2)`, `Price (2)`, so MetaTrader's open and close columns map
   apart. A saved mapping whose columns the file has is chosen automatically.
2. Check the columns (ticket, account, symbol, buy or sell, size, open and close time, entry and exit price, stop,
   target, commission, swap, profit, comment), the time format and zone (broker time is UTC+2/+3), the decimal
   separator, the words for buy and sell (words the guess could not place are listed), the kind, the account and its
   currency.
3. Check the trades: rows without a symbol (balance, deposit) are skipped; unreadable rows are listed with their line.
   Each trade is **new**, **already in the journal** (same account, symbol, open minute and size, or the same ticket on
   the account) or **repeated in the file**.
4. Import the new ones as unreviewed entries (in batches of 1,000), and save the mapping profile.

Mapping profiles and custom tags are stored per profile in the key-value table (`<profile>:journal.mappings`,
`<profile>:journal.tags`), so they go into backups and are deleted with the profile; both are checked when read, and a
damaged value reads as empty.

## Taxonomy

Setups are the library's entry models and A+ models; confluences, mistakes and emotions ship with the engine (the
simulator's fifteen mistakes keep their ids, so captured trades keep theirs). The trader adds tags of their own from any
tag list or from "Tags" on the journal page; ids stay unique across categories. Emotions that call for a pause are
marked.

## Reviews (R51)

A daily or weekly review is a note with owner type `journal-review` and owner id `day:2026-12-16` or
`week:2026-W51`. Its template opens with the period's figures (entries, net R, win rate once there are ten trades, by
session, mistakes tagged, rules broken, entries still to review), then the liquidity questions (which pool was
targeted, was it engineered, where was the trap) and the process questions. Marking an entry reviewed for the first
time records a `reviewed` progress event from the journal: the concept counts as practised, and the progress page's
journal statistics, the "Reviewer" and "Reflective" achievements and the weekly view read the reviews
([`progress.md`](progress.md)).

## Analytics and insights (R47)

The journal's own filter (`engines/journal/filter.ts`) serves the list, calendar, analytics, exports and print view,
so they always agree. Closed entries with a result in R become statistics samples (`engines/journal/samples.ts`), with
weekday, hour and calendar day in the display time zone and sessions on the New York clock.
`engines/statistics/analytics.ts` computes the summary (trades, win rate with its 95% Wilson range, average R,
expectancy, profit factor, deepest drawdown, average holding), breakdowns by session, playbook version,
classification, condition (a trade counts under each of its conditions), instrument, weekday, hour, direction and
archetype, the equity curve, the R histogram (half-R bins, −5 R and +10 R as end bins), the calendar and each mistake's
cost (the R of the trades it was tagged on). **Cells with fewer than ten trades show counts but no rates.**

`engines/statistics/insights.ts` makes the four §15.4 comparisons, each with its figures and samples, a verdict (leak,
no leak, not enough trades) and a filter that opens the trades behind it:

- **Session leak:** the share of losses outside the session windows against the share of trades there (a leak when
  it is ten points higher and the result outside is negative).
- **Early entry:** average R entered before confirmation against after (a leak at 0.2 R a trade).
- **Stop placement:** how often stops inside the sweep were hit against stops beyond its extreme (ten points).
- **Playbook drift:** the checklist met, by playbook version; the latest version against the one before (or its
  earlier trades against its later ones); drift at a ten-point fall or below 70%.

Each side needs ten trades before rates are compared.

Measured in Chrome with 5,000 imported trades (v0.11.0): the import writes them in 2.2 s; the analytics page is ready
0.95 s after navigation (1.8 s at 4× CPU throttling, longest task 0.36 s) and the journal list 0.96 s (1.6 s; 0.37 s);
typing in the search box causes no long task (the list filters a deferred copy of the query). In Node, the samples and
analytics of 5,000 entries take about 90 ms cold and 25 to 35 ms warm (`tests/unit/journal-analytics.test.ts`). The
zone offset tables (`engines/core/zones.ts`) replaced formatting each instant with `Intl`, which had cost about 160 ms
on a cold run.

## Exports

- **CSV:** one row per entry with its derived figures, the setup and confluence names, mistakes and emotions as names,
  times in ISO 8601 with the display zone's offset, a UTF-8 byte-order mark for spreadsheets, and text that a
  spreadsheet would run as a formula written with a leading apostrophe.
- **JSON:** `{ format: "ila-journal", version: 1, exportedAt, timeZone, entries, attachments }`, without the profile id;
  with screenshots as data URLs when asked.
- **Print view:** the filtered entries with their full-size screenshots, each kept on a page where it fits.

## Code map

| Where | What |
| --- | --- |
| `engines/journal/` | Types, derivations, excursions, taxonomy, the blank entry, capture builders, import mapping and duplicate keys, samples, the filter, reviews, exports |
| `engines/statistics/analytics.ts`, `insights.ts` | Breakdowns, calendar, mistakes, the analytics bundle; the four insights |
| `engines/importers/journal.ts` | Trade-report column guesses, number reading, row parsing (import worker) |
| `engines/core/zones.ts` | Zone offsets from per-year transition tables |
| `db/repositories/journal.ts`, `attachments.ts` | Whole-journal reads, capture lookups, one-transaction saves with pictures and an edit check, removal with pictures |
| `features/journal/` | Pages, editor sections, list, calendar, reviews, import wizard, analytics, print view; `lib/` for storage, form, URL, tags, mappings, import, export and reviews |
| `features/simulator/lib/journal.ts`, `hooks/use-debrief-journal.ts` | The debrief's capture |
| `features/concepts/lib/journal-idea.ts` | The example chart's idea capture |
| `components/charts/equity-chart.tsx`, `trade-snapshot.ts` | The shared equity curve (R or money) and chart snapshots |
| `lib/markdown.ts`, `lib/images.ts`, `lib/journal-capture.ts` | Safe Markdown, picture preparation, captured-entry writes |

## Limits

- Imported trades get no MAE or MFE at import time (an import can hold thousands); saving one in the editor reads them
  from covering bars.
- Analytics run on the main thread; at 4× CPU throttling the longest task with 5,000 entries is about 0.36 s. Moving
  them to the analysis worker is the next step if journals grow far beyond that.
- A simulator trade scaled into at several prices is journalled at its average entry, so its R can differ slightly
  from the simulator's, which measures each fill's risk.
- Until a playbook version is saved, entries use the house A+ checklist; a version's figures by source are on the
  playbook's page ([`playbooks.md`](playbooks.md)). The entry drawer adds a trade to a playbook's examples.
- Search (`/search/`) finds entries by instrument, direction, tags, concepts, mistakes and notes, in the browser.
