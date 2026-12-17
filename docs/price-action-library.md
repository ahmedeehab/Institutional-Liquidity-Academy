# Price Action Library (Phase 5)

The Price Action Library is the second reference module of the academy. It covers what traders read on a bare
chart — market structure, candles, delivery arrays and chart patterns — and reads each one through the liquidity it
takes, with the same house classification as the Liquidity Library: every concept is a sweep, grab, reclaim, breakout
or hybrid, because that is how its main event resolves on the chart.

The specification and the blueprint name price action among the academy's domains but define no concept list for it,
so this phase defined one: 30 concepts in four families. Each one has everything a Liquidity Library concept has —
mechanics, the six classification fields, 14 condition cells, 9 generated example archetypes, 8 timeframe profiles, 6
relationships, practice — plus candle and structure profiles and at least one lookalike comparison.

## What is in it

| Part                     | Count                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| Concepts                 | 30: 9 market structure, 8 candle behaviour, 6 price delivery arrays, 7 price patterns        |
| Condition cells          | 420 (30 × 14)                                                                                |
| Curated examples         | 270 (30 × 9), each generated and QA-checked at build time                                    |
| Example cells on demand  | 3,780 (30 × 9 × 14); with the Liquidity Library, all 9,828 cells pass the generator's QA     |
| Questions and flashcards | 150 questions (30 of them chart questions classified from ground truth) and 120 flashcards   |
| Lookalike comparisons    | 21 pairs × 10 dimensions; every price action concept is in at least one pair                 |
| Glossary                 | 35 new terms (131 in all); 23 existing terms now link to the price action concepts          |

### The 30 concepts

| Family                 | Concept (class)                                                                                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Market structure       | Swing points (sweep), trend structure (breakout), break of structure (breakout), change of character (breakout), market structure shift (sweep → breakout), internal and external structure (grab), dealing ranges (sweep), displacement (breakout), retracements and OTE (grab) |
| Candle behaviour       | Candle anatomy (sweep), rejection wicks (sweep), engulfing candles (sweep), inside bars (breakout), outside bars (sweep → breakout), doji and indecision (breakout), morning and evening stars (sweep), candle range theory (sweep) |
| Price delivery arrays  | Balanced price range (reclaim), volume imbalances (breakout), opening gaps NDOG/NWOG (grab), consequent encroachment (grab), rejection blocks (sweep), propulsion blocks (grab)                                                         |
| Price patterns         | Head and shoulders (breakout), triple tops and bottoms (sweep), triangles (breakout), wedges (sweep), flags and pennants (breakout), quasimodo (sweep → breakout), three drives (sweep)                                                 |

## Routes

| Route                           | Page                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `/price-action/`                | Library index: the 30 concepts by family, with the same search, filters and reliability strip as `/concepts/` |
| `/concepts/<id>/…`              | Concept pages, shared with the Liquidity Library; the header, breadcrumbs and navigation show the price action library |
| `/concepts/<id>/compare/`       | The concept's lookalikes first (verdict and ten dimensions, the concept's column emphasised), then its class pairs |
| `/compare/`                     | The six class pairs, then the 21 lookalikes grouped by family                                            |
| `/compare/<a>-vs-<b>/`          | A lookalike: the verdict, both clean examples side by side, the ten dimensions, related comparisons       |
| `/conditions/<id>/`             | The concept table is now split by library                                                                |

`/concepts/` stays the Liquidity Library (48 concepts). The sidebar's Learn group has both libraries.

## Lookalike comparisons

`content/comparisons/lookalikes.yaml` lists pairs of concepts that are easy to confuse on a chart, each with a short
verdict on how to tell them apart:

```yaml
pairs:
  - - triangles
    - wedges
    - >-
      In a **triangle** one side is **flat** … A flat side breaks; a sloped pair sweeps.
```

The ten dimensions are not written per pair. Each cell is taken from the concept's own content, so a comparison can
never drift from the concept pages:

