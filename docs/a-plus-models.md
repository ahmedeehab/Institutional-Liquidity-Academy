# A+ Trade Models (Phase 8)

The A+ Trade Models library is the fifth reference module of the academy. The Entry Models library says how each
model is traded; this one says **when a setup is worth taking**. Every A+ model is an entry model with all the gates of
a house rubric in place, and every example it generates is graded against that rubric, factor by factor, so the learner
sees exactly what drops a setup from A+ to A, B or no trade.

The specification mentions playbooks, prop-firm training, multi-timeframe confluence and risk management, but defines
neither A+ setups nor a grading scheme, so this phase defined both: a rubric of twelve factors, a pure grader that
applies it to any generated scenario with a trade plan, and 20 models in four families, each upgrading one entry model.
Each A+ model has everything an entry model has (mechanics, the six classification fields, 14 condition cells, 9
generated example archetypes, timeframe notes, candle and structure profiles, a model card, lookalike comparisons,
practice) plus a **grading block**.

## What is in it

| Part                     | Count                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Models                   | 20: 5 higher-timeframe reversals, 5 trend continuations, 5 killzone and time models, 5 confluence stacks   |
| Rubric                   | 1 (`content/grading/rubric.yaml`): 12 factors in 6 groups, 13 points, 7 gates, 4 grades                    |
| Condition cells          | 280 (20 × 14)                                                                                               |
| Curated examples         | 180 (20 × 9), each generated, QA-checked and graded at build time: 95 A+, 6 A, 40 B, 39 C                  |
| Example cells on demand  | 2,520 (20 × 9 × 14); with the other four libraries, 17,388 cells                                            |
| Questions and flashcards | 120 questions (20 chart questions and 20 grading questions generated from ground truth) and 80 flashcards  |
| Lookalike comparisons    | 20 new pairs (72 in all): every A+ model against the entry model it upgrades                                |
| Glossary                 | 7 new terms (166 in all); 10 existing terms, such as `smt-divergence`, `unicorn` and `optimal-trade-entry`, now link to the models |
| Pages                    | The library index, the pre-trade checklist, and the 20 models' concept pages and tabs                       |

### The 20 models

| Family                       | Model (upgrades)                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Higher-timeframe reversals   | HTF POI reversal (refined entry), SMT reversal (SMT reversal model), turtle soup (turtle soup), market maker reversal (market maker buy model), IFVG reversal (inverse FVG entry) |
| Trend continuations          | OTE continuation (OTE entry), IDM continuation (FVG CE entry), breakout and retest (breakout and retest model), reclaim continuation (BPR entry), New York continuation (PM continuation) |
| Killzone and time models     | Judas swing (London open), silver bullet (silver bullet), New York open reversal (New York open), power of three (daily power of three), London close reversal (London close reversal) |
| Confluence stacks            | Unicorn with SMT (unicorn), triple confluence (order block entry), extreme POI (refined entry), news sweep (ICT 2022 model), CRT reversal (CRT entry) |

Eighteen are sweeps; the breakout and retest joins a break that holds, and the reclaim continuation reclaims equal lows.
Every recipe trades with the daily trend (`htf: with`), and all but three enter deep in the **first** gap of the shift
(`entry: deep`, `pick: first`): the OTE continuation and the triple confluence enter at 70% and 72% of the impulse,
inside the OTE band, and the unicorn trades deep in the breaker's overlap with its gap.

## The rubric

`content/grading/rubric.yaml` holds the factors, the grade bands and the thresholds. Labels, rules and meanings are
markdown compiled into the index (`grading.factor.<id>`, `grading.grade.<grade>`); the numbers are data
(`index.grading`).

| Group     | Factor (points)                                   | Gate | Met when                                                                                                  |
| --------- | ------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------- |
| Narrative | Trades with the daily bias (2)                    | yes  | Completed daily closes moved at least 1 daily ATR in the trade's direction over the 10 days before the entry |
| Narrative | Aims at a real draw (1)                           | yes  | The target is external, a session or prior-period extreme, significant (60+), or touched twice with a score of 50+ |
| Time      | Takes liquidity in a killzone (1)                 | yes  | The take's minute is in the London, New York AM or London close killzone, or in the model's own window   |
| Liquidity | Takes meaningful liquidity (1)                    | yes  | The pool is external, from a higher timeframe, scores 50+ or has session significance 60+, or is the IDM run into a POI |
| Liquidity | Clears the inducement first (1)                   |      | The take runs the IDM, or same-side pools were taken in the 24 hours before it                            |
| Structure | Displacement confirms the turn (1)                | yes  | A break with displacement in the trade's direction after the take, or 2 ATR of displacement bodies        |
| Structure | SMT confirms the take (1)                         |      | The correlated market refused the same extreme                                                            |
| Location  | Enters in discount, premium for shorts (1)        | yes  | The entry is at least 50% back into the leg from the take's extreme to the displacement's                  |
| Location  | Two reasons at the entry (1)                      |      | An overlap of arrays, a higher-timeframe array, the 62–79% OTE band, or a POI tapped by the take          |
| Risk      | Pays at least 2 R (1)                             | yes  | Target distance at least twice the stop distance                                                          |
| Risk      | Pays 3 R or more (1)                              |      | At least three times                                                                                       |
| Risk      | No release while the trade is open (1)            |      | No high-impact news between the entry and the exit                                                         |

