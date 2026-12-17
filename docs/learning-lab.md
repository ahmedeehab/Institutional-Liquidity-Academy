# Interactive Learning Lab (Phase 9)

The libraries explain each concept and show it on generated examples; the Learning Lab makes the learner **do** it.
The specification asks for interactive charts, liquidity mapping, replay, overlays, pattern recognition and
quizzes, but defines no "learning lab", so this phase defined it: five hands-on exercises played on markets generated
fresh for every round, each answer scored against the market's own ground truth and then revealed on the chart,
part by part. Runs are saved to the profile, resume from their link, and can be reviewed round by round with every
market regenerated exactly.

## The five labs

| Lab | The learner | The chart stops | Scored (out of 100) | Concepts |
| --- | --- | --- | --- | --- |
| **Map the liquidity** | marks every resting pool, by tapping the chart or typing prices | one bar before the main take | pools found, the taken pool and the pool the move delivers to counting double; two marks away from any pool are free, then 8 points each | 137 |
| **Read the take** | replays the take bar by bar, then names its class and the pool it ran | 8 bars before the take; the replay runs to 2 bars after it | class 70 (half for one step of a hybrid), pool 30; class alone is 100 when the taken pool is not a level | 135 |
| **Call the draw** | chooses the pool price is delivered to next, then watches the delivery | one bar after the shift | direction 50 (read from price, so the pool the take just ran counts as the continuation reading), the pool 50 | 136 |
| **Plan the trade** | places the entry, stop and target, then watches the trade play | after the shift and its array, before price returns to the entry | entry 35 (in the model's array, 15 in the right half of the leg), stop 30 (where the model protects the setup; 0 inside the move or on the wrong side), target 20 (at liquidity), reward 15 (against 2 R, or what the liquidity ahead pays); the outcome is shown, not scored | 122 |
| **Grade the setup** | ticks the house A+ rubric's factors at the entry, with the daily bias, calendar and SMT given as facts | one bar after the entry | agreement with the grader, by factor weight; the learner's ticks and the grader's are both graded | 124 |

Every task is built from the scenario's ground truth by a pure engine, `src/engines/lab`: the pools resting at the
cursor, the take's interaction annotation and classification, the delivery's target, the trade plan notes and the
setup grader's report. Nothing about the answer comes from the concept's text, so the lab scores what the market did.

## Runs

| Setting | Values | Default |
| --- | --- | --- |
| Lab | the five above | — |
| Markets from | every library, one library, or one concept | every library |
| Level | foundation (clean, complex and multi-timeframe examples), standard (adds messy, multi-liquidity, multi-inducement and advanced), institutional (all nine archetypes, traps and failed setups included) | foundation |
| Market condition | any (a different one each round) or one of the 14 | any |
| Rounds | 5 or 10 | 5 |
| Seed | any; a new run draws one | — |

A run's seed chooses every round: the concepts in scope are shuffled once, round *n* takes the *n*-th, and a seeded
generator draws its archetype, condition and market seed. The same settings therefore always play the same markets,
and a run's link (`/lab/play/?lab=…&scope=…&level=…&rounds=…&seed=…`) replays it. A market that cannot hold the task
(no horizontal pool to call, say) is skipped for the next one the engine draws; on 1,800 probe rounds across every lab
and level, every round built on the first or second market, and a perfect answer scored 100 on all of them.

- **Saving.** With a profile, a run is saved at its first answer (table `labRuns`, schema version 2) with each round's
  market cell, response, score parts and timing — not the market itself, which the cell regenerates. Opening the same
  settings link again resumes a run left part-way; the lab's home lists runs to continue and finished runs to review.
  Without a profile, runs play unsaved and say so. An answer is saved only onto the run as it was when its round was
  shown: if the run went on in another tab or window, the answer is not saved and the player says to reload and
  continue from there (since v0.10.1; before, the last tab to answer overwrote the other's rounds).
- **Learning record.** Each answered round is a progress event (`verb: scored`, `objectType: scenario`, source `lab`,
  the concept, archetype, condition and timeframe), so lab work is mastery evidence (a round at 70 or more is right).
  Since v0.13.0 each round also keeps what its market held (`truth`: a classify round's class, a grade round's grade
  and the learner's), for the progress page's confusion matrices ([`progress.md`](progress.md)).
- **Review.** `/lab/run/?id=` lists the rounds; opening one regenerates its market and shows the answer given beside
  the market's answer. A run played on an older generator version says that its markets may differ.

## Pages

| Route | Layout | What it does |
| --- | --- | --- |
| `/lab/` | shell, under Learn | The five labs (each with a quick run of five foundation rounds), your runs, the levels |
| `/lab/<lab>/` | shell | How the lab works and scores, a tip, the run settings, your runs of that lab; `?concept=` or `?library=` preselect the markets |
| `/lab/play/` | focus, wide | The player |
| `/lab/run/` | focus, wide | The review of a saved run |

The Learn hub lists the lab among the pages across the libraries, the sidebar has it under Learn, and every concept's
Practice tab links to the labs that concept supports, with the concept preselected. Breadcrumbs name each lab.

### Accessibility

Every chart interaction has a form equivalent: map marks can be typed, the take's replay has play, next-bar and
show-all buttons, pools are chosen from labelled radio lists, plan levels are text fields (a tap fills the selected
one), and the grade is a checklist. The chart's accessible name says what it shows and up to when. After an answer,
focus moves to the score; after "Next round", to the run's heading above the new chart. With reduced motion, replays
jump to their end.

## Content

`content/lab/labs.yaml` holds each lab's title, verb, summary, instructions, scoring and tip, and the three levels.
The text is Markdown compiled into the index (`lab.<id>.instructions`, `.scoring`, `.tip`); the class definitions in
the take lab are written from the rulebook's own thresholds (`classification` in `content/rulebook/`), so the words
and the classifier cannot drift apart.

The compiler (`scripts/content/lab.ts`) decides which labs each concept supports: a lab its recipe allows (a take for
mapping and reading; a move with a delivery after it for the draw, and with a retrace for planning and grading, where
the move is the take or, for a setup that takes no liquidity, its structure break) that **at least four of its nine
curated examples build**. The result is cached with each example's QA entry, keyed by a hash of the lab engine's
source, the charts each archetype is played on, the grader version and the rubric version. Of the 1,548 curated
examples (v1.0), 1,438 build a map, 1,510 a reading, 1,367 a draw, 1,413 a plan and 1,433 a grade, and every one of
the 172 concepts has at least one lab.

### Runtime chunks

The player needs recipes and scenario inputs in the browser. Rather than passing them as page props, the compiler
writes them to `public/generated/lab/` under content-hashed names — `inputs.<hash>.json` (the rulebook, the 14
condition overlays, the 9 archetype modifiers and the rubric) and one `<library>.<hash>.json` per library (each
concept's recipe, main take, chart timeframes, labs and A+ grading block) — and lists the URLs in the index
(`lab.chunks`). `src/content-runtime/chunks.ts` loads them once per page. They total about 27 KB compressed and are
precached, so a run can start offline. This is the first step of the runtime content chunks the architecture planned
for the Practice phase.

## Charts

`ScenarioChart` gained three optional props, used only by the lab:

- `onPick` reports the price (and bar time) under a click or tap, through Lightweight Charts' click subscription;
- `marks` draws the learner's levels (and, once revealed, the model's) as labelled price lines;
- `includePrices` widens the price scale's autoscale to levels the exercise is about, such as a target pool formed off
  to the left. In the answer state the plan lab includes only what the chart already shows, never the model's levels.

A multi-timeframe example is drawn on its higher timeframe, where the run-up to the take is often too short to work
on; the lab then plays that market on the concept's execution chart (the clean example's timeframe).

## Measured (Phase 9)

| | |
| --- | --- |
| Lab engine tests | 26 unit tests: recipe rules, deterministic rounds, tasks on five concepts' nine curated markets, perfect = 100, every scoring part |
| Run tests | 13 unit tests: settings in the URL, the chunks, rounds prepared from the chunks for every lab, exact regeneration for the review |
| Component tests | 9: every lab driven through its form, the setup form, the run summary |
| End-to-end | 4 tests on desktop and phone: home and guide, a whole run resumed after a reload and reviewed, one round of each other lab, a broken link |
| Example output | unchanged: all 17,388 example cells are byte-identical to v0.8.1 (generator 1.6.0) |

## Known limits

- **Extreme POI plans.** In the extreme POI and A+ extreme POI recipes the entry sits beyond the last take, and the
  generator keeps the stop at that take, on the wrong side of the entry; those markets are skipped by the plan and
  grade labs. Two concepts without a trade plan (liquidity delivery and liquidity conversion) have no plan or grade
  lab, and a few recipes support no reading or draw on most of their examples (triangles, fake BOS). Engineered
  mitigation blocks take no liquidity by definition, so they have no map or reading; since v1.0 they are played from
  their structure break in the draw, plan and grade labs.
- **Older levels.** The map asks only for pools formed in its window (200 bars before the take, reaching back to 400
  bars for the key pools); older higher-timeframe levels are not asked for.
- **One chart.** Rounds are played on one timeframe; the lab has no multi-timeframe exercise yet.
- **Offline starts.** The lab's home, player, review and chunks are precached, but the five lab guides are cached on
  first visit, like other detail pages.

## Adding a lab

1. Add the id to `LAB_IDS`, its task and response to `src/engines/lab/types.ts`, the builder to `tasks.ts`, the scorer
   and the perfect response to `score.ts`, and the recipe rule to `labsForRecipe`.
2. Add the lab to `content/lab/labs.yaml` (the schema requires every lab once).
3. Add a round component in `src/features/lab/components/` and its case in `lab-round.tsx`; add its icon to
   `LAB_ICONS` in `lab-icon.tsx` (not to the shared icon map, which every page carries).
4. Extend `tests/unit/lab-engine.test.ts` (it checks that a perfect answer scores 100 on curated markets).
