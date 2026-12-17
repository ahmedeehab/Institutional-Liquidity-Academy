# Content authoring

Content is data, not pages. `npm run content` (scripts/content/build.ts) reads this folder, expands the authoring
shorthand below, validates every file against its schema in `src/schemas/content`, checks coverage, compiles Markdown
to render trees, generates every curated example with the scenario engine and keeps only seeds that pass QA, then
writes `src/generated/manifest.json`, the lean `src/generated/nav-manifest.json` that browser code reads,
`src/generated/content/` and the Learning Lab's runtime chunks in `public/generated/lab/`. The dev, build, typecheck, lint and test scripts
run it first; it skips itself when nothing in `content/`, the compiler, the scenario engine or the schemas changed.

Errors fail the build. A published concept must have all 14 condition cells, all 9 example archetypes, all 8
timeframe profiles, all 6 relationships, at least 4 questions and at least 4 flashcards.

| Path                                  | Written as                                       | Validated against (after expansion)        |
| ------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| `rulebook/rulebook.v<N>.yaml`         | full form                                        | `RulebookSchema`                           |
| `domains/<id>.yaml`                   | full form                                        | `DomainSchema`                             |
| `defaults/library.yaml`               | full form                                        | `LibraryDefaultsSchema`                    |
| `conditions/<id>.yaml`                | full form                                        | `MarketConditionDefinitionSchema`          |
| `archetypes/<id>.yaml`                | full form                                        | `ArchetypeDefinitionSchema`                |
| `comparisons/base-matrix.yaml`        | shorthand: `classes` × dimensions, `pairs`       | `ComparisonMatrixFileSchema`               |
| `comparisons/lookalikes.yaml`         | `pairs: [[conceptA, conceptB, verdict]]`         | checked by the compiler (see below)        |
| `glossary/terms.yaml`                 | shorthand: optional fields may be left out       | `GlossaryFileSchema`                       |
| `grading/rubric.yaml`                 | full form: factors, grades, params               | `GradingRubricFileSchema`                  |
| `lab/labs.yaml`                       | full form: the five labs and three levels        | `LabsFileSchema`                           |
| `concepts/<id>/concept.yaml`          | shorthand                                        | `ConceptFileSchema`                        |
| `concepts/<id>/body.md`               | Markdown with `##` sections                      | `ConceptBodySchema`                        |
| `concepts/<id>/conditions.yaml`       | shorthand: `condition: [tier, behaviour, risk?]` | `ConceptConditionsFileSchema`              |
| `concepts/<id>/examples.yaml`         | shorthand: `archetype: [condition, tf, goal]`    | `ConceptExamplesFileSchema`                |
| `concepts/<id>/questions.yaml`        | shorthand list                                   | `QuestionsFileSchema`                      |
| `concepts/<id>/flashcards.yaml`       | shorthand: `[front, back, type?]`                | `FlashcardsFileSchema`                     |
| `recipes/<concept-id>.yaml`           | shorthand event list                             | `ScenarioRecipeSchema`                     |
| `tracks/curriculum.yaml`              | tracks → modules (`concepts`, `conditions` or `lessons`) | checked by `scripts/content/practice.ts`   |

Ids are kebab-case and never change once published.

## YAML rules that save time

- In flow sequences (`[a, b, c]`), **quote every piece of prose**: an unquoted comma starts a new item. The compiler
  checks the item count and names the file and key when it is wrong.
- Never write `: ` (colon and space) inside an unquoted value; quote it or use a block scalar (`>-`).
- Question options are `[id, text, feedback?]`: an unquoted comma in the text splits it into text and feedback. The
  compiler rejects a correct option that carries feedback, which is how that mistake shows up.
- Markdown is allowed in prose fields: `**bold**`, `` `code` ``, lists, tables, `:concept[label]{id=…}`,
  `:term[label]{id=…}`, `:::callout{type=tip}` blocks. Raw HTML is rejected. Clock times such as 08:30 are fine.

## Concept shorthand

`concept.yaml`

