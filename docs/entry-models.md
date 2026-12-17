# Entry Models (Phase 7)

The Entry Models library is the fourth reference module of the academy. The other three libraries explain what price
does; this one turns those concepts into **complete trade plans**: where the model is valid, which timeframes it reads,
what must appear, where the entry, stop and target go, and how it fails. Every model is classified with the house
system (sweep, grab, reclaim, breakout, hybrid) by the take its entry depends on.

The specification asks for trade execution, institutional delivery models and time-based behaviour, but defines no
list of entry models, so this phase defined one: 20 models in four families. Each has everything an Inducement
Library concept has (mechanics, the six classification fields, 14 condition cells, 9 generated example archetypes,
timeframe notes, candle and structure profiles, lookalike comparisons, practice) plus a **model card**.

## What is in it

| Part                     | Count                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| Models                   | 20: 5 core ICT models, 5 PD array entries, 5 session and time models, 5 reversal and continuation models |
| Model cards              | 20: window, bias, setup and entry timeframes, entry type, a 4- or 5-step checklist, stop, target, typical reward |
| Condition cells          | 280 (20 × 14)                                                                                  |
| Curated examples         | 180 (20 × 9), each generated and QA-checked at build time                                      |
| Example cells on demand  | 2,520 (20 × 9 × 14); with the other three libraries, 14,868 cells                              |
| Questions and flashcards | 100 questions (20 of them chart questions classified from ground truth) and 80 flashcards     |
| Lookalike comparisons    | 12 new pairs (52 in all); every model is in at least one                                       |
| Glossary                 | 13 new terms (159 in all); 13 existing terms, such as `silver-bullet`, `killzone` and `breaker-block`, now link to the models |

### The 20 models

| Family                              | Model (class, entry type)                                                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Core ICT models                     | ICT 2022 model (sweep, limit), silver bullet (sweep, limit), unicorn (sweep, limit), turtle soup (sweep, market), OTE entry (sweep, limit) |
| PD array entries                    | Order block entry, breaker entry, FVG consequent encroachment entry, inverse FVG entry (all sweep, limit); BPR entry (reclaim, limit) |
| Time and session models             | London open, New York open, London close reversal, daily power of three, New York PM continuation (all sweep, limit)        |
| Reversal and continuation models    | Market maker buy model (sweep, limit), CRT entry (sweep, confirmation), SMT reversal (sweep, confirmation), breakout and retest (breakout, limit), refined entry (sweep, confirmation) |

Eighteen are sweeps because almost every model fades a run that closes back inside. The BPR entry depends on a level
that closed beyond and was reclaimed, and the breakout and retest joins a break that holds.

### The model card

Every entry model's `concept.yaml` carries a `model:` block; the compiler rejects an entry model without one.

```yaml
model:
  window: The New York AM or London killzone.
  timeframes: { bias: H1, setup: M15, entry: M5 } # each a timeframe id; bias ≥ setup ≥ entry
  entry: limit # limit | confirmation | market
  checklist: # at least three steps, in the order they are checked
    - A swing high is swept.
    - …
  stop: Above the sweep's high.
  target: The next sell-side pool below the break.
  rr: [2, 5] # typical reward in R, low and high
```

The timeframes, entry type and reward go into the bundle as data (`bundle.model`); the window, checklist, stop and
target are markdown (`model.window`, `model.checklist.<n>`, `model.stop`, `model.target`). The concept page shows them
as the **Model card**, after the institutional intent. Entry types mean: **limit**, a resting order at a level chosen
in advance; **confirmation**, a lower-timeframe shift first, then the order in its gap; **market**, an order on the
close of the signal candle.

## Routes

| Route               | Page                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `/entry-models/`    | Library index: the 20 models by family, with the same search, filters and reliability strip as the other libraries |
| `/concepts/<id>/…`  | Concept pages, shared with the other libraries; the overview adds the model card                            |
| `/compare/`         | Lookalikes grouped by the family of their most specific concept: entry models, then inducement, then price action |
| `/conditions/<id>/` | The concept table has a fourth group                                                                        |

Adding the library needed one entry in `LIBRARY_INDEX_ROUTES`, as the Phase 6 note predicted, plus the route, its
metadata, the navigation child, the icon, the sitemap entry and a performance budget for the new index page.

## Scenario engine additions (generator 1.6.0, unchanged)

Both additions are opt-in fields of a `retrace`. Recipes that do not use them generate byte for byte what they did in
v0.6.0: the fingerprint of all 12,348 earlier example cells is identical, so `GENERATOR_VERSION` stays 1.6.0 and no
earlier seed or link changes.

| Addition       | Recipe shorthand                     | Effect                                                                                                             |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Overlap        | `retrace: { …, overlap: fvg }`       | The zone traded is the intersection of the array and the latest untapped gap of the same direction. It is drawn as its own zone labelled **∩ FVG** and narrated as a unicorn. With no overlap, the whole array is traded as before |
| Entry level    | `retrace: { …, entry: edge \| ce \| deep }` | Where the plan's limit sits in the zone: the near edge, the midpoint, or 75% in (never deeper than the retracement reached). Without it the default is unchanged: the midpoint for gaps and the OTE, 30% in for other arrays |

The session models anchor their take with the existing `session:` shorthand, and so do eight other models whose
window names a killzone, so each clean example takes its pool in the model's window. A unit test checks the New York
time of every clean example's take: inside one of the four killzones, and inside the model's own session for the
silver bullet, the London open, the daily power of three, the New York open, the London close and the PM session.

How often the on-demand cells show what the recipe aims at (126 cells per model, measured with the probe): every
model passes QA in all 126; the unicorn's overlap forms in 106 and the refined entry's sweep taps the H1 order block in
106. In the other cells the unicorn trades the whole breaker and the narrative calls it a breaker.

## Adding an entry model

1. Add its id to the right group in `src/engines/core/taxonomy.ts` (`ICT_MODEL_CONCEPTS` and siblings).
2. Write `content/concepts/<id>/` (six files, with `candle:`, `structure:` and the `model:` block) and
   `content/recipes/<id>.yaml`. If the model has a window, anchor its take with `session:`.
3. Add at least one pair to `content/comparisons/lookalikes.yaml`; a concept from another library in a pair needs
   `candle:` and `structure:` too.
4. `npm run content`, then `npm run content:qa -- --concept=<id>` (126 cells) and `npm test`.

## Known limits

- The model card's reward range is authored. A generated example's plan uses the engine's stop (beyond the swept
  extreme, or the zone) and the recipe's target, so its reward can fall outside the card's range.
- Session anchors fix the time of the take, not of the entry: the retracement into the zone can come an hour or a
  session later.
- Confirmation entries are drawn like limits, in the gap the lower-timeframe shift leaves; the engine has no separate
  confirmation order.
- Bearish forms (the market maker sell model, a bearish turtle soup) are the bullish recipes mirrored by the bear and
  trending conditions, not separate models.
- Practice answers are checked on the page but not yet saved, as in the other libraries.
