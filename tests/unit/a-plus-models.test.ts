/**
 * The compiled A+ Trade Models library: 20 models in four families, each upgrading one entry model; the grading block
 * that names its own gates and windows; clean examples that grade A+ under the house rubric, and curated grades and
 * grading questions that match the grader; lookalikes, glossary links and routes.
 */

import { describe, expect, it } from 'vitest';
import { buildBreadcrumbs, routeChain } from '@/components/layout/breadcrumbs-model';
import { activeNav } from '@/config/navigation';
import { LIBRARY_INDEX_ROUTES } from '@/config/routes';
import { matchRoute } from '@/config/route-utils';
import {
  A_PLUS_MODEL_CONCEPT_GROUPS,
  A_PLUS_MODEL_CONCEPT_IDS,
  ENTRY_MODEL_CONCEPT_IDS,
  LIBRARY_FAMILIES,
  libraryOfFamily,
} from '@/engines/core';
import { GRADE_FACTOR_IDS, gradeScenario } from '@/engines/grading';
import { DEFAULT_SESSION_PROFILE } from '@/engines/scenario/session-clock';
import { mainTake } from '@/engines/scenario/transform';
import { conceptBundle as bundle, curatedExample, generateCell, libraryIndex as index } from '../helpers/library';

const rubric = index.grading!;

function grading(id: string) {
  const block = bundle(id).grading;
  if (!block) throw new Error(`${id} has no grading block`);
  return block;
}

describe('the A+ trade models library', () => {
  it('has 20 models in four families of five, all in the A+ library', () => {
    expect(A_PLUS_MODEL_CONCEPT_IDS).toHaveLength(20);
    expect(Object.keys(A_PLUS_MODEL_CONCEPT_GROUPS)).toEqual([...LIBRARY_FAMILIES['a-plus-models']]);
    for (const [family, ids] of Object.entries(A_PLUS_MODEL_CONCEPT_GROUPS)) {
      expect(ids, family).toHaveLength(5);
      for (const id of ids) {
        const card = index.concepts.find((candidate) => candidate.id === id);
        expect(card?.family, id).toBe(family);
        expect(card?.library, id).toBe('a-plus-models');
      }
    }
    expect(libraryOfFamily('confluence-stack')).toBe('a-plus-models');
    expect(index.concepts.filter((card) => card.library === 'a-plus-models')).toHaveLength(20);
  });

  it('classifies each model by its recipe’s main take, and gives each a model card', () => {
    const classes: Record<string, number> = {};
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const { concept, recipe, model, md } = bundle(id);
      expect(mainTake(recipe.events)?.resolution, id).toBe(concept.classification.primary);
      classes[concept.classification.primary] = (classes[concept.classification.primary] ?? 0) + 1;
      expect(recipe.htf, id).toBe('with');
      expect(model, id).toBeDefined();
      expect(model!.checklist, id).toBeGreaterThanOrEqual(4);
      for (const key of ['model.window', 'model.stop', 'model.target']) expect(md[key], `${id} ${key}`).toBeDefined();
    }
    expect(classes).toEqual({ sweep: 18, breakout: 1, reclaim: 1 });
  });

  it('upgrades one entry model each, with gates and windows the rubric and the session profile know', () => {
    const windows = new Set(DEFAULT_SESSION_PROFILE.windows.map((window) => window.id));
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const block = grading(id);
      expect(ENTRY_MODEL_CONCEPT_IDS as readonly string[], id).toContain(block.upgrades);
      for (const factor of block.requires) expect(GRADE_FACTOR_IDS as readonly string[], id).toContain(factor);
      for (const window of block.windows) expect(windows.has(window), `${id} ${window}`).toBe(true);
    }
    expect(grading('a-plus-unicorn-smt').requires).toEqual(['smt', 'confluence']);
    expect(grading('a-plus-silver-bullet').windows).toEqual(['silver-bullet-am']);
    expect(bundle('silver-bullet').grading).toBeUndefined();
  });

  it('compares every model with the entry model it upgrades, and links the glossary', () => {
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const upgrades = grading(id).upgrades;
      expect(
        index.lookalikes.some(
          (pair) => (pair.a === id && pair.b === upgrades) || (pair.b === id && pair.a === upgrades),
        ),
        `${id} is compared with ${upgrades}`,
      ).toBe(true);
    }
    const terms = new Map(index.glossary.map((term) => [term.id, term]));
    for (const id of [
      'a-plus-setup',
      'setup-grade',
      'grading-gate',
      'daily-bias',
      'trade-location',
      'first-presented-gap',
      'pre-trade-checklist',
    ])
      expect(terms.has(id), id).toBe(true);
    expect(terms.get('smt-divergence')?.relatedConceptIds).toContain('a-plus-smt-reversal');
    expect(terms.get('killzone')?.definition).toMatch(
      /New York PM session \(13:30 to 16:00\).*a session, not a killzone/,
    );
  });
});

