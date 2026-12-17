# Practice, search, settings and the Chart Lab

## Runtime content

The compiler writes the practice chunks to `public/generated/practice/` under content-hashed names (R80): one file per
library with every concept's questions, flashcards, their compiled Markdown, the recipe, the example slots and the
A+ model's grading, plus the search index. The index (`index.json` › `practice`) points to them; `content-runtime/chunks.ts`
loads them (`loadPracticeLibrary`, `loadSearchChunk`) once per page. The service worker caches them on first use, so
practice and search work offline afterwards; they are not precached (the install stays small).

## Quizzes (`engines/quiz`)

- `assembleQuiz` picks text questions (single choice, multi-select, true or false) round-robin across the concepts of
  the scope, in a seeded order, and shuffles each question's options with the seed; the same seed gives the same quiz.
- `scoreTextResponse` scores single choice and true or false as right or wrong, and multi-select with partial credit
  (each correct pick counts, each wrong pick takes one back), correct only on an exact match.
- The shared `QuizRunner` (`components/practice`) shows one question at a time with immediate feedback and saves each
  checked answer through `recordPracticeAnswer` with the quiz's metadata: the attempt keeps the items exactly as shown.
  A timed quiz (45 seconds a question) ends when its clock runs out; `recordQuizFinish` closes it, unanswered items
  scoring nothing. Assessments and timed and daily quizzes have a pass mark (70%).
- Quiz ids: `daily:<date>`, `custom:<scope>:<seed>`, `assessment:<track>/<module>`, `lesson:<id>` (checkpoints).

## Flashcards (`engines/srs`)

- `scheduler.ts` is the only module that imports ts-fsrs. Memory is stored as plain numbers (`FsrsMemoryState`):
  `nextMemory`, `previewMemory` (the interval of each rating) and `retrievability`. Learning steps 1 and 10 minutes,
  relearning 10 minutes, 90% desired retention, a 365-day maximum interval.
- `queue.ts` builds a session: learning cards due first, then due reviews (most overdue first, at most 200), then new
  cards in curriculum order up to 15 a day (fewer when some were introduced today), siblings buried, interleaved so no
  more than two cards of one concept come in a row. Cram mode takes every card and changes no schedule.
- Each rating writes the card's state and a review log in one transaction (`cards.recordReview`) and a learning
  statement with the rating (`recordCardReview`). Cards are filed under their library's deck (`library:<id>`).

## Drills

Ten drills (`features/practice/lib/drills.ts`) are Learning Lab runs with fixed settings (lab, scope, level, condition,
rounds) and a fresh seed; the drills page shows each one's best finished run.

## Search (`engines/search`)

MiniSearch over the library's entries (concepts with aliases, lessons, glossary terms with abbreviations, lookalike
comparisons, market conditions, labs and pages) and, in the browser, the learner's journal entries and playbooks.
Titles weigh most, then aliases, keywords and summaries; prefix matching and short fuzzy matching; every word must
match, falling back to any word; an exact title or alias match comes first. The query is kept in the URL (`?q=`); the
command palette's last item opens the search page.

## Settings

The settings page edits the active profile's preferences, saved as they change: theme, motion, sound, the display time
zone, the daily goal, the default instrument, risk per trade, account currency and starting balance, chart volume and
magnet, the backup reminder and the telemetry switch (off; nothing leaves the device). Backups, import and storage stay
on `/settings/data/`.

## Chart Lab

`/chart/?concept=<id>` generates any concept of the six libraries with the example viewer: every archetype and
condition, new seeds, timeframes, overlay layers, the step-by-step narrative, the grade for A+ models, and the links to
add a playbook or journal the idea.
