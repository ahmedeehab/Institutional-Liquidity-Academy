/**
 * Generates docs/data-model-index.md: every TypeScript file under src/ with the interfaces,
 * types, constants and classes it exports. Run with `npm run docs:models`.
 */

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'docs', 'data-model-index.md');

interface FileExports {
  file: string;
  interfaces: string[];
  types: string[];
  constants: string[];
  classes: string[];
  functions: string[];
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });
}

function collect(path: string): FileExports {
  const source = readFileSync(path, 'utf8');
  const grab = (pattern: RegExp) => [...source.matchAll(pattern)].map((match) => match[1] ?? '');
  return {
    file: relative(ROOT, path).split('\\').join('/'),
    interfaces: grab(/^export interface (\w+)/gm),
    types: grab(/^export type (\w+)/gm),
    constants: grab(/^export const (\w+)/gm),
    classes: grab(/^export class (\w+)/gm),
    functions: grab(/^export function (\w+)/gm),
  };
}

const files = walk(SRC)
  .map(collect)
  .filter(
    (entry) =>
      entry.interfaces.length +
        entry.types.length +
        entry.constants.length +
        entry.classes.length +
        entry.functions.length >
      0,
  )
  .sort((a, b) => a.file.localeCompare(b.file));

const totals = files.reduce(
  (sum, entry) => ({
    interfaces: sum.interfaces + entry.interfaces.length,
    types: sum.types + entry.types.length,
    constants: sum.constants + entry.constants.length,
    classes: sum.classes + entry.classes.length,
    functions: sum.functions + entry.functions.length,
  }),
  { interfaces: 0, types: 0, constants: 0, classes: 0, functions: 0 },
);

const lines = [
  '# Data model index',
  '',
  `Generated from \`src/\`: ${files.length} files, ${totals.interfaces} interfaces, ${totals.types} type aliases, ` +
    `${totals.constants} exported constants (vocabularies and schemas), ${totals.classes} ${totals.classes === 1 ? 'class' : 'classes'}, ${totals.functions} exported functions.`,
  '',
  '| File | Interfaces | Types | Constants and schemas |',
  '| --- | --- | --- | --- |',
  ...files.map(
    (entry) =>
      `| \`${entry.file}\` | ${entry.interfaces.join(', ') || '—'} | ${entry.types.join(', ') || '—'} | ${
        [...entry.constants, ...entry.classes, ...entry.functions].join(', ') || '—'
      } |`,
  ),
  '',
];

writeFileSync(OUT, lines.join('\n'));
console.log(`Wrote ${relative(ROOT, OUT)}: ${files.length} files`, totals);
