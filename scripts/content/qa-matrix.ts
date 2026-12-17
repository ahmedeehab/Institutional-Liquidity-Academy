/**
 * Scenario QA across every example cell: each concept × 9 archetypes × 14 conditions, with the same
 * deterministic seed the example viewer uses. Slow (minutes); run on demand with `npm run content:qa`.
 * Reports the pass rate per concept and lists failing cells. Exit code 1 if any concept is below --min (default 0.9).
 */

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXAMPLE_ARCHETYPES, MARKET_CONDITIONS } from '../../src/engines/core';
import type { CompiledConceptBundle, LibraryIndex } from '../../src/content-runtime/library-types';
import { exampleRequest, scenarioInputsFrom, type ScenarioInputs } from '../../src/engines/scenario/examples';
import { generateScenario } from '../../src/engines/scenario/generate';
import { hashString } from '../../src/engines/scenario/prng';

const ROOT = join(import.meta.dirname, '..', '..');
const OUT = join(ROOT, 'src', 'generated', 'content');
const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8')) as LibraryIndex;
const inputs: ScenarioInputs = scenarioInputsFrom(index);
const minArg = process.argv.indexOf('--min');
const minRate = minArg > 0 ? Number(process.argv[minArg + 1]) : 0.9;
const only = process.argv.find((arg) => arg.startsWith('--concept='))?.slice('--concept='.length);

const report: { concept: string; passed: number; total: number; failures: string[] }[] = [];
const started = Date.now();
for (const file of readdirSync(join(OUT, 'concepts')).sort()) {
  const bundle = JSON.parse(readFileSync(join(OUT, 'concepts', file), 'utf8')) as CompiledConceptBundle;
  const id = bundle.concept.id;
  if (only && id !== only) continue;
  let passed = 0;
  const failures: string[] = [];
  for (const archetype of EXAMPLE_ARCHETYPES) {
    const slot = bundle.concept.examples.find((candidate) => candidate.archetype === archetype);
    for (const condition of MARKET_CONDITIONS) {
      // Same rule as the example viewer: the curated seed for the curated cell, else a derived one.
      const curated = slot?.condition === condition ? slot.seeds[0] : undefined;
      const seed = curated ?? hashString(`${id}|${archetype}|${condition}`) % 100_000;
      const result = generateScenario(exampleRequest({ recipe: bundle.recipe, condition, archetype, seed }, inputs));
      if (result.ok && result.value.qa.passed) passed++;
      else
        failures.push(
          `${archetype}:${condition}:${seed} ${
            result.ok
              ? result.value.qa.mismatches
                  .filter((m) => m.severity === 'error')
                  .map((m) => m.detected)
                  .join('; ')
              : result.error.message
          }`,
        );
    }
  }
  const total = EXAMPLE_ARCHETYPES.length * MARKET_CONDITIONS.length;
  report.push({ concept: id, passed, total, failures });
  console.log(`${id.padEnd(40)} ${passed}/${total}${failures.length ? `  e.g. ${failures[0]}` : ''}`);
}
const passed = report.reduce((sum, row) => sum + row.passed, 0);
const total = report.reduce((sum, row) => sum + row.total, 0);
writeFileSync(join(OUT, 'qa-matrix.json'), JSON.stringify({ generatedAt: Date.now(), passed, total, report }, null, 1));
console.log(
  `QA matrix: ${passed}/${total} cells pass (${((passed / Math.max(1, total)) * 100).toFixed(1)}%) in ${((Date.now() - started) / 1000).toFixed(0)}s`,
);
if (report.some((row) => row.passed / row.total < minRate)) process.exit(1);
