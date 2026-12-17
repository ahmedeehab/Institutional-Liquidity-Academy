# Curriculum and the study guide

## Tracks, modules and lessons

`content/tracks/curriculum.yaml` places every library concept in exactly one module of the ten tracks; the compiler
(`scripts/content/practice.ts`, `compileCurriculum`) turns it into the manifest's tracks, modules and lessons and fails
the build when a concept is missing, taught twice, or a module teaches nothing.

| Lesson type | Made from | Page content |
| --- | --- | --- |
| `concept` (172) | A concept id | Summary, definition, institutional objective, smart money narrative, the clean example chart, formation, confirmation, invalidation, entry, stop, targets, management, key points, misconceptions, a checkpoint of the concept's questions, and a link to the full concept page |
| `case-study` (14) | A market condition (`condition-<id>`) | What the condition looks like, how to trade it, the concepts most reliable in it |
| `walkthrough` (1) | Hand-written (`how-the-academy-works`) | How the academy is organized and how to use it |

Modules end with an assessment (`/learn/<track>/<module>/assessment/`): a quiz on the module's concepts (three
questions per concept, at most 25, pass mark 70%, the same set all day), Learning Lab runs in each condition for the
market-condition modules, and nothing for the orientation module.

Lesson progress is stored in `lessonProgress` (one record per profile and lesson): opening a lesson starts it,
"Mark lesson complete" completes it, and checkpoint answers are kept with it. Each start and completion is also a
learning statement (`started` / `completed`, object type `lesson`), so mastery and progress see lessons. The track and
module pages show ticks and "n of m done".

The navigation manifest that every page carries holds tracks and modules but not lessons (R82): a lesson's title for
breadcrumbs comes from its concept or condition.

## The study guide on concept pages

`features/concepts/study.server.ts` builds, at build time, from the compiled bundle and one generated example (the
clean archetype with its curated seed):

- the **smart money narrative**: the generated narrative steps of the clean example;
- the **ten study examples**: bullish, bearish, consolidation, trending and volatile (the clean archetype in those
  conditions, with the concept's own reliability and note for each), failed, trap and multi-timeframe (the curated
  archetype cells), the real-market walkthrough and the risk example; each opens the examples tab on its cell;
- the **real-market example**: the concept's timeframe roles, formation, the session window of its main run (from the
  recipe's anchor), confirmation and entry, invalidation, and practice on the learner's own prices in Replay;
- the **risk management example**: the clean example's plan sized with the execution engine's `sizeByRisk` for a
  10,000 USD account at 1%, with direction, stop distance in ticks, position size, risk and reward in money and R. When
  the smallest tradable size forces more than 1%, the page says so.

The guide is deterministic: every build renders the same page.