```yaml
title: Engineered Equal Highs
noun: equal highs # used by the default timeframe and relationship notes ("{noun}")
aliases: [EQH, relative equal highs]
domains: [engineered-liquidity, liquidity-engineering]
summary: >- # up to 280 characters
  …
rulebookRefs: [detection.equalLevels, classification.sweep]
classification:
  primary: sweep # sweep | grab | reclaim | breakout | hybrid
  hybridSequence: null # e.g. [breakout, reclaim] for hybrids
  intent: distribute # accumulate | distribute | induce | rebalance | expand | defend | transfer
  intentNote: >-
    …
  probability: moderate # author's assessment: low | moderate | high (never a number)
  reliability: high
  volatility: { regime: normal, penetration: [0.1, 0.5], resolution: [1, 3], expansion: [1.5, 3] }
  failures:
    - [Closes above the highs, "Explanation, quoted because it has commas."]
candle: >- # optional; required for price action concepts. Used by lookalike comparisons
  What the candles do at the event.
structure: >- # optional; required for price action concepts
  What the swings and structure do.
model: # required for entry models and A+ models, absent elsewhere: the model card
  window: The New York AM or London killzone.
  timeframes: { bias: H1, setup: M15, entry: M5 } # timeframe ids, from the highest to the lowest
  entry: limit # limit | confirmation | market
  checklist: # at least three steps, in the order they are checked (Markdown)
    - A swing high is swept.
  stop: Above the sweep's high.
  target: The next sell-side pool below the break.
  rr: [2, 5] # typical reward in R, low and high
grading: # required for A+ models, absent elsewhere
  upgrades: unicorn-model # the entry model this one upgrades
  requires: [smt, confluence] # rubric factors that are gates for this model too (optional)
  windows: [] # session profile ids for the time factor; empty means the house killzones (optional)
mtf:
  band: intraday # position | swing | intraday | scalp (roles per timeframe, from defaults/library.yaml)
  roles: { H4: trigger } # optional overrides
  notes: { H4: …, M15: … } # optional overrides of the default role notes
relationships: { stacking: … } # optional overrides of the six default relationship notes
prerequisites: [engineered-buy-side-liquidity]
related: [engineered-equal-lows, liquidity-sweeps]
difficulty: 2 # 1 to 5
minutes: 12
```

The compiler fills `id` and `slug` from the folder name, `family` from the taxonomy (the framework groups and the
price action groups in `src/engines/core/taxonomy.ts`), the outcome definition of each tier from the primary class,
and the editorial block. The family decides the library: framework families are the Liquidity Library, `structure`,
`candle`, `pd-array` and `pattern` the Price Action Library, and `structural-inducement`, `pool-inducement`,
`poi-inducement` and `trap-inducement` the Inducement Library, `ict-model`, `array-entry`, `session-model` and
`reversal-model` the Entry Models library, and `htf-reversal`, `trend-continuation`, `killzone-model` and
`confluence-stack` the A+ Trade Models library, and `time-session`, `smt` and `mtf` the Sessions, SMT and Timeframes
library. Every price action, inducement, entry model and A+ concept needs at least one lookalike comparison.

The curriculum (`tracks/curriculum.yaml`) places every concept in exactly one module of the ten tracks; a new concept
must be added there too, or the compiler fails.

`body.md` sections, in order: `## Definition`, `## Institutional intent`, `## Formation`, `## Confirmation`,
`## Invalidation`, `## Entry`, `## Stop`, `## Targets`, `## Management`, and optionally `## Key points` and
`## Misconceptions`.

`examples.yaml` names one curated cell per archetype. Seeds are chosen by the compiler: it hashes the cell, generates
it, and moves on to the next seed until the scenario passes QA. The goal text is mirrored with the chart when a
follow-condition recipe is shown on the other side.

```yaml
clean: [sideways, M15, "Read a textbook sweep of three equal highs"]
```

`questions.yaml`: `single-choice`, `multi-select` and `true-false` items. Options are `[id, text, feedback?]`; the
answer is an option id, a list of ids or `true`/`false`. `level` is the cognitive level; `classification` and
`condition` tag the item. Every concept also gets one chart question, generated from its recipe: classify the main
take of the clean example.

## Recipe shorthand

```yaml
title: Equal highs swept at the New York open
orientation: fixed # or follow-condition: mirrored to suit bull and bear conditions
instrument: fx-major # fx-major | index-future | metal | any
events:
  - build: { id: pool, pattern: equal-highs, side: buy-side, zone: premium, touches: 3, bars: 40, label: the equal highs }
  - take: { id: take, target: pool, resolution: sweep, session: ny-am+30, penetration: [0.2, 0.6], label: the sweep }
  - displace: { id: shift, direction: down, strength: 2.6 }
  - retrace: { id: entry, into: fvg, depth: 0.5 }
  - deliver: { id: target, target: swing-low }
```

- Event kinds: `build`, `take`, `displace`, `retrace`, `deliver`, `induce`, `consolidate`, `smt`, `gap` (a new day
  opening gap at the 18:00 reopen: `gap: { id, direction: up, size: 0.7 }`).
- Anchors: the first event starts the focus window; `session: london+20` or `clock: "08:30"` anchor to New York time;
  otherwise an event follows the previous one (`wait: bars`).
- Targets: an event id (`pool`), a side of a range, session or channel (`range.high`, `asia.low`), or a pool type
  (`swing-low`); `which: strongest | nearest | oldest` for delivery targets.
- `take` defaults by class: penetration and closes beyond follow the house definitions; `hybrid: [sweep, breakout]`
  makes a hybrid. The concept's class must equal the class of the recipe's main take (the last take before the first
  displacement); a unit test checks it.
- `retrace into`: `fvg`, `ifvg`, `order-block`, `breaker`, `mitigation-block`, `ote`, `equilibrium`, `bpr`,
  `volume-imbalance`, `ndog`, `rejection-block`, `propulsion-block`; `propulsion: true` makes the candle that taps an
  order block a propulsion block.
