/**
 * JavaScript budget for the static export (Blueprint §22.1, revised in docs/architecture.md): the compressed
 * JavaScript a modern browser downloads to render each kind of page. Run after `npm run build`.
 *
 * Counts every <script src> in the page's HTML except `noModule` ones (legacy polyfills modern browsers skip).
 * Chunks loaded later (the chart, the scenario engine, dialogs) are not counted: they load on demand.
 * Also checks the service worker's install: every file it precaches, compressed. It grows with each library index
 * and shell page, so it has a budget of its own. Exit code 1 when anything is over its budget.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const OUT = join(import.meta.dirname, '..', '..', 'out');

/**
 * Budgets in KB of gzip JavaScript. Raise one only with a reason recorded in docs/architecture.md. v1.0 (R81) raised
 * six by 2 KB: every page carries the navigation manifest, which grew with 34 concepts, their glossary terms and the
 * curriculum's modules. Phase 14 (R93) raised by 2 KB (3 for the journal import) the eight pages left within 1 KB of
 * theirs: every page carries the artifact routes, their palette entries and five icons (1.8 KB).
 */
const BUDGETS: { label: string; page: string; kb: number }[] = [
  { label: 'Home (shell only)', page: 'index.html', kb: 310 },
  { label: 'Learn', page: 'learn/index.html', kb: 310 },
  { label: 'Glossary term', page: 'glossary/liquidity/index.html', kb: 310 },
  { label: 'Library index', page: 'price-action/index.html', kb: 315 },
  { label: 'Inducement index', page: 'inducement/index.html', kb: 315 },
  { label: 'Sessions index', page: 'sessions/index.html', kb: 315 },
  { label: 'Entry models index', page: 'entry-models/index.html', kb: 315 },
  { label: 'A+ models index', page: 'a-plus-models/index.html', kb: 315 },
  { label: 'Pre-trade checklist', page: 'a-plus-models/checklist/index.html', kb: 315 },
  { label: 'Concept overview', page: 'concepts/liquidity-sweeps/index.html', kb: 337 },
  { label: 'Concept examples tab', page: 'concepts/head-and-shoulders/examples/index.html', kb: 339 },
  { label: 'A+ model examples tab', page: 'concepts/a-plus-smt-reversal/examples/index.html', kb: 339 },
  { label: 'Lookalike comparison', page: 'compare/triangles-vs-wedges/index.html', kb: 335 },
  { label: 'Data and storage', page: 'settings/data/index.html', kb: 372 },
  { label: 'Learning lab', page: 'lab/index.html', kb: 330 },
  { label: 'Lab guide and setup', page: 'lab/plan/index.html', kb: 330 },
  { label: 'Lab player', page: 'lab/play/index.html', kb: 345 },
  { label: 'Lab run review', page: 'lab/run/index.html', kb: 345 },
  { label: 'Simulator home', page: 'simulator/index.html', kb: 340 },
  { label: 'Simulator session', page: 'simulator/session/index.html', kb: 345 },
  { label: 'Simulator debrief', page: 'simulator/debrief/index.html', kb: 330 },
  { label: 'Replay', page: 'replay/index.html', kb: 320 },
  { label: 'Journal', page: 'journal/index.html', kb: 349 },
  { label: 'Journal entry', page: 'journal/entry/index.html', kb: 362 },
  { label: 'Journal analytics', page: 'journal/analytics/index.html', kb: 345 },
  { label: 'Journal import', page: 'journal/import/index.html', kb: 335 },
  { label: 'Journal review', page: 'journal/review/index.html', kb: 334 },
  { label: 'Journal print view', page: 'journal/print/index.html', kb: 330 },
  { label: 'Playbooks', page: 'playbooks/index.html', kb: 330 },
  { label: 'Playbook builder', page: 'playbooks/edit/index.html', kb: 362 },
  { label: 'Playbook page', page: 'playbooks/view/index.html', kb: 350 },
  { label: 'Playbook print view', page: 'playbooks/print/index.html', kb: 315 },
  { label: 'Progress', page: 'progress/index.html', kb: 340 },
  { label: 'Profile', page: 'profile/index.html', kb: 320 },
  { label: 'Practice', page: 'practice/index.html', kb: 310 },
  { label: 'Quizzes', page: 'practice/quizzes/index.html', kb: 325 },
  { label: 'Quiz player', page: 'practice/quizzes/play/index.html', kb: 305 },
  { label: 'Quiz result', page: 'practice/quizzes/result/index.html', kb: 300 },
  { label: 'Flashcards', page: 'practice/flashcards/index.html', kb: 325 },
  { label: 'Flashcard review', page: 'practice/flashcards/review/index.html', kb: 305 },
  { label: 'Drills', page: 'practice/drills/index.html', kb: 315 },
  { label: 'Search', page: 'search/index.html', kb: 325 },
  { label: 'Settings', page: 'settings/index.html', kb: 325 },
  { label: 'Chart Lab', page: 'chart/index.html', kb: 330 },
  { label: 'Track', page: 'learn/market-mechanics-and-structure/index.html', kb: 310 },
  { label: 'Module', page: 'learn/market-mechanics-and-structure/market-structure/index.html', kb: 310 },
  { label: 'Lesson', page: 'learn/market-mechanics-and-structure/market-structure/internal-bos/index.html', kb: 320 },
  {
    label: 'Module assessment',
    page: 'learn/market-mechanics-and-structure/market-structure/assessment/index.html',
    kb: 300,
  },
  { label: 'Artifacts', page: 'artifacts/index.html', kb: 322 },
  { label: 'Artifact library', page: 'artifacts/library/index.html', kb: 331 },
  { label: 'Artifact templates', page: 'artifacts/templates/index.html', kb: 310 },
  { label: 'Artifact builder', page: 'artifacts/builder/index.html', kb: 340 },
  { label: 'Artifact', page: 'artifacts/view/index.html', kb: 330 },
  { label: 'Artifact history', page: 'artifacts/history/index.html', kb: 317 },
  { label: 'Export manager', page: 'artifacts/exports/index.html', kb: 332 },
];

