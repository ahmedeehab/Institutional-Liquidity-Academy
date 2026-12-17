# Artifacts (Phase 14, v1.0.0)

The artifact system turns the academy's content and the learner's own records into documents to keep, print and
share: PDF guides, checklists, study notes, flashcard packs, reports, playbooks and learning packages. Everything runs
on the device. Documents are generated in the browser, stored in IndexedDB, previewed in the page and exported as
PDF, HTML, Markdown, CSV, an artifact package (JSON) or a ZIP of all of them. Nothing is uploaded, and generation
works offline once a library's content has been loaded.

## Pages

| Route | Page | What it does |
| --- | --- | --- |
| `/artifacts/` | Dashboard | Counts, six templates to start from, recent artifacts and exports, package import, links to the other pages |
| `/artifacts/templates/` | Templates | The 31 templates by kind, each with what it makes and where its content comes from |
| `/artifacts/builder/?template=` | Builder | The template's settings, Generate (saved at once), then the preview and every export. `&concepts=a,b` preselects concepts; `?id=` changes a saved artifact and regenerates it as a new revision |
| `/artifacts/view/?id=` | Artifact | Preview, export, share, print, copy as Markdown, rename, tag, favourite, duplicate, delete; every revision (open, export or restore it) and the artifact's export log. `&revision=` opens an older revision |
| `/artifacts/library/` | Library | Every artifact: search, filter by kind, favourites, sort, open, edit, duplicate, delete, import |
| `/artifacts/history/` | History | Generations, revisions, restores, imports and exports across the library, by day |
| `/artifacts/exports/` | Export manager | Several artifacts at once as one ZIP (PDF, HTML, Markdown or packages); the export log with "Download again"; import |

Every concept page also links to its guide: **PDF guide** opens the builder on the guide of the concept's library
with that one concept chosen.

## The 31 templates

| Template | Kind | Built from | Contents |
| --- | --- | --- | --- |
| PDF Playbook | Playbooks | Academy | The 20 A+ models (any entry or A+ model can be chosen): model card, window, timeframes, checklist, stop, target, A+ gates, curated grades, the chart, walkthrough, risk example, failures |
| Liquidity Guide | Concept guides | Academy | BSL, SSL, internal and external range liquidity, the draw on liquidity, sweeps, grabs, stop hunts, reclaims, breakouts, failure auctions, voids, generation, transfer, migration, delivery, harvesting, reallocation, cascades, chains (21) |
| Engineered Liquidity Guide | Concept guides | Academy | The 23 engineered pools, arrays and reaction points |
| Session Guide | Concept guides | Academy | Asian, London and New York sessions, killzones, midnight open, Judas swing, session manipulation and inducement, engineered session liquidity (9) |
| A+ Setup Guide | Model guides | Academy | The 20 A+ models with the house rubric and each model's gates |
| Trading Checklist | Playbooks | Both | Before the session; the A+ gates with their rules and the grade bands; each chosen model's checklist, stop and target; the learner's own playbooks' checklists; risk; after the trade |
| Market Structure Guide | Concept guides | Academy | Swings, trend, BOS, iBOS, eBOS, CHoCH, MSS, internal and external structure, weak and strong highs and lows, dealing ranges, displacement, expansion, compression, repricing, OTE (16) |
| MSS Guide | Concept guides | Academy | MSS, displacement, CHoCH, CISD, fake CHoCH, inducement shift |
| CHoCH Guide | Concept guides | Academy | CHoCH, swing points, strong and weak highs and lows, fake CHoCH, MSS |
| BOS Guide | Concept guides | Academy | BOS, iBOS, eBOS, fake BOS, trend structure, internal and external structure, swing points |
| ICT Concept Guide | Concept guides | Academy | 32 concepts: the draw, BSL and SSL, sweeps, displacement, MSS, FVG, IFVG, CE, BPR, volume imbalances, voids, OB, breakers, mitigation, rejection and propulsion blocks, OTE, dealing ranges, premium and discount, killzones, Judas swing, midnight open, SMT, CISD and the ICT models |
| SMC Concept Guide | Concept guides | Academy | 19 concepts: structure, BOS, CHoCH, OB, breakers, mitigation, inducement, IDM, valid pullbacks, POIs, sweeps, premium and discount, FVG |
| FVG Guide | Concept guides | Academy | FVG, IFVG, CE, BPR, volume imbalances, voids, FVG inducement and the gap entries (10) |
| Order Block Guide | Concept guides | Academy | OB, OB inducement and entry, propulsion and rejection blocks, the refined entry, POIs (8) |
| Breaker Guide | Concept guides | Academy | Breakers, the breaker entry, MSS, sweeps, OB |
| Mitigation Block Guide | Concept guides | Academy | Mitigation blocks, breakers, rejection blocks, failure auctions |
| SMT Guide | Concept guides | Academy | SMT divergence and continuation, correlated pairs, SMT inducement and the SMT models (7) |
| AMD Guide | Model guides | Academy | Accumulation and distribution campaigns and liquidity, session manipulation, the Judas swing, the daily power of three (7) |
| PO3 Guide | Model guides | Academy | The daily and A+ power of three, the midnight open, the Asian session, the Judas swing, killzones |
| Silver Bullet Guide | Model guides | Academy | The silver bullet and its A+ version, killzones, the New York session, displacement, the FVG |
| Venom Guide | Model guides | Academy | The Venom model, CISD, the Asian and London sessions, sweeps |
| Study Notes | Study tools | Both | Per concept: definition, objective, how to spot it (as a checklist), key points, what to watch for, two questions, the learner's own concept notes and writing lines |
| Flashcard Pack | Study tools | Both | Cards to cut out and fold, a revision list, CSV and an Anki import file; all cards, only the ones started (with their next review), or only those due within a week |
| Quiz Report | Reports | Records | Score per quiz, by kind, accuracy by concept, the concepts to revise first, every quiz, the questions missed with their answers |
| Learning Progress Report | Reports | Records | Mastery by domain and library, levels, concepts in progress, what to study next, study time by area, lessons, achievements |
| Simulator Report | Reports | Records | Net R, win rate, process score, cumulative R, R per session, by mode, challenges, every session |
| Trading Journal Report | Reports | Records | Results, the equity curve, the R distribution, breakdowns by session, playbook version, classification, condition, instrument, weekday, hour, direction and archetype, mistakes and their cost, insights, every trade; optionally one playbook's trades |
| Weekly Review | Reports | Records | Study time per day, questions, flashcards, lab rounds, levels reached, simulator and journal results, the day and week reviews written that week, and a plan for the next week |
| Monthly Review | Reports | Records | The same for a month, by week, with the week reviews and goals for the next month |
| Personal Playbook | Playbooks | Records | One playbook: about, context, time, liquidity, trigger, entry, risk, targets and management, invalidation, examples, the checklist on its own page, versions, how its trades have done |
| Custom Learning Package | Packages | Both | For the chosen concepts, any of: guide chapters, study notes, a quiz with its answer key, flashcards, checklists; the ZIP adds every format |

