# Inducement Library (Phase 6)

The Inducement Library is the third reference module of the academy. It takes the framework's **engineered
inducement** apart: the structure that defines inducement, the pools that carry it, the points of interest it guards
and the traders it traps. Every concept is classified with the house system (sweep, grab, reclaim, breakout, hybrid)
by how its main take resolves on the chart.

The specification names engineered inducement as a manipulation model and asks for multi-inducement examples, but
defines no inducement concept list, so this phase defined one: 20 concepts in four families. Each has everything a
Liquidity Library concept has — mechanics, the six classification fields, 14 condition cells, 9 generated example
archetypes, 8 timeframe profiles, 6 relationships, practice — plus candle and structure profiles and at least one
lookalike comparison.

## What is in it

| Part                     | Count                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Concepts                 | 20: 5 structural, 5 pool, 5 point-of-interest, 5 trader-trap                                  |
| Condition cells          | 280 (20 × 14)                                                                                 |
| Curated examples         | 180 (20 × 9), each generated and QA-checked at build time                                     |
| Example cells on demand  | 2,520 (20 × 9 × 14); with the other two libraries, 12,348 cells                               |
| Questions and flashcards | 101 questions (20 of them chart questions classified from ground truth) and 81 flashcards     |
| Lookalike comparisons    | 19 new pairs (40 in all); every inducement concept is in at least one                         |
| Glossary                 | 15 new terms (146 in all); `inducement` and `judas-swing` now link to the new concepts         |

### The 20 concepts

| Family                 | Concept (class)                                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structural inducement  | Inducement (IDM) (sweep), valid pullback (sweep), inducement shift (sweep), false break of structure (reclaim), false change of character (reclaim)     |
| Pool inducement        | Equal-level inducement (sweep), trendline inducement (sweep), inducement ladder (sweep), compression inducement (sweep), session inducement (sweep)     |
| POI inducement         | Decisional POI (sweep), extreme POI (sweep), order block inducement (sweep), fair value gap inducement (sweep), OTE inducement (sweep)                  |
| Trader traps           | Confirmation trap (reclaim), counter-trend inducement (breakout), news inducement (sweep), SMT inducement (sweep), two-sided inducement (sweep)        |

Sixteen are sweeps because inducement is mostly taken by a run that closes back inside; the three reclaims are the
failed signals (a false BOS, a false CHoCH, a failed confirmation), and the counter-trend base is the one that breaks.

## Routes

| Route                     | Page                                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `/inducement/`            | Library index: the 20 concepts by family, with the same search, filters and reliability strip as `/concepts/` |
| `/concepts/<id>/…`        | Concept pages, shared with the other libraries; header, breadcrumbs and navigation show the inducement library |
| `/compare/`               | Lookalikes now grouped by the family of their most specific concept (price action, then inducement families)   |
| `/conditions/<id>/`       | The concept table has a third group                                                                       |

`LIBRARY_INDEX_ROUTES` in `src/config/routes.ts` maps each library to its index page; breadcrumbs, the concept
eyebrow link and the active navigation item all read it, so a fourth library needs one entry there.

## Scenario engine additions (generator 1.6.0, unchanged)

All additions are opt-in recipe fields. Recipes that do not use them generate byte-for-byte what they did in v0.5.1:
the fingerprint of all 9,828 earlier example cells is identical, so `GENERATOR_VERSION` stays 1.6.0 and no earlier
seed or link changes.

| Addition                       | Recipe shorthand                                     | Effect                                                                                              |
| ------------------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Inducement pool                | `build: { …, idm: true }`                            | The pool on the build's own side is labelled **IDM** on the chart and named as the inducement in the narrative |
| Placement in front of a zone   | `build: { …, front: order-block \| fvg \| ote \| any }` | The swing or equal level forms 0.25–0.5 ATR in front of the nearest untapped zone of the reversal's direction |
| Placement by distance          | `build: { …, offset: [low, high] }`                  | The level forms this many ATR from price (default 0.8–1.5)                                           |
| Take into a point of interest  | `take: { …, poi: order-block \| fvg \| breaker \| ote \| any }` | A sweep's wick runs on into the nearest untapped zone beyond the pool (within 1.3 ATR; 0.3 for a grab) and taps it; the zone is labelled **POI** |
| Decoy                          | `retrace: { …, decoy: true }`                        | The zone is tapped, reacts, then is closed through; labelled **decoy**. The setup does not fail and the next retrace finds the next zone |
| Scheduled release              | top-level `news: { clock: "08:30", title, jump }`    | The recipe always has the release; the main take is drawn as the spike                               |

Two QA checks were added: a point of interest must contain the extreme of the take that tapped it, and a decoy must
print a close beyond its far edge. On the chart, the IDM, POI and decoy labels win when labels would overlap. The compiler's curated-seed search tries up to ten seeds for a recipe with a `poi`
or `decoy` and keeps the first that passes QA and shows them (falling back to the first that passes QA); other recipes
keep the first passing seed of four, as before.

How often the on-demand cells show what the recipe aims at (126 cells per concept, measured with the probe in the
review notes): the POI is tapped in every cell for the decisional POI, equal-level inducement and SMT inducement, and
in 104 to 123 for the IDM, inducement shift and OTE inducement; the decoy is traded through in every cell for order
block and gap inducement and in 112 for the extreme POI. Where no zone is in reach the take is a plain sweep and the
narrative says nothing about a POI.

## Adding an inducement concept

1. Add its id to the right group in `src/engines/core/taxonomy.ts` (`STRUCTURAL_INDUCEMENT_CONCEPTS` and siblings).
2. Write `content/concepts/<id>/` (six files, with `candle:` and `structure:`) and `content/recipes/<id>.yaml`.
3. Add at least one pair to `content/comparisons/lookalikes.yaml`; a Liquidity Library concept in a pair needs
   `candle:` and `structure:` too.
4. `npm run content`, then `npm run content:qa -- --concept=<id>` (126 cells) and `npm test`.

## Known limits

- The take reaches a point of interest only when one is within 1.3 ATR beyond the pool; trendline, ladder,
  compression and session recipes tap one in some cells and not in others, and the trendline run never does (the
  line drifts away from the zones the impulse left).
- Structure labels name breaks as they print; a false break is named as a reclaim in the narrative and by the recipe's
  label, not relabelled on the chart.
- Practice answers are checked on the page but not yet saved, as in the other libraries.
