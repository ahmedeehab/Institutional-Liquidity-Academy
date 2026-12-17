# Playbooks (Phase 12, v0.12.0)

A playbook is a setup written as rules: the context it needs, when it trades, the liquidity it takes, what confirms
the turn, how it enters, risks, takes profit and manages, and what cancels it. The academy checks the rules as they
are written, keeps every saved version unchanged, plays a version on generated markets, and measures it by the trades
linked to it, source by source. Blueprint §18; decisions R58–R69 in [`architecture.md`](architecture.md).

| Route | Page |
| --- | --- |
| `/playbooks/` | Your playbooks (status, version, journal figures), the starter templates, a blank start, import |
| `/playbooks/edit/?id=` | The builder; `?id=new` (with `&template=<id>`) creates the playbook first |
| `/playbooks/view/?id=` | A version's rules, checklist, examples, statistics by source, scans, versions; `&version=<n>` for an older one |
| `/playbooks/print/?id=&version=` | A version (or `version=draft`) laid out for paper or PDF, in the focus layout |

## The parts

```
features/playbooks/
  components/  playbooks-page · playbook-builder (routes, creator, loader, builder, save-version dialog)
               builder-sections (about, entry, risk, targets, management) · rule-tree-editor
               builder-panels (checklist, examples, checks, versions) · playbook-view · scan-panel
               playbook-document (a version in words) · stats-table · playbook-print
  hooks/       use-playbooks (profile, list, record, versions, journal entries, scans, version figures)
  lib/         storage (create, draft, version, lifecycle) · exchange (JSON files) · scan (the scan loop) · scans (kv)
  server.ts    build-time data: templates and descriptions where shown, concepts, the rubric's thresholds, lab chunks
engines/playbook/
  types · registry · tree · evaluate · describe · validate · checklist · definition · exchange · clock
  reading (a market at a moment) · trade (entry, stop, targets, the walk) · scan · journal (snapshot, figures)
engines/grading/measure.ts   the grader's measurements, shared with the reading (R59)
components/domain/rule-check.tsx · add-to-playbook.tsx      used by the journal, the simulator and concept pages
lib/playbook-examples.ts     adds an example to a playbook's draft (concept pages, the journal, the playbook page)
content/playbook-templates/*.yaml                            six templates, compiled into the library index
```

## The rule language (§18.2)

A section's rule is a tree of `all`, `any` and `not` over conditions `{ feature, operator, value }`. Every feature is
in one typed registry (`FEATURE_REGISTRY_VERSION` 1.0.0): its group, label, value type (yes/no, one of a list, a list,
a number with a unit and a range), the operators it allows, and the sources that can read it. The builder offers only
what the registry describes, so no one types code, and a rule names a feature by its key, which stays stable; a
feature removed later is listed as retired with its replacement, and the validator says so.