| Grade | Needs                                       | Meaning                                                     |
| ----- | ------------------------------------------- | ----------------------------------------------------------- |
| A+    | Every gate, 11 of 13 points                 | Every gate and three of the five extras: full planned risk  |
| A     | Every gate, 9 points                        | One or two extras: planned risk, or a little less           |
| B     | At most one gate missed, 7 points           | Wait for the missing piece, or take it at reduced risk      |
| C     | Anything less                               | No trade                                                     |

The compiler checks the rubric: each factor once, grades in order with non-increasing scores, a last band that catches
every setup, an ordered OTE band and a bonus reward above the minimum.

### The grading block

Every A+ model's `concept.yaml` carries a `grading:` block next to its `model:` block. The compiler rejects an A+
model without one, and a grading block anywhere else.

```yaml
grading:
  upgrades: unicorn-model # the entry model this one upgrades (must be an entry model)
  requires: [smt, confluence] # rubric factors that are gates for this model too
  windows: [] # session profile ids; empty means the house killzones
```

`requires` turns extras into gates: the unicorn with SMT is B, not A+, without SMT. `windows` replaces the killzones
for the time factor: the A+ silver bullet's take must come between 10:00 and 11:00. Seven models name a window and
eleven add gates.

## The grader

`src/engines/grading` is pure: `gradeScenario(bundle, rubric, model)` reads a scenario's trade plan (`plan-entry`,
`plan-stop`, `plan-target`), ground truth and bars, and returns the grade, the score, the gates missed, and each
factor with one sentence of evidence from the chart. It never changes a scenario, so grading cannot change an example,
and it returns `null` for a scenario without a plan. `gradeFromFactors(rubric, met, extraGates)` grades a set of factors
directly; the pre-trade checklist uses it.

The main take is the last take before the first displacement. Its clock time is the minute the take printed its
extreme, the same minute the narrative quotes; a breakout or reclaim is reported as reaching its extreme at that
minute, since its break started earlier. The daily bias is read from the scenario's own D1 history, so the off-chart
facts a grading question needs (the bias, the calendar and, with a twin, SMT) are stated in its stem.

`GRADER_VERSION` (1.0.0) is part of the compiler's QA cache key for A+ examples, with the rubric version and the
grading block: bump it whenever a change to the grader could change a grade.

## Where grades appear

| Place                       | What it shows                                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Concept overview            | **What makes it A+**: the upgraded entry model, the window, the gates, what A+ needs, and the grade of every curated example |
| Examples tab                | The **setup scorecard** under the charts for any archetype and condition: grade, score, gates missed, outcome, and the twelve factors with evidence. The grader loads only on A+ pages |
| Practice                    | One **grading question** per model, on the first curated example that is not A+ (in the order complex, messy, trap, advanced, multi-liquidity, multi-inducement, multi-timeframe, failed). The chart stops one bar after the entry; the answer is A+, A, B or C, and the explanation lists every factor |
| `/a-plus-models/checklist/` | The **pre-trade checklist**: the rubric as a list to tick, graded live, with a model picker that adds the model's gates and window. On a phone the grade stays pinned under the header. Nothing is saved |

The twenty grading questions ask for 10 B, 8 C and 2 A. The scorecard always shows the outcome beside the grade, not
in it: an A+ setup can still lose, and the failed archetype shows one that does.

## Scenario engine additions (generator 1.6.0, unchanged)

Both additions are opt-in. The fingerprint of all 14,868 earlier example cells is identical to v0.7.0, so
`GENERATOR_VERSION` stays 1.6.0 and no earlier seed or link changes.

| Addition     | Recipe shorthand                    | Effect                                                                                                          |
| ------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Daily trend  | `htf: with \| against`              | The last 12 days of the synthetic D1 history drift 0.6 daily standard deviations a day with the setup's direction, or against it. A correlated twin's daily history follows by the sign of the correlation. Without it the history is the plain random walk |
| First gap    | `retrace: { …, pick: first }`       | The retrace trades the first zone the latest shift left (from three candles before its start), not the latest untapped one. Without a shift, or with no zone there, the choice is the same as before |