/**
 * The precache that a first visit downloads in the background, in KB of gzip. Raised from 2,250 KB with the
 * simulator (Phase 10, decision R34): four routes, the execution and evaluation engines and the CSV importer; to
 * 2,800 KB with the journal (Phase 11, R54): six routes and the parts they load on demand; to 3,100 KB with the
 * playbooks (Phase 12, R69): four routes, the scanner, the rule checks in the journal and the simulator, and the
 * on-demand chunks that each carry their own copy of the feature registry; and to 3,200 KB with progress tracking
 * (Phase 13, R78): two routes, the progress views, the tracker and the activity clock, the tracker and the progress
 * page each with their copy of the mastery and progress engines; and to 3,500 KB with v1.0 (R80): twelve routes (the
 * practice hub, quizzes with their player and results, flashcards with the review, drills, search, settings, the
 * sessions library and the Chart Lab), the FSRS scheduler and the search engine. The practice chunks themselves are
 * runtime-cached, not precached. Raised to 3,900 KB with the artifacts (Phase 14, R92): seven routes, and the template
 * builders, the PDF writer, the HTML and Markdown renderers and the ZIP writer they load on demand, so a guide or a
 * report can be generated and exported offline. The guide chunks (about 520 KB) are runtime-cached, not precached.
 */
const PRECACHE_BUDGET_KB = 3900;

if (!existsSync(OUT)) {
  console.error('No out/ folder: run `npm run build` first.');
  process.exit(1);
}

const gzipCache = new Map<string, number>();
function gzipBytes(file: string): number {
  let size = gzipCache.get(file);
  if (size === undefined) {
    size = gzipSync(readFileSync(join(OUT, file)), { level: 9 }).byteLength;
    gzipCache.set(file, size);
  }
  return size;
}

let failed = 0;
const rows: string[] = [];
for (const budget of BUDGETS) {
  const html = readFileSync(join(OUT, budget.page), 'utf8');
  const scripts = new Set<string>();
  for (const tag of html.match(/<script\b[^>]*\bsrc="[^"]+"[^>]*>/g) ?? []) {
    if (/\bnoModule\b/i.test(tag)) continue;
    const src = /\bsrc="\/?([^"?#]+)/.exec(tag)?.[1];
    if (src?.endsWith('.js')) scripts.add(src);
  }
  const kb = [...scripts].reduce((sum, file) => sum + gzipBytes(file), 0) / 1024;
  const over = kb > budget.kb;
  if (over) failed++;
  rows.push(
    `${over ? '✗' : '✓'} ${budget.label.padEnd(24)} ${kb.toFixed(1).padStart(6)} KB / ${String(budget.kb).padStart(3)} KB  ${scripts.size} files  (${budget.page})`,
  );
}
// The service worker's precache: page URLs ("/learn/") map to their index.html.
const sw = readFileSync(join(OUT, 'sw.js'), 'utf8');
// The offline fallback is listed twice (precache and fallback entry); count each file once.
const precached = [...new Set([...sw.matchAll(/url:"([^"]+)"/g)].map((match) => match[1]!))].map((url) => {
  const path = url.replace(/^\//, '');
  return path === '' || path.endsWith('/') ? `${path}index.html` : path;
});
const missing = precached.filter((file) => !existsSync(join(OUT, file)));
const precacheKb =
  precached.filter((file) => existsSync(join(OUT, file))).reduce((sum, file) => sum + gzipBytes(file), 0) / 1024;
const precacheOver = precacheKb > PRECACHE_BUDGET_KB || precached.length === 0 || missing.length > 0;
if (precacheOver) failed++;
rows.push(
  `${precacheOver ? '✗' : '✓'} ${'Service worker precache'.padEnd(24)} ${precacheKb.toFixed(0).padStart(6)} KB / ${PRECACHE_BUDGET_KB} KB  ${precached.length} files${missing.length > 0 ? `, ${missing.length} missing: ${missing.slice(0, 3).join(', ')}` : ''}`,
);

console.log(rows.join('\n'));
if (failed > 0) {
  console.error(`${failed} budget${failed === 1 ? '' : 's'} exceeded.`);
  process.exit(1);
}
