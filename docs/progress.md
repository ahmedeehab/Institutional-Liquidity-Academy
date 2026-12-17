# Progress tracking (Phase 13, v0.13.0)

The academy keeps a record of what you learn and practise — concepts opened, questions answered, lab rounds,
simulator trades, journal reviews, flashcard ratings and active study time — and turns it into mastery by concept,
statistics for every part of the app, weekly and monthly progress, streaks against a daily goal, and achievements.
Everything is computed in the browser from the profile's own records. Blueprint §16; decisions R70–R79 in
[`architecture.md`](architecture.md).

| Route | Page |
| --- | --- |
| `/progress/` | The performance dashboard: streak, today against the goal, this week against the last, mastery by level and library, the domain radar, what to work on next, achievements, the last six months |
| `/progress/?view=mastery` | Topic mastery: libraries, every concept with its level and breadth, the competency matrix |
| `/progress/?view=practice` | Quiz history: attempts, accuracy by question type, the most missed questions |
| `/progress/?view=recognition` | Pattern recognition: the five labs, archetypes, conditions, classes, confusion matrices |
| `/progress/?view=simulator` | Simulator statistics: trades, process against outcome, process by week, modes |
| `/progress/?view=journal` | Journal statistics: entries, results in R, reviews, checklist, mistakes, net R by month |
| `/progress/?view=activity` | Weekly and monthly progress (`&period=month`, `&key=2026-W51` or `2026-12`), and the daily goal |
| `/progress/?view=achievements` | Every achievement by category |
| `/` | Home's "Today" panel: the goal ring, the streak, this week, what to work on next, achievements |
| `/profile/` | The active profile's record and unlocked achievements, and the profiles on this device |

## The parts

```
engines/progress/
  statements     the learning record's vocabulary (verbs, object types, sources), all the database imports (R70)
  types          activity, streaks, periods, statistics, facts, achievements, the snapshot
  inputs         the structural shapes the statistics read (database records are passed as they are)
  calendar       days, ISO weeks and months as pure arithmetic · dates: the day an instant falls on in a zone
  activity       goals and streaks · periods: day totals, weeks and months · practice · recognition · simulator
  journal        statistics per source · learning: progress by library · facts · achievements · snapshot
engines/mastery/
  types · config (the model's parameters) · evidence (statements as evidence) · model (tracing and levels)
  analysis (the domain radar, the competency matrix, weak spots)
lib/activity-clock.ts · activity-areas.ts      active time, booked by area and day (R72)
lib/progress-record.ts                         what pages call: a concept view, a practice answer, a card rating
lib/progress-log.ts                            the writes behind them (loaded on demand)
lib/progress-sources.ts                        every source of a profile, read for the tracker and the pages
lib/progress-tracker.ts                        mastery, achievements and the snapshot (loaded on demand)
components/providers/progress-runtime.tsx      starts the clock and runs the tracker, once the browser is idle
components/domain/concept-visit.tsx            records a concept page's visit
components/layout/use-nav-badges.ts            the streak badge, from the same rules
features/progress/
  components/  progress-page (tabs) · overview · views (mastery, practice, recognition, simulator, journal,
               activity, achievements, loaded together) · charts · goal-ring · parts · today-panel · profile-overview
  hooks/       use-progress (sources as a live query, the model) · use-snapshot (home and the profile)
  lib/model.ts the model the views share · server.ts the concepts' domains and prerequisites as indexes
```

## What is recorded

Every source writes xAPI-style statements to `progressEvents` (actor = the profile; append-only), and some keep a
richer record of their own:

| When | Statement | Also |
| --- | --- | --- |
| A concept page is opened | `viewed` `concept`, once a day per concept, source `library` | — |
| A self-check answer is checked | `answered` `question` with the response, source `quiz`, the example's archetype, condition and timeframe | The attempt in `quizAttempts` (quiz id `practice:<concept>`), per-question figures in `questionStats` |
| A flashcard is rated on the practice tab | `reviewed` `card`, success for "Got it" | — |
| A lab round is answered | `scored` `scenario`, score and pass (70) | The run in `labRuns`; since v0.13.0 each round keeps its `truth` (R79) |
| A simulator trade closes | `traded` `trade`, the process score, R in the response | The session in `simSessions` |
| A journal entry is first reviewed | `reviewed` `trade`, the checklist kept | The entry in `journalEntries` |
| The app is in use | — | Active minutes per day and area in `activity` (schema version 3, R71) |

A self-check is one attempt per visit to the practice tab: the first answer to each question counts, and a retry after
the explanation is practice, not evidence (R75). When every question has an answer the attempt is finished with its
score; an attempt left part-way is closed as abandoned when the next one starts, and shown as left part-way after 12
hours.

## Active time, goals and streaks