describe('grading the examples', () => {
  it('grades every clean example A+, with every gate and the model’s own', () => {
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const scenario = curatedExample(id);
      expect(scenario.qa.passed, id).toBe(true);
      const report = gradeScenario(scenario, rubric, grading(id))!;
      expect(report.grade, `${id}: missed ${report.missedGates.join(', ')}`).toBe('A+');
      expect(report.rewardRisk, id).toBeGreaterThanOrEqual(2);
      for (const factor of grading(id).requires) {
        expect(
          report.factors.find((item) => item.id === factor),
          `${id} ${factor}`,
        ).toMatchObject({
          met: true,
          gate: true,
        });
      }
    }
  });

  it('takes the sweep inside the model’s own window, at the minute the narrative gives', () => {
    const report = gradeScenario(curatedExample('a-plus-silver-bullet'), rubric, grading('a-plus-silver-bullet'))!;
    expect(report.factors.find((factor) => factor.id === 'time')?.evidence).toMatch(/in the AM silver bullet/);
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const scenario = curatedExample(id);
      const time = gradeScenario(scenario, rubric, grading(id))!.factors.find((factor) => factor.id === 'time')!;
      if (/reached its extreme at \d\d:\d\d New York time/.test(time.evidence)) continue;
      const clock = /came at (\d\d:\d\d) New York time/.exec(time.evidence)?.[1];
      expect(clock, id).toBeDefined();
      expect(
        scenario.groundTruth.narrative.some((step) => step.text.includes(`${clock} New York time`)),
        `${id}: the narrative also puts the take at ${clock}`,
      ).toBe(true);
    }
  });

  it('stores curated grades that the grader reproduces', () => {
    const tally: Record<string, number> = {};
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const block = grading(id);
      expect(block.curated.clean, id).toBe('A+');
      for (const archetype of ['clean', 'trap', 'failed'] as const) {
        const expected = block.curated[archetype];
        const report = gradeScenario(curatedExample(id, archetype), rubric, block);
        expect(report?.grade ?? null, `${id} ${archetype}`).toBe(expected ?? null);
      }
      for (const grade of Object.values(block.curated)) if (grade) tally[grade] = (tally[grade] ?? 0) + 1;
    }
    expect(Object.keys(tally).sort()).toEqual(['A', 'A+', 'B', 'C']);
  });

  it('asks each model’s grading question about an example that is not A+, and the grader agrees', () => {
    for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
      const question = bundle(id).questions.find((item) => item.id === `${id}-q-grade`);
      expect(question?.type, id).toBe('grade-setup');
      if (question?.type !== 'grade-setup' || question.answer.type !== 'grade-setup') continue;
      const media = question.media;
      expect(media?.type, id).toBe('scenario');
      if (media?.type !== 'scenario') continue;
      const { archetype, condition, seed } = media.scenario;
      if (!archetype || !condition) throw new Error(`${id}: the grading question names no example`);
      expect(archetype, id).not.toBe('clean');
      expect(question.answer.grade, id).toBe(grading(id).curated[archetype]);
      expect(question.answer.grade, id).not.toBe('A+');
      const report = gradeScenario(generateCell(id, { condition, archetype, seed }), rubric, grading(id));
      expect(report?.grade, id).toBe(question.answer.grade);
      expect(question.points, id).toBe(3);
    }
  });
});

describe('routing', () => {
  it('puts A+ models and the checklist under the A+ library', () => {
    expect(LIBRARY_INDEX_ROUTES['a-plus-models']).toBe('aPlusModels');
    expect(matchRoute('/a-plus-models/')?.id).toBe('aPlusModels');
    const checklist = matchRoute('/a-plus-models/checklist/')!;
    expect(checklist.id).toBe('aPlusChecklist');
    expect(buildBreadcrumbs(checklist).map((item) => item.label)).toEqual([
      'Learn',
      'A+ trade models',
      'Pre-trade checklist',
    ]);
    const match = matchRoute('/concepts/a-plus-silver-bullet/examples/')!;
    expect(buildBreadcrumbs(match).map((item) => item.label)).toEqual([
      'Learn',
      'A+ trade models',
      'A+ Silver Bullet',
      'Examples',
    ]);
    expect(activeNav('conceptTab', routeChain(match))).toMatchObject({ childId: 'learn.a-plus-models' });
    expect(activeNav('aPlusChecklist', routeChain(checklist))).toMatchObject({ childId: 'learn.a-plus-models' });
  });
});
