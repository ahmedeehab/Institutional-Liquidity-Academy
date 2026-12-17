# Liquidity Library (Phase 4)

> Phase 5 added the [Price Action Library](price-action-library.md) on the same engine and pages: 30 more concepts,
> lookalike comparisons and generator 1.6.0. Counts below are for the Liquidity Library alone unless they say otherwise.

The Liquidity Library is the reference module of the academy: the 48 concepts of the Engineered Liquidity Framework,
each with its mechanics, the six classification fields, its behaviour in 14 market conditions, generated examples for
9 archetypes in any of those conditions, a multi-timeframe view, comparisons and practice. Around it sit the
comparison engine pages, the market-condition pages and the glossary.

## What is in it

| Part                      | Count                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| Concepts                  | 48: 15 engineered liquidity, 10 creation models, 11 manipulation models, 12 advanced          |
| Condition cells           | 672 (48 × 14): reliability tier, behaviour and risk note for each                             |
| Curated examples          | 432 (48 × 9), every one generated and QA-checked at build time                                |
| Example cells on demand   | 6,048 (48 × 9 × 14), generated in the browser; all 6,048 pass the generator's QA self-check   |
| Timeframe profiles        | 384 (48 × 8 timeframes) and 288 relationship notes (48 × 6)                                   |
| Questions and flashcards  | 239 questions (48 of them chart questions classified from ground truth) and 194 flashcards    |
| Comparison engine         | 6 pairs × 10 dimensions                                                                       |
| Glossary                  | 96 terms with house definitions; contested terms carry a "usage differs" note                 |

Probability and reliability are shown as the author's assessment (low, moderate, high) with the outcome they refer
to. They are never typed numbers (blueprint decision D3); measured rates come from the user's own journal later.

## Routes

| Route                          | Page                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| `/concepts/`                   | Library index: search, filters (family, class, intent, level), reliability strip per card |
| `/concepts/<id>/`              | Overview: definition, intent, the clean example, key points, misconceptions, at a glance  |
| `/concepts/<id>/mechanics/`    | Formation to management, beside the clean example's step-by-step narrative                |
| `/concepts/<id>/classification/` | The six fields, and the failed archetype as a live example                              |
| `/concepts/<id>/conditions/`   | 14-row matrix; each row opens the examples tab in that condition                          |
| `/concepts/<id>/examples/`     | The example viewer: 9 archetypes × 14 conditions, seeds, timeframes, layers, narrative     |
| `/concepts/<id>/mtf/`          | Timeframe roles, the six relationships, and a three-timeframe chart stack                 |
| `/concepts/<id>/compare/`      | Lookalike comparisons (if any), then every class pair that involves the concept's class    |
| `/concepts/<id>/practice/`     | Self-check (including a chart to classify) and the concept's flashcards                   |
| `/compare/`, `/compare/<pair>/` | The six class pairs and the lookalikes; each with both clean examples and the ten dimensions |
| `/conditions/`, `/conditions/<id>/` | Each condition: description, teaching notes, generator settings, every concept by library |
| `/glossary/`, `/glossary/<term>/` | A–Z with search; definitions, related concepts and terms                               |

Every page is prerendered by the static export; example charts are generated on the client.

## How the pieces fit

```
content/ (YAML + Markdown) ──► scripts/content/build.ts ──► src/generated/ (manifest + compiled content)
                                     │  validates (Zod), checks coverage,           │
                                     │  compiles Markdown, QA-checks examples       ▼
                                     └─────────────────────────────────► server components (build time)
                                                                                   │ recipe, overlays, modifiers
                                                                                   ▼
                       Web Worker: engines/scenario (generate) ◄── example viewer (client) ──► Lightweight Charts
```

- **Content compiler** (`scripts/content/`): see `content/README.md`. It writes `src/generated/manifest.json` (the
  full manifest, read at build time through `content-runtime/catalog.ts`), `src/generated/nav-manifest.json` (ids,
  titles, families and aliases: the only manifest that reaches the browser, through `content-runtime/nav-catalog.ts`,
  for breadcrumbs, the command palette and backups) and `src/generated/content/` (the library index and one file per
  concept), and keeps a QA cache so unchanged examples are not regenerated.
- **Library loader** (`src/content-runtime/library.server.ts`): reads the compiled files at build time. Server
  components only.
- **Scenario engine** (`src/engines/scenario/`): seeded synthetic markets with ground truth. A recipe, a market
  condition overlay, an archetype modifier and a seed always produce the same bars, annotations and narrative. Bars
  are built at one minute, in New York time (January and February 2026, UTC−5), and every timeframe is aggregated
  from them, so all timeframes nest. The engine records what it engineered (pools, takes, displacement, arrays,
  structure breaks, the trade plan) and runs a detector over its own output; a scenario passes QA only when the
  detector agrees with the ground truth. Guards keep resting pools from being taken by noise; when a trendline closes
  in on a flat guard on the other side, the flat guard gives way and its pool is marked broken where price crosses it.
- **Example cells** (`src/engines/scenario/examples.ts`): the one rule that turns a concept × archetype × condition ×
  seed into a generation request, shared by the compiler's QA and the browser, so a link always shows the chart that
  was checked.
- **Generation in the browser** (`src/workers/scenario-client.ts` and `scenario-worker.ts`, used through the
  `useScenario` hook in `src/components/charts/use-scenario.ts`): a shared Web Worker with an in-memory cache keyed by
  `exampleKey`, which includes the generator version. The hook reports the worker's state to the workers store. Where a
  worker cannot start (an old browser, or offline: the worker's bootstrap script is left out of the service worker's
  cache because it reads its chunk list from the URL fragment), generation runs on the page.
- **Chart** (`src/components/charts/scenario-chart.tsx` and `src/chart-engine/primitives/annotation-layer.ts`): one
  Lightweight Charts 5 pane plus one series primitive that draws session bands, zones, pool levels, trendlines and
  channel lines, structure breaks, event markers, the trade plan and the delivery path. With a cursor set, only what
  was knowable at that moment is drawn (decision D8). Times inside a bar are placed between bars (the chart library
  converts whole bar indexes only), and when two labels would overlap the less important one is left out. The chart
  loads lazily, after the page.

## Commands

| Command              | Use                                                                    |
| -------------------- | ---------------------------------------------------------------------- |
| `npm run content`    | Compile content (runs automatically before dev, build, typecheck, lint and test) |
| `npm run content -- --force` | Recompile even when nothing changed                            |
| `npm run content:qa` | Generate all example cells (9,828 across both libraries) and report QA per concept (about 4 minutes) |

## Adding or changing a concept

1. Edit the files in `content/concepts/<id>/` and `content/recipes/<id>.yaml` (formats in `content/README.md`).
2. `npm run content` reports any schema, reference or coverage error with the file and key.
3. `npm run content:qa -- --concept=<id>` checks all 126 example cells of that concept.
4. `npm test` checks, among other things, that the recipe's main take has the concept's class.

## Known limits

- Practice answers are saved since v0.13.0 (a quiz attempt per visit, the first answer to each question counting) and
  feed mastery ([`progress.md`](progress.md)); spaced review is in Flashcards ([`practice.md`](practice.md)).
- Example scenarios use six instruments (EURUSD, GBPUSD, NAS100, SPX500, XAUUSD, XAGUSD); recipes choose a profile and
  the seed chooses the instrument.
- Turbopack also copies the worker's TypeScript source to `out/_next/static/media/`; it is never loaded.