Every guide chapter can carry sixteen parts: definition and profile, institutional objective, smart money narrative,
the chart of the clean example, the mechanics step by step, the ten study examples (bullish, bearish, consolidation,
trending, volatile, failed, trap, multi-timeframe, real market, risk management) with the nine curated examples,
behaviour in the fourteen market conditions, timeframe roles and relationships, the real-market walkthrough, the risk
management example (entry, stop, target, ticks, position size on a 10,000 USD account at 1%), the model card and A+
gates, failures, misconceptions and lookalikes, key points, practice questions, flashcards, and the learner's notes.
Three depths (summary, standard, complete) preselect parts; each part can be switched on or off.

## Customization

Title, subtitle, "prepared for" and an introduction in Markdown; the concepts and their order (any concept of any
library); the parts and depth; the period of a report (all time, the last N days, an ISO week, a month or two dates,
in the profile's time zone); the playbook; questions per concept and where the answers go (under each question, in an
answer key at the end, or none for a test); which flashcards and their layout; the parts of a package; whether the
checklists include the learner's playbooks; and the look: A4 or US Letter, three text sizes, five colours (one for
black-and-white printing), the cover, the contents and chapter page breaks.

## How it works

```
Builder settings ─► generate.ts ─► guide, practice and catalog chunks (fetched once, cached offline)
                                 └► records from IndexedDB (only what the template reads)
                 ─► template builder ─► ArtifactDocument (plain JSON) ─► saved: artifacts + artifactRevisions
ArtifactDocument ─► PDF writer · HTML · Markdown · CSV · package · ZIP ─► download or share ─► artifactExports
```

- **Document model** (`src/engines/artifacts/types.ts`): sections (chapters and sections) of sixteen block types:
  heading, paragraph, list, checklist, table, callout, facts, stats, bars, line, figure, cards, questions, writing
  lines, rule and page break. Templates build documents; renderers read nothing else.