| Key | Group | Label | Value | Read by |
| --- | --- | --- | --- | --- |
| `trade.direction` | Context | Direction | enum | scan, simulator, journal |
| `htf.bias` | Context | Daily bias | enum | scan, simulator, journal |
| `htf.withBias` | Context | With the daily bias | boolean | scan, simulator, journal |
| `condition.labels` | Context | Market conditions | enum-list | scan, simulator, journal |
| `draw.real` | Context | Aims at a real draw | boolean | scan, simulator |
| `time.weekday` | Time | Weekday | enum | scan, simulator, journal |
| `entry.windows` | Time | Entry window | enum-list | scan, simulator, journal |
| `take.windows` | Time | Take window | enum-list | scan, simulator |
| `news.minutesAway` | Time | Minutes from news | number (min) | scan, simulator |
| `take.class` | Liquidity | Take classification | enum | scan, simulator, journal |
| `take.tier` | Liquidity | Pool tier | enum | scan, simulator |
| `take.poolType` | Liquidity | Pool type | enum | scan, simulator |
| `take.stopSide` | Liquidity | Taken on the stop side | boolean | scan, simulator |
| `take.meaningful` | Liquidity | Meaningful liquidity | boolean | scan, simulator |
| `take.score` | Liquidity | Liquidity score | number (/100) | scan, simulator |
| `take.inducementCleared` | Liquidity | Inducement cleared | boolean | scan, simulator |
| `take.minutesAgo` | Liquidity | Minutes since the take | number (min) | scan, simulator |
| `take.extremeHeld` | Liquidity | Take’s extreme held | boolean | scan, simulator |
| `shift.confirmed` | Structure | Shift confirmed | boolean | scan, simulator |
| `shift.structureBreak` | Structure | Structure break | enum | scan, simulator |
| `shift.bodyAtr` | Structure | Displacement strength | number (ATR) | scan, simulator |
| `smt.divergence` | Structure | SMT divergence | boolean | scan, simulator |
| `entry.afterConfirmation` | Structure | Entry after confirmation | boolean | scan, simulator, journal |
| `entry.retracement` | Entry | Retracement | number (%) | scan, simulator |
| `entry.inDiscount` | Entry | In discount (premium for shorts) | boolean | scan, simulator |
| `entry.inOte` | Entry | In the OTE band | boolean | scan, simulator |
| `entry.pdArrays` | Entry | PD arrays at the entry | enum-list | scan, simulator, journal |
| `entry.confluence` | Entry | Two reasons at the entry | boolean | scan, simulator |
| `risk.plannedR` | Risk | Planned reward | number (R) | scan, simulator, journal |
| `risk.stopBeyondSweep` | Risk | Stop beyond the sweep | boolean | scan, simulator, journal |
| `risk.percent` | Risk | Risk per trade | number (%) | scan, simulator, journal |
| `account.tradesToday` | Risk | Trades already taken today | number (trades) | scan, simulator |
| `setup.concepts` | Setup | Library setup | enum-list | scan, simulator, journal |

**Evaluation is three-valued** (`engines/playbook/evaluate.ts`). A source that cannot read a feature leaves it out of
its snapshot, and a condition on it is *unknown*, never failed: `all` fails if any child fails, else is unknown if any
is; `any` passes if any child passes; `not` swaps pass and fail. A setup is valid when every required section
(context, time, liquidity, trigger, entry, and the risk settings, which act as rules: the minimum reward and the daily
limit) passes and the invalidation does not match. An empty invalidation never cancels. Each condition's own result
is kept, so the journal, the simulator and scans say which rule failed and which could not be read.