## Routes

| Route                       | Page                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `/a-plus-models/`           | Library index: the 20 models by family, with the same search, filters and reliability strip as the other libraries |
| `/a-plus-models/checklist/` | Pre-trade checklist                                                                                         |
| `/concepts/<id>/…`          | Concept pages, shared with the other libraries; the overview adds the grading card, the examples tab the scorecard |
| `/compare/`                 | Lookalikes grouped by the family of their most specific concept; the A+ pairs come last, under the A+ families |

## Measured on the probe

Each model generates its 126 on-demand cells (9 archetypes × 14 conditions) with the seeds the app uses, and the grader
grades each one. Every model passes scenario QA in all 126 cells.

| Model | A+ | A | B | C | Gate missed most (cells) |
| --- | --- | --- | --- | --- | --- |
| A+ Triple Confluence | 100 | 3 | 12 | 11 | shift (14) |
| A+ SMT Reversal | 99 | 0 | 20 | 7 | shift (14) |
| A+ Turtle Soup | 98 | 3 | 13 | 12 | shift (14) |
| A+ New York Open Reversal | 81 | 1 | 30 | 14 | 2 R (18) |
| A+ Unicorn with SMT | 81 | 0 | 22 | 23 | location (25) |
| A+ CRT Reversal | 79 | 22 | 15 | 10 | shift (14) |
| A+ Reclaim Continuation | 72 | 4 | 31 | 19 | shift (14) |
| A+ Silver Bullet | 70 | 4 | 31 | 21 | time (38) |
| A+ Extreme POI | 68 | 1 | 27 | 30 | 2 R (39) |
| A+ London Close Reversal | 64 | 8 | 27 | 27 | time (34) |
| A+ IDM Continuation | 60 | 0 | 30 | 36 | 2 R (50) |
| A+ Market Maker Reversal | 59 | 0 | 14 | 53 | liquidity (51) |
| A+ News Sweep | 59 | 20 | 32 | 15 | 2 R (16) |
| A+ OTE Continuation | 54 | 0 | 43 | 29 | 2 R (60) |
| A+ HTF POI Reversal | 52 | 0 | 40 | 34 | 2 R (39) |
| A+ Judas Swing | 50 | 25 | 24 | 27 | 2 R (25) |
| A+ New York Continuation | 46 | 0 | 42 | 38 | 2 R (49) |
| A+ Breakout and Retest | 21 | 21 | 60 | 24 | location (69) |
| A+ IFVG Reversal | 17 | 15 | 38 | 56 | location (71) |
| A+ Power of Three | 4 | 9 | 38 | 75 | 2 R (97) |
| **All 20** | **1,234** | **136** | **589** | **561** | |

Shift (14) is the failed archetype, where the shift never comes: one cell per condition. The three models at the
bottom miss for the reasons the grade is there to show: the power of three's external target is usually less than 2 R
from a deep entry (97 cells; 1.3 to 1.7 R in the clean cells looked at), and the IFVG reversal and the breakout and
retest often fill less than halfway back into the leg (41% to 49% in the IFVG cells looked at).

The on-demand cells are not chosen to grade A+: the archetypes add noise, traps, failures and extra pools, and the
conditions move volatility and trend, so a spread of grades is the point. The curated clean example of every model
grades A+, because the compiler tries up to ten seeds for it and keeps the first that does.

## Adding an A+ model

1. Add its id to the right group in `src/engines/core/taxonomy.ts` (`HTF_REVERSAL_CONCEPTS` and siblings).
2. Write `content/concepts/<id>/` (six files, with `candle:`, `structure:`, `model:` and `grading:`) and
   `content/recipes/<id>.yaml` with `htf: with`. Anchor the take with `session:` inside the model's window.
3. Add the pair with the upgraded entry model to `content/comparisons/lookalikes.yaml`.
4. `npm run content`. The compiler warns when no seed it tries for the clean example grades A+; then change the
   recipe (a deeper entry, a pullback before the take, a minor pool to clear first) rather than the rubric.
   `npm test` runs `a-plus-models.test.ts`, which grades every clean example again.

## Known limits

- The rubric is a house rubric. Its factors follow common ICT practice, but the weights and thresholds are authored,
  not derived from results.
- The grade reads the synthetic market's own ground truth. On a real chart the same factors need judgement; the
  checklist is there for that.
- The daily bias is measured on the synthetic D1 history, which is a random walk with an optional drift over its last
  12 days, not a market's real history.
- A plan's reward comes from the engine's stop and target; a model card's reward range is authored.
- Grading questions and checklist ticks are checked on the page but not saved, as with other practice.