- **Guide chunks** (`public/generated/guides/`, written by `scripts/content/guides.ts`): every concept's teaching
  content converted to blocks at compile time, its study guide and a chart figure of its clean example (the bars of
  the focus window, merged when there are more than 110, with the levels, zones, markers and session bands the
  narrative refers to), plus a catalog chunk (domains, prerequisites, classes, the rubric) for reports. 520 KB gzip
  for all six libraries; runtime-cached, not precached (R91).
- **PDF writer** (`src/engines/artifacts/pdf/`): PDF 1.7 with the five standard fonts in WinAnsi encoding and their
  Adobe metrics, so nothing is embedded and text is selectable and searchable. A cover, a clickable contents page,
  bookmarks for every chapter and section, running headers, "page n of N" footers, external links, document metadata
  and Flate-compressed pages. Layout breaks paragraphs line by line, keeps headings with what follows, repeats table
  headers and splits rows taller than a page, splits callouts, scales bar charts across pages, draws candlestick
  figures, bar and line charts as vectors, checkboxes, and flashcards as fold-over cut-outs. The same document always
  gives the same bytes (R94).
- **Characters**: WinAnsi covers Latin-1 and the typographic marks; arrows and maths signs fall back to ASCII and other
  accented letters lose their accent. Text in other scripts (Arabic, Chinese, emoji) prints as "?" in the PDF; the
  export says how many characters were lost and points to the HTML export or "Open to print", which keep every script.
- **Preview**: the HTML export's own markup in a shadow root, so the preview and the HTML file are the same; long
  documents preview their first twelve chapters (R96).
- **Storage** (IndexedDB schema 4, R95): `artifacts` holds light records (title, template, settings, stats, tags,
  favourite, history), `artifactRevisions` one document per revision (the newest 25 per artifact),
  `artifactExports` the log (format, file name, size, pages, SHA-256, method). Files are not stored: any export is
  rebuilt from its revision and checked against the SHA-256 of the file sent. Deleting an artifact tombstones it; the
  30-day purge takes its revisions and exports. Profile deletion and backups include all three tables.
- **Sharing**: Share hands the file to the system share sheet where the browser can share files (Android and iOS),
  and downloads it elsewhere; "Open to print" opens the HTML in a new tab for the browser's print or save as PDF; the
  artifact package (`.ila-artifact.json`) imports into another installation with its settings and look, checked by a
  Zod schema first (R98). There is no server, so there are no share links.

## Files

| Path | What |
| --- | --- |
| `src/engines/artifacts/` | Document model, template catalog and concept sets, settings, text helpers, the content converter, the chart figure, chart geometry, palette, PDF writer (`pdf/`), HTML, Markdown and CSV renderers (`render/`), exports and the package |
| `src/content-runtime/guide-types.ts`, `study-guide.ts`, `study-types.ts` | Guide chunk types; the study guide builder shared by the concept pages and the guide chunks |
| `scripts/content/guides.ts` | Writes the guide and catalog chunks |
| `src/db/records/artifacts.ts`, `src/db/repositories/artifacts.ts` | Records and the repository |
| `src/schemas/artifact.ts` | The package schema |
| `src/features/artifacts/lib/` | Data loading, the 31 builders (`builders/`), generation, storage, exporting |
| `src/features/artifacts/components/` | The seven pages' components, the preview, the export panel, the builder sections |
| `src/app/(shell)/artifacts/` | The routes |

## Tests

- `tests/unit/artifacts-engine.test.ts`: PDF validity (header, every object at its cross-reference offset, page
  count, outline, metadata, text, Flate streams that inflate), determinism, table headers repeated across pages, A4
  and Letter, encoding and its fallbacks, chart geometry, a figure from a generated scenario, the content converter,
  HTML, Markdown, CSV, ZIP and the package schema, settings normalization and periods.
- `tests/unit/artifact-templates.test.ts`: all 31 templates built from the compiled chunks and synthetic records
  (quizzes, simulator sessions, journal trades, a playbook, progress, reviews, notes, card states) and from empty
  records, validated by the schema and rendered to PDF; the teaching depth of a guide; the numbers of the reports.
- `tests/unit/db/artifacts.test.ts`: revisions and pruning, metadata updates, the export log, soft delete and purge,
  profile deletion, a backup round trip.
- `tests/component/artifacts.test.tsx`: the template gallery, the concept picker, the parts picker.
- `tests/e2e/artifacts.spec.ts` (desktop and Pixel 7): a guide generated, previewed and downloaded as a real PDF; a
  checklist exported as Markdown, ZIP and a package that imports back; several artifacts exported as one ZIP and a past
  export rebuilt byte for byte; Share handing a valid PDF to the system share sheet (a stand-in for the device's,
  which records what it was given), logged as shared; the PDF guide link of a concept page.