| Dimension             | Source in the concept                                       |
| --------------------- | ----------------------------------------------------------- |
| Smart money objective | `classification.intentNote`                                 |
| Candle behaviour      | `candle:` in `concept.yaml`                                 |
| Structure behaviour   | `structure:` in `concept.yaml`                              |
| Liquidity objective   | the class profile from `base-matrix.yaml` (marked as such)  |
| Confirmation … Targets | the matching `body.md` sections                            |
| Failure conditions    | `classification.failures`                                   |

Where a concept has no text of its own for a dimension (the Liquidity Library concepts in a pair now all carry
`candle:` and `structure:`), its class profile stands in and the cell says so. The compiler rejects a pair that names
an unknown concept and fails if a price action concept is in no pair.

## Scenario engine additions (generator 1.6.0)

Every price action concept has a recipe, and the engine learned what those recipes need. All additions are opt-in, so
Liquidity Library recipes generate as before; the version bump only changes seeds, and every curated example was
regenerated and re-checked.

| Addition                         | Recipe shorthand                                             | Drawn as                                           |
| -------------------------------- | ------------------------------------------------------------ | -------------------------------------------------- |
| Structure mode                   | `structure: true`                                            | HH/HL/LH/LL swing labels; breaks named BOS, CHoCH or MSS; dealing range with EQ |
| Candle shapes on a take          | `take: { candle: pin-bar \| engulfing \| star \| outside-bar \| power-of-three }` | A framed candle formation, checked by QA |
| Candle builds                    | `build: { pattern: candle-range \| inside-bar \| doji }`     | Mother bar, doji or candle range with its pools    |
| Chart patterns                   | `build: { pattern: head-and-shoulders \| triple-top \| triangle \| wedge \| flag \| quasimodo \| three-drives }`, parts such as `hs.neckline`, `tri.high`, `wedge.upper`, `qm.high` | A path through the turning points, with its pools |
| Fresh pools                      | `target: fresh-low` / `fresh-high`                           | A short-term pool formed, then grabbed             |
| Volume imbalances                | `displace: { vi: true }`                                     | VI zones between candle bodies                     |
| Balanced price range             | `take: { resolution: reclaim, imbalance: true }`             | BPR zone where the two gaps overlap                |
| Rejection and propulsion blocks  | `take: { block: rejection }`, `retrace: { propulsion: true }` | RB and PB zones                                    |
| Opening gaps                     | `gap: { direction, size }` (daily reopen at 18:00)           | NDOG zone                                          |
| New retrace targets              | `into: bpr \| volume-imbalance \| ndog \| rejection-block \| propulsion-block` |                                     |

Pattern QA (`src/engines/scenario/pattern-checks.ts`) re-measures every formation and pattern on the finished bars
against its house definition — a pin bar's wick at least twice its body and half its range, a doji's body at most 12%
of its range, a triple top's first two tops within 0.2 ATR, a flag no deeper than 60% of its pole, and so on — and a
scenario fails QA if one does not hold. Mirrored recipes swap directional words in their labels (top/bottom,
rising/falling, above/below) so the narrative reads correctly on both sides.

## Adding a price action concept

1. Add its id to the right group in `src/engines/core/taxonomy.ts` (`MARKET_STRUCTURE_CONCEPTS` and its siblings).
2. Write `content/concepts/<id>/` (six files, as in `content/README.md`, with `candle:` and `structure:` in
   `concept.yaml`) and `content/recipes/<id>.yaml`.
3. Add at least one pair to `content/comparisons/lookalikes.yaml`.
4. `npm run content`, then `npm run content:qa -- --concept=<id>` (126 cells) and `npm test`.

## Known limits

- Chart patterns are drawn as paths through their turning points; their sloped lines (triangle, wedge, flag channel)
  are drawn as pool lines and run to the right edge until they are taken, as trendlines do in the Liquidity Library.
- Volume imbalances and opening gaps are shown on index futures (NAS100, SPX500), where they occur; the other price
  action recipes use FX majors.
- Practice answers are checked on the page but not yet saved, as in the Liquidity Library.
