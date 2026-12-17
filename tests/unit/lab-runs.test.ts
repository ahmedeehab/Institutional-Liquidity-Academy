/**
 * Running the Learning Lab: settings in the URL, the compiled chunks the player loads, round preparation from the
 * chunks (as the browser does it, with the generator called directly), and the review's regeneration of a round.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LabInputsChunk, LabLibraryChunk } from '@/content-runtime/library-types';
import { LIBRARY_IDS } from '@/engines/core';
import { LAB_IDS, perfectResponse, scoreResponse, type LabRunSettings } from '@/engines/lab';
import { exampleRequest } from '@/engines/scenario/examples';
import { generateScenario } from '@/engines/scenario/generate';
import { GENERATOR_VERSION } from '@/engines/scenario/version';
import { labCatalog, playCell, prepareRound, type Generate } from '@/features/lab/lib/rounds';
import { scopeFromParam, settingsFromQuery, settingsToQuery } from '@/features/lab/lib/settings';
import { runScore, sameSettings } from '@/features/lab/lib/storage';
import { libraryIndex } from '../helpers/library';

const chunkIndex = libraryIndex.lab!.chunks;
const readChunk = <T>(url: string) => JSON.parse(readFileSync(join(process.cwd(), 'public', url), 'utf8')) as T;
const inputs = readChunk<LabInputsChunk>(chunkIndex.inputs);
const libraries = LIBRARY_IDS.map((id) => readChunk<LabLibraryChunk>(chunkIndex.libraries[id]));
const catalog = labCatalog(inputs, libraries);

const generate: Generate = (cell, scenarioInputs) => {
  const result = generateScenario(exampleRequest(cell, scenarioInputs));
  return result.ok ? Promise.resolve(result.value) : Promise.reject(new Error(result.error.message));
};

const settings = (patch: Partial<LabRunSettings> = {}): LabRunSettings => ({
  lab: 'plan',
  scope: { kind: 'all' },
  level: 'standard',
  condition: null,
  rounds: 5,
  seed: 20_261_215,
  ...patch,
});

describe('run settings in the URL', () => {
  it('round-trips every setting', () => {
    const original = settings({ scope: { kind: 'library', library: 'inducement' }, condition: 'news', rounds: 10 });
    const query = new URLSearchParams(
      Object.entries(settingsToQuery(original)).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    expect(settingsFromQuery(query)).toEqual({ ok: true, settings: original });
  });

  it('fills the defaults and leaves a missing seed to the player', () => {
    expect(settingsFromQuery(new URLSearchParams('lab=map'))).toEqual({
      ok: true,
      settings: { lab: 'map', scope: { kind: 'all' }, level: 'foundation', condition: null, rounds: 5, seed: null },
    });
  });

  it('refuses what it cannot play', () => {
    for (const query of [
      '',
      'lab=chart',
      'lab=map&level=expert',
      'lab=map&condition=storm',
      'lab=map&rounds=7',
      'lab=map&seed=-1',
      'lab=map&scope=library:forex',
    ])
      expect(settingsFromQuery(new URLSearchParams(query)).ok, query).toBe(false);
    expect(scopeFromParam('concept:liquidity-sweeps')).toEqual({ kind: 'concept', concept: 'liquidity-sweeps' });
    expect(scopeFromParam('concept:../x')).toBeNull();
  });

  it('knows two runs with the same settings play the same markets', () => {
    expect(sameSettings(settings(), settings())).toBe(true);
    expect(sameSettings(settings(), settings({ seed: 1 }))).toBe(false);
    expect(runScore([{ score: 80 }, { score: 61 }])).toBe(71);
    expect(runScore([])).toBe(0);
  });
});

describe('the lab chunks', () => {
  it('carry the scenario inputs, the rubric and each library’s concepts with their recipes', () => {
    expect(inputs.generatorVersion).toBe(GENERATOR_VERSION);
    expect(inputs.contentVersion).toBe(libraryIndex.contentVersion);
    expect(inputs.rubric?.factors).toHaveLength(12);
    for (const chunk of libraries) {
      const cards = libraryIndex.concepts.filter((card) => card.library === chunk.library && card.labs.length > 0);
      expect(chunk.concepts.map((concept) => concept.id)).toEqual(cards.map((card) => card.id));
      for (const concept of chunk.concepts) {
        expect(concept.labs).toEqual(cards.find((card) => card.id === concept.id)!.labs);
        expect(concept.timeframes.clean).toBeDefined();
      }
    }
    // Content-hashed names: a changed chunk gets a new URL.
    expect(chunkIndex.inputs).toMatch(/^\/generated\/lab\/inputs\.[0-9a-f]{12}\.json$/);
  });

  it('give every lab concepts in every library', () => {
    for (const lab of LAB_IDS)
      for (const library of LIBRARY_IDS)
        expect(
          catalog.refs.some((ref) => ref.library === library && ref.labs.includes(lab)),
          `${lab} ${library}`,
        ).toBe(true);
  });
});

describe('rounds', () => {
  it.each(LAB_IDS.map((lab) => [lab]))('%s: prepares playable rounds that a perfect answer aces', async (lab) => {
    for (let round = 0; round < 3; round++) {
      const prepared = await prepareRound(settings({ lab }), catalog, round, generate);
      expect(prepared, `round ${round}`).not.toBeNull();
      const { task, bundle } = prepared!;
      expect(task.lab).toBe(lab);
      expect(scoreResponse(task, perfectResponse(task), { bundle, rubric: catalog.rubric }).score).toBe(100);
    }
  });

  it('regenerates a recorded round exactly, for the review', async () => {
    const prepared = (await prepareRound(settings(), catalog, 1, generate))!;
    const replayed = (await playCell('plan', prepared.cell, catalog, generate))!;
    expect(replayed.task).toEqual(prepared.task);
  });

  it('keeps a concept run on its concept, and finds nothing for a concept without the lab', async () => {
    const id = catalog.refs.find((ref) => ref.labs.includes('draw'))!.id;
    const prepared = await prepareRound(
      settings({ lab: 'draw', scope: { kind: 'concept', concept: id } }),
      catalog,
      0,
      generate,
    );
    expect(prepared?.cell.conceptId).toBe(id);
    expect(
      await prepareRound(settings({ scope: { kind: 'concept', concept: 'no-such-concept' } }), catalog, 0, generate),
    ).toBeNull();
  });
});