- Price action builds: `candle-range`, `inside-bar`, `doji`, and the chart patterns `head-and-shoulders`, `triple-top`,
  `triangle`, `wedge`, `flag`, `quasimodo`, `three-drives`. A take or a delivery can target a part of a pattern: `hs.neckline`,
  `tops.neckline`, `tri.high`, `wedge.upper`, `flag.upper`, `qm.high`; or a pool formed on the spot:
  `fresh-low`, `fresh-high`.
- Take options: `candle: pin-bar | engulfing | star | outside-bar | power-of-three` shapes the candles of the take and
  draws the formation; `block: rejection` keeps the sweep wick as a rejection block; `imbalance: true` on a reclaim
  makes both legs leave gaps (a balanced price range). `displace: { vi: true }` leaves volume imbalances.
- `structure: true` on a recipe labels swings HH/HL/LH/LL and names each break BOS, CHoCH or MSS.
- The label `trap` is reserved: it makes a take a trap on the opposite side.
- Inducement (Phase 6, all optional): `build: { idm: true }` labels the pool as the inducement (IDM);
  `build: { front: order-block | fvg | ote | any }` forms a swing or equal level just in front of the nearest zone of
  the reversal's direction, `build: { offset: [0.6, 0.9] }` at a set distance in ATR; `take: { poi: order-block | fvg |
  breaker | ote | any }` runs a sweep's wick on into the nearest zone beyond the pool and taps it (the POI);
  `retrace: { decoy: true }` taps a zone, reacts and closes through it without failing the setup; a top-level
  `news: { clock: "08:30", title: US CPI, jump: 2.5 }` gives the recipe its own release. See
  `docs/inducement-library.md`.
- Entry models (Phase 7, all optional): `retrace: { overlap: fvg }` trades only the part of the zone that overlaps the
  latest untapped gap of the same direction (a breaker and a gap make a unicorn; labelled `∩ FVG`); `retrace: { entry:
  edge | ce | deep }` places the plan's limit at the zone's near edge, its midpoint or 75% in (never deeper than the
  retracement reached; the default stays the midpoint for gaps and the OTE, 30% in otherwise). A model with a window
  anchors its take with `session:`. See `docs/entry-models.md`.
- A+ models (Phase 8, all optional): a top-level `htf: with | against` trends the last 12 days of the synthetic daily
  history with the setup's direction or against it, so the daily bias can be graded; `retrace: { pick: first }`
  trades the first zone the latest shift left instead of the latest untapped one. See `docs/a-plus-models.md`.

## Lookalike comparisons

`comparisons/lookalikes.yaml` pairs concepts that are easy to confuse. Each entry is `[conceptA, conceptB, verdict]`;
the verdict is Markdown. The ten dimensions are filled from each concept's own content (intent, `candle:`,
`structure:`, the mechanics sections and failures), so only the verdict is written per pair. Every price action,
inducement, entry model and A+ concept must appear in at least one pair, and every concept in a pair needs `candle:` and
`structure:`. Every A+ model must be paired with the entry model its `grading.upgrades` names.

## Checking the examples

`npm run content:qa` generates every cell of every concept (138 × 9 archetypes × 14 conditions) with the seeds the
example viewer uses and reports the pass rate per concept. Run it after changing a recipe or the scenario engine.
After a change to the scenario engine that keeps `GENERATOR_VERSION`, delete `src/generated/content/qa-cache.json`
so the curated examples are regenerated.

## The A+ rubric

`grading/rubric.yaml` is the house rubric that grades every A+ example, the grading questions and the pre-trade
checklist: twelve factors (`id`, `group`, `label`, `weight`, `gate`, and a Markdown `rule`), four grades (`grade`,
`minScore`, `maxMissedGates`, and a Markdown `meaning`), and the thresholds the grader uses (`params`). The compiler
checks that every factor appears once, that grades run from A+ to C with scores that never rise and a last band that
catches every setup, and that the OTE band is ordered. Changing a weight, a gate or a threshold changes grades: bump
the rubric's `version`, so the curated examples are graded again. A change to the grader's code needs its own bump
(`GRADER_VERSION` in `src/engines/grading/grade.ts`). The compiler warns when an A+ model's clean example does not
grade A+.

## The Learning Lab

`lab/labs.yaml` holds the five labs of the Learning Lab (`id`, `title`, `verb`, `summary`, and Markdown
`instructions`, `scoring` and `tip`) and its three levels (`id`, `title`, `summary`). Ids match `LAB_IDS` and
`LAB_LEVELS` in `src/engines/lab/types.ts`, and the schema requires each exactly once. The scoring text describes
`src/engines/lab/score.ts`: change them together. Which labs a concept supports is not authored: the compiler builds
each lab's task on the concept's nine curated examples and keeps the labs its recipe allows that at least four of them
build (see [`docs/learning-lab.md`](../docs/learning-lab.md)). The result is cached with the examples' QA, keyed by a
hash of the lab engine, so a change there recomputes it.