**Readings match the grader (R59).** A scan and the simulator read a generated market with the grader's own
measurements (`engines/grading/measure.ts`, extracted from `grade.ts` without changing a grade: all 15,932 example
grade reports are byte-identical before and after) and the rubric's thresholds, so a rule named like a rubric factor
says what the grade says. Checked on every example of every archetype: 1,705 clean and 5,329 complex, failed and trap
markets with a resolved take agree factor by factor; `tests/unit/playbook-scan.test.ts` checks six of them. A live
reading (the simulator's ticket) sees only what had formed by the clock; a scan reads the finished market, as the
grader does. Imported data has no ground truth: only time, risk and the daily bias can be read there.

## Checks on every edit (§18.3)

`validatePlaybook` runs on each edit (deferred while typing) and lists errors first, each linked to its section:

| Code | Severity | When |
| --- | --- | --- |
| `missing-name` | error | The playbook has no name |
| `unknown-feature`, `retired-feature` | error | A rule names a feature this version cannot read |
| `invalid-operator`, `invalid-value` | error | A comparison the feature does not allow; a value out of range or of the wrong type |
| `contradiction` | error | Required conditions cannot all hold: yes and no, sets with nothing in common, numbers with no overlap, "with the bias" with a neutral bias, OTE outside the discount |
| `unreachable` | error | The invalidation repeats a required condition, so it would cancel every setup |
| `missing-stop` | error | No stop rule |
| `no-targets`, `target-fractions`, `target-order` | error | No target; shares that leave nothing for the last target; fixed-R targets out of order |
| `target-below-min-r` | error | The last fixed-R target pays less than the minimum reward |
| `high-risk` | warning above 2%, error above 10% | Risk a trade |
| `management-order` | warning | A partial or break-even after the first target, and similar |
| `empty-section`, `missing-invalidation`, `duplicate-condition` | warning | Nothing to judge a section by; nothing cancels; the same condition twice |

Errors block saving a version; warnings do not.

## Drafts, versions and the checklist (§18.5)

- **Drafts autosave** a second after the last edit (`AUTOSAVE_MS`), on hiding the tab and on leaving the page. Each
  write carries the revision the builder holds; a playbook saved in another tab is not overwritten (the repository
  refuses with `PLAYBOOK_CONFLICT`) and the builder says so (R62).
- **Versions are immutable.** Saving a version copies the draft into `playbookVersions` with its number and a
  changelog, which the dialog writes from the differences (`diffDefinitions`): rules added, removed or changed, the
  entry, the stop, the risk, the targets. Journal entries, simulator sessions and scans name a version, never "the
  playbook", so their figures stay true to the rules they were made under. Any older version can be restored into the
  draft. Deleting a playbook keeps its versions, so linked entries keep their labels ("(deleted)").
- **The checklist is written from the rules** (R63): one item per top-level condition of context, time, liquidity
  and trigger, the entry model and rule, the stop, the risk, the minimum reward and the daily limit, the targets, and
  each cancelling condition as what must not have happened. An item's id is a hash of its rule, so ticks recorded
  against a version stay attached to the same rule; the trader's own items follow the rules'.
- **Templates are content** (R65): six YAML files in `content/playbook-templates/`, compiled with the library (the
  schema, the concept ids, the definition tidied and validated: 0 errors, 0 warnings) and passed to the list and the
  builder as build-time props. Using one copies it into a new playbook.

| Template | Setups | Entry model |
| --- | --- | --- |
| Silver Bullet FVG | Silver Bullet, A+ Silver Bullet | FVG edge |
| London sweep, New York reversal | NY open model, A+ NY open reversal | FVG edge |
| Asia range reclaim | London open model, A+ Judas swing | FVG edge |
| Breaker retest continuation | Breaker entry | Breaker retest |
| Unicorn with SMT | Unicorn model, A+ Unicorn SMT | Limit at a level |
| House A+ gates | The six A+ models | Limit at a level |

## Scans (§18.4)

The scanner plays a version on generated markets of its library setups (`meta.conceptIds`, those whose markets have a
setup to trade): 24, 48, 96 or 192 markets drawn from a seed across every archetype, in random conditions or one
chosen (R60). Each market is generated in the scenario worker, uncached, and read and traded in the page one at a
time, between frames, so the page stays responsive and the scan can be stopped.

On each market the playbook trades its own plan (R61): the entry model places the order (an FVG's edge or
consequent encroachment, an order block's mean threshold, a breaker retest, the OTE level, the close at the shift, or
the setup's level), waiting up to eight hours for a fill; the stop goes at its anchor plus the buffer; the targets at
their kind (the opposing pool, the nearest internal pool, the session's extreme, or a fixed R); then the trade is
walked on one-minute bars with its management (break-even, partials, an ATR trail, a time stop). Whenever one bar
reaches both the stop and a target, the stop is assumed hit first. The rules are read at the entry; a setup that does
not pass is a miss with the first failing section and condition, and its trade still counts in the **baseline**:
every setup traded the same way without the rules. The baseline is what the rules are judged against, because a
generated market is built around its setup and most setups work out: scanning the six templates on 48 markets each
(seed 11), their rules keep 11 to 26 trades that win 58% to 100% of the time, with expectancies of +2.15 to +4.05 R
against baselines of +1.30 to +2.77 R, and one template (the breaker retest, +2.15 R against +2.39 R) does worse
than trading every setup. The page says this beside every scan. In Node, 48 markets take about a second, generation
included.

A scan's summary (trades, wins, expectancy, the baseline, what each section turned away, by condition and session) is
kept per version in the profile's `kv` (`playbook.scan.<versionId>`), so the page shows the latest after a reload. Every
market opens on its concept's Examples tab at the same cell and generator version (the replay of that exact market),
and can be added to the draft as an example. A scan made on an older generator says so.

**Imported datasets are not scanned yet**: a dataset has no ground truth, and finding setups in arbitrary bars needs
the detection engine (Chart engine phase). Structure-based trailing (`trail` by swing) is not walked in scans; the ATR
trail is.

## Statistics per version (§18.5, R64)

The playbook page shows each source on its own row, never pooled: **live**, **backtest** and **simulator** trades from
the journal entries linked to the version (by kind; ideas are left out), and the latest **scan**. For each: trades,
win rate with its 95% Wilson range (from ten closed trades), expectancy in R, the share of the checklist ticked, and the
share of entries whose recorded context met the rules the journal can judge; then a breakdown by market condition and
session, and a table of every version side by side. The figures load with their code after the page's rules
(`useVersionStats`), as the print view's do.

## Where playbooks are used (§18.6)

- **Journal.** The entry's plan section offers the saved versions of live playbooks (archived and deleted ones only
  for entries already linked to them) and checks the version's rules against what the entry records, as it is
  filled in: direction, time, conditions, bias, classification, PD array, timing, stop placement, planned reward,
  risk. The rest is shown as not known. The entry drawer adds the trade to a playbook's examples.
- **Simulator** (R66). A session can be set up to trade by a playbook's current version (`SimSessionConfig.playbook`).
  The ticket then shows the version's checklist, and an entry goes in only with it complete or placed "against the
  plan" on purpose. Guided scenarios, free replays and backtests also show the rules read on the market at the clock;
  challenges and gauntlets keep that reading for the debrief, so it does not tell the trader what to see. Each entry's
  check (ticks, share, the rules' verdict and failures, the override) is kept with the session by its order id
  (`result.playbookChecks`, saved as the session goes and restored on resume). The debrief shows which trades followed
  the plan and how each group did; a journaled trade carries the version and its ticked checklist, and `trade.closed`
  names the version.
- **Concept pages.** "Add to a playbook" on an example chart puts that market (concept, cell, seed, generator version)
  into a playbook's draft (R67).

## Exchange and print

**Export** writes every version and the draft as JSON (`ila-playbook`, format version 1, with the registry version),
named `<name>-v<n>.playbook.json`. **Import** reads a file up to 5 MB, checks it with Zod (loaded on demand), tidies
each definition (trees normalized, checklists rewritten) and stores it as a new playbook with its versions numbered
1..n. **Print** lays out a version, or the draft, with its rules, checklist, examples and figures; the browser saves it
as PDF.

## Budgets (R69)

| Page | Budget | v0.12.0 |
| --- | --- | --- |
| Playbooks | 330 KB | 322.4 KB |
| Builder | 360 KB | 354.0 KB |
| Playbook page | 350 KB | 342.9 KB |
| Print view | 315 KB | 304.8 KB |

The scanner and the journal figures load on demand; the builder carries the registry, the validator and the rule
editor. Each page receives only the build-time data it shows (templates on the list and the builder, descriptions on
the list), since a page's data is in its HTML and in two flight payloads, all precached. The precache budget rises to
3,100 KB (3,038 KB in v0.12.0).

## Limits

- Imported datasets cannot be scanned until the detection engine exists; their simulator sessions read only time,
  risk and the daily bias.
- Scans do not walk structure trailing; a version that uses it is walked without the trail.
- Markets whose setup has no resolved take (a few market-maker models) give no setup to scan.
- Generated markets flatter every playbook; compare with the baseline and with the journal's live row.
- The journal can judge only what an entry records, so most liquidity and structure rules are unknown there.
