/**
 * Every content folder has a schema, and every schema glob has a folder, so authored files
 * can never land somewhere the compiler does not validate.
 */

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONTENT_FILE_SCHEMAS, MARKDOWN_PART_SCHEMAS } from '@/schemas';

const CONTENT = fileURLToPath(new URL('../../content', import.meta.url));
const UNVALIDATED = new Set(['assets']);

const folders = readdirSync(CONTENT).filter((name) => statSync(join(CONTENT, name)).isDirectory());
const mapped = new Set(
  [...Object.keys(CONTENT_FILE_SCHEMAS), ...Object.keys(MARKDOWN_PART_SCHEMAS)].map((glob) => glob.split('/')[0]),
);

describe('content folder map', () => {
  it('maps every content folder to a schema', () => {
    expect(folders.filter((folder) => !UNVALIDATED.has(folder) && !mapped.has(folder))).toEqual([]);
  });

  it('has a folder for every schema glob', () => {
    expect([...mapped].filter((folder) => !folders.includes(folder ?? ''))).toEqual([]);
  });
});