- **The clock** (R72) counts while the page is visible and its window focused, and stops two minutes after the last
  input (pointer, key, wheel, touch, scroll), so reading without touching anything still counts for two minutes. Time
  is booked to the area of the route on screen (libraries and lessons, the lab, practice, the simulator and charts,
  the journal, playbooks, progress, elsewhere) and to the calendar day in the profile's zone. It is written about once
  a minute and whenever the page is hidden; two tabs can run clocks, and only the visible, focused one counts. Each
  write is a transaction that adds to the day's record, so two tabs flushing at once both count.
- **The goal** is the profile's `dailyGoalMinutes` (5 to 240; set on the weekly view). Each day keeps the goal in force
  when it was written, so a new goal applies from today and never rewrites past days (R73).
- **The streak** counts days in a row with the goal met, ending today if today's is met, else yesterday: today never
  breaks a streak. One missed day per ISO week is kept by a freeze, spent automatically while a streak is running; a
  frozen day keeps the streak but does not add to it. Before time tracking began (the profile's first activity record),
  a day with any statement counts as met, so a streak earned before v0.13.0 carries over.
- The heatmap and the weekly view show each day as met, kept by a freeze, under the goal, or missed.

## Mastery (§16.2)

Each statement becomes evidence for the concepts it names (`engines/mastery/evidence.ts`): a view introduces a
concept; a multiple-choice answer is `quiz-choice`, a chart question (`classify-event`, `grade-setup`, …) `quiz-chart`;
a lab round is a `drill` (right at 70); a simulator trade is right at a process score of 70; a journal review counts
towards practising only; a flashcard rating is `flashcard`.

Every concept is replayed from the whole record in time order (R74). Knowledge tracing moves p by each type's
parameters, and the example's archetype scales the step: chart recognition and trades are harder to guess than
multiple choice, and messy, failed, trap and multi-inducement examples count more than clean ones.

| Evidence | pLearn | pSlip | pGuess |
| --- | --- | --- | --- |
| Multiple choice, lesson checkpoint | 0.08 | 0.10 | 0.25 |
| Chart question | 0.10 | 0.10 | 0.12 |
| Lab round | 0.12 | 0.10 | 0.08 |
| Simulator trade | 0.10 | 0.15 | 0.08 |
| Flashcard | 0.05 | 0.10 | 0.30 |

Archetype weights: clean 0.7, complex 0.85, advanced, multi-timeframe and multi-liquidity 0.9, messy, failed, trap and
multi-inducement 1; evidence without an archetype 0.8. The prior is 0.1.

| Level | Rule |
| --- | --- |
| Not started | No evidence |
| Introduced | Opened, nothing answered |
| Practising | Any scored evidence |
| Proficient | p ≥ 0.8, right answers in five archetypes or more, failed and trap among them |
| Mastered | Proficient, and right in four market conditions and three timeframes or more, with right answers at least 21 days apart (flashcard stability once the flashcard engine reports it) |
| Institutional | Mastered, and ten simulator trades or more on the concept at an average process of 80 or more |

Levels follow the current state, so lapses can bring a concept back to practising. The replay also records when each
level was first reached; the weekly view counts concepts reaching proficient or above as milestones. The domain radar
weights each concept by one plus the number of concepts that list it as a prerequisite, and counts concepts never
practised as zero. Weak spots, most pressing first: low accuracy (p under 0.5 after three answers), proficient-level
accuracy without the failed and trap examples, a month without practice, proficient without four conditions, opened but
never practised.

## Statistics

| View | Computed from |
| --- | --- |
| Learning progress | Each library's concepts by level; opened, practised and proficient shares |
| Topic mastery | The replay above: level, p, right of all answers, archetypes, conditions and timeframes read right, last practised; the matrix of concept × archetype, condition or timeframe |
| Quiz history | Every attempt (first answers), accuracy with a Wilson interval, accuracy by question type, the questions most often missed |
| Pattern recognition | Lab runs by lab (average, pass rate, best run, the last ten rounds against the ten before); lab rounds and chart questions by archetype, condition and class; what each class was called, and the grade given against the rubric's |
| Simulator | Trades from the learning record (those of deleted sessions left out): win rate, expectancy, net R, mean process, process against outcome, the longest run of trades at 70 or more, process by week; sessions by mode, challenges passed and failed, gauntlets finished, sessions traded by a playbook |
| Journal | The journal engine's samples: entries by kind, closed trades, win rate, expectancy and net R, review status, the checklist kept, entries planned by a playbook, reviews written, the commonest mistakes with their R, net R by month |
| Weekly and monthly | Every source summed per day in the profile's zone, then over an ISO week or a calendar month, beside the one before: active time by area, goal days, questions and accuracy, lab rounds, simulator trades and process, journal entries, concepts opened and practised, milestones |

## Achievements

Achievements are thresholds on facts computed from every source (R76), so one unlocks whichever part of the app moved
its fact; once unlocked it keeps the time it first unlocked. Thirty-five in eight categories:

| Category | Achievements |
| --- | --- |
| Learning | First steps (1 concept opened), Explorer (25), Scholar (100), Well read (a concept in each library) |
| Practice | First answer, Question bank (100 answered), Sharp (500 right), Clean sheet (a self-check of five or more all right) |
| Pattern recognition | Into the lab, All five labs, Lab regular (10 runs), Flawless (a run at 100), Trap reader (50 trap or failed examples read right), Class act (100 takes classified right) |
| Simulator | First fill, Process over outcome (50 trades at 70+), Disciplined (10 in a row), Funded (a challenge passed), Ran the gauntlet, By the book (a session by a playbook) |
| Journal | Dear diary (first entry), Reviewer (25 reviewed), Reflective (10 daily or weekly reviews) |
| Playbooks | Rulebook (a version saved), Backtested (a scan) |
| Consistency | Warming up (3-day streak), A week straight (7), Habit (30), Goal getter (50 goal days), Time in (25 hours) |
| Mastery | Getting a feel (10 practised), Proficient (1), Broad base (25 proficient), Mastered (1), Institutional (1) |

A toast announces each unlock (three at most, then a count); a first run over an existing history announces them as
one.

## The tracker (§16.4)

```
page writes a statement ──► progress.recorded ─┐
simulator trade closes ──► trade.closed ───────┤        ProgressRuntime (mounted when the browser is idle)
journal saved / review written / scan / session│──► debounce 1.5 s ──► progress-tracker (loaded on demand)
activity crosses the goal ──► activity.flushed ┘                         │
                                                  load every source ─────┤
                                                  replay mastery ────────┼──► mastery (changed records only)
                                                  facts ► achievements ──┼──► achievements (new ones only) ► toast
                                                  streak, week, spots ───┴──► kv `<profile>:progress.snapshot`
live queries ◄────────────────────────────────────────────────────────────────┘
```

The tracker recomputes from scratch every time — at this scale a few milliseconds — so its first run after the app
starts (four seconds after the browser is idle) is the daily consistency pass, and nothing kept incrementally can
drift. The progress page computes its model from the same sources with the same engines, as a live query: a write in
any tab updates it. Home and the profile page read the tracker's snapshot and this week's activity instead, with a few
small queries (R77). The streak badge in the navigation uses the same streak rules, loaded after the page.

## Storage

| Table or key | Holds |
| --- | --- |
| `activity` (new, schema version 3) | One record per profile and day: active ms, ms by area, the goal that day, first and last write; index `[profileId+day]` |
| `progressEvents` | The statements |
| `quizAttempts`, `questionStats` | Self-check attempts and per-question figures |
| `mastery` | Each concept's state as last computed (id `profile:concept`) |
| `achievements` | Unlocked achievements (id `profile:achievement`) |
| `kv` `<profile>:progress.snapshot` | The tracker's snapshot for home and the profile page |

The upgrade from version 2 only adds the table (a unit test opens a version 2 database and upgrades it). Backups
include `activity`; a backup from an older version restores without it. Restoring with merge keeps the newer record
of a day, not the sum of two devices' time.

## Performance

The progress page is 329.0 KB (budget 340 KB); the overview ships with it and the other views load together when the
first is opened. The profile page is 310.1 KB (320 KB). The runtime is mounted when the browser is idle, and the
clock, the writer and the tracker load on demand, so other pages gain 0.4 to 2.5 KB (home 303.5 KB with its panel's
loader; the streak badge's rules load after the page). The page receives the concepts' domains and prerequisites as
indexes (titles come from the navigation manifest), about 2 KB compressed in each of its three precached files. The
precache grows from 3,038 KB to 3,119 KB (431 files), and its budget rises to 3,200 KB (R78).

## Tests

- `tests/unit/progress-engine.test.ts` — days and ISO weeks in zones, streaks (freezes, goals per day, legacy days),
  weekly and monthly totals, quiz history, recognition matrices, simulator and journal statistics, facts and
  achievements.
- `tests/unit/mastery-engine.test.ts` — tracing by evidence type and archetype, every level's gate, lapses, evidence
  from statements, the domain radar's weights, weak spots.
- `tests/unit/progress-capture.test.ts` — the activity repository, the clock (idle, hidden, focus, areas, midnight),
  concept views, practice attempts and question statistics, card ratings, and the tracker writing mastery and
  achievements once.
- `tests/unit/database.test.ts` — the tables (33 since the artifacts of Phase 14), the upgrades from versions 1, 2 and 3.
- `tests/component/progress.test.tsx` — the dashboard, the mastery table and matrix, the weekly view against the week
  before, achievements, the recognition matrices, and the practice tab saving its answers.
- `tests/e2e/progress.spec.ts` — a concept opened and a question answered, the first achievements unlocked, the quiz
  history, the concept's level, the goal changed, home and the profile page, on desktop and phone.

## Limits and next steps

- Flashcard stability replaces the retention proxy when the flashcard engine (FSRS) records card states; quiz-engine
  attempts appear in the quiz history as they are, since it reads every `quizAttempts` record.
- Lessons will add `lesson` evidence (checkpoints, completions) when the lesson player exists.
- Learning paths (§17) can read the mastery records and weak spots as they are.
- Changing the display time zone moves the day boundary from then on; days already written keep their keys.
