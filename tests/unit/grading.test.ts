/**
 * The setup grader: the house rubric as compiled, the grade bands, model gates, and grading real generated scenarios
 * (a report per factor, with evidence, never changing the scenario). Also the recipe fields added with it.
 */

import { describe, expect, it } from 'vitest';
import { GRADE_FACTOR_IDS, SETUP_GRADES, gradeFromFactors, gradeScenario, type GradeFactorId } from '@/engines/grading';
import { ScenarioRecipeSchema } from '@/schemas/content/scenario';
import { expandRecipe } from '../../scripts/content/recipes';
import { libraryIndex as index, curatedExample } from '../helpers/library';

const rubric = index.grading!;
const gates = rubric.factors.filter((factor) => factor.gate).map((factor) => factor.id);
const extras = rubric.factors.filter((factor) => !factor.gate).map((factor) => factor.id);

describe('the house rubric', () => {
  it('has twelve factors in six groups, thirteen points and seven gates', () => {
    expect(rubric.factors.map((factor) => factor.id).sort()).toEqual([...GRADE_FACTOR_IDS].sort());
    expect(rubric.factors.reduce((sum, factor) => sum + factor.weight, 0)).toBe(13);
    expect(gates).toEqual(['htf-bias', 'draw', 'time', 'liquidity', 'shift', 'location', 'reward']);
    expect(rubric.grades.map((band) => band.grade)).toEqual([...SETUP_GRADES]);
    for (const factor of rubric.factors) expect(index.md[`grading.factor.${factor.id}`], factor.id).toBeDefined();
    for (const grade of SETUP_GRADES) expect(index.md[`grading.grade.${grade}`], grade).toBeDefined();
  });
});

describe('grading from factors', () => {
  const grade = (met: GradeFactorId[], extra: GradeFactorId[] = []) => gradeFromFactors(rubric, new Set(met), extra);

  it('needs every gate and three extras for A+', () => {
    expect(grade([...GRADE_FACTOR_IDS])).toMatchObject({ grade: 'A+', score: 13, maxScore: 13, missedGates: [] });
    expect(grade([...gates, ...extras.slice(0, 3)])).toMatchObject({ grade: 'A+', score: 11 });
    expect(grade([...gates, ...extras.slice(0, 2)])).toMatchObject({ grade: 'A', score: 10 });
    expect(grade([...gates, extras[0]!])).toMatchObject({ grade: 'A', score: 9 });
    expect(grade(gates)).toMatchObject({ grade: 'B', score: 8, missedGates: [] });
  });

  it('caps one missed gate at B and two at C, whatever the extras', () => {
    const withoutBias = GRADE_FACTOR_IDS.filter((id) => id !== 'htf-bias');
    expect(grade(withoutBias)).toMatchObject({ grade: 'B', score: 11, missedGates: ['htf-bias'] });
    const withoutTwo = withoutBias.filter((id) => id !== 'time');
    expect(grade(withoutTwo)).toMatchObject({ grade: 'C', missedGates: ['htf-bias', 'time'] });
    expect(grade([])).toMatchObject({ grade: 'C', score: 0 });
  });

  it('turns a model’s own requirements into gates', () => {
    const noSmt = GRADE_FACTOR_IDS.filter((id) => id !== 'smt');
    expect(grade(noSmt)).toMatchObject({ grade: 'A+', missedGates: [] });
    expect(grade(noSmt, ['smt'])).toMatchObject({ grade: 'B', missedGates: ['smt'] });
  });
});

describe('grading a generated scenario', () => {
  it('reports every factor with evidence and leaves the scenario as it was', () => {
    const scenario = curatedExample('ict-2022-model');
    const before = JSON.stringify(scenario.groundTruth);
    const report = gradeScenario(scenario, rubric)!;
    expect(report).not.toBeNull();
    expect(report.factors.map((factor) => factor.id)).toEqual(rubric.factors.map((factor) => factor.id));
    for (const factor of report.factors) expect(factor.evidence.length, factor.id).toBeGreaterThan(15);
    expect(JSON.stringify(scenario.groundTruth)).toBe(before);
    expect(gradeScenario(scenario, rubric)).toEqual(report);
  });

  it('grades a plain entry model below A+, and says which gates it missed', () => {
    const report = gradeScenario(curatedExample('ict-2022-model'), rubric)!;
    expect(report.grade).not.toBe('A+');
    expect(report.missedGates.length).toBeGreaterThan(0);
    const reward = report.factors.find((factor) => factor.id === 'reward')!;
    expect(reward.evidence).toMatch(/R away/);
  });

  it('measures the same reward the trade plan shows', () => {
    const scenario = curatedExample('a-plus-smt-reversal');
    const level = (id: string) => {
      const note = scenario.groundTruth.annotations.find((annotation) => annotation.id === id);
      return note?.geometry.type === 'level' ? note.geometry.price : Number.NaN;
    };
    const entry = level('plan-entry');
    const expected = Math.abs(level('plan-target') - entry) / Math.abs(entry - level('plan-stop'));
    expect(gradeScenario(scenario, rubric)!.rewardRisk).toBeCloseTo(expected, 9);
  });

  it('has nothing to grade without a trade plan', () => {
    const plain = index.concepts
      .map((card) => card.id)
      .find((id) => !curatedExample(id).groundTruth.annotations.some((annotation) => annotation.id === 'plan-entry'));
    expect(plain).toBeDefined();
    expect(gradeScenario(curatedExample(plain!), rubric)).toBeNull();
  });
});

describe('recipe fields for A+ models', () => {
  const expand = (raw: Record<string, unknown>) =>
    ScenarioRecipeSchema.parse(
      expandRecipe(raw, 'probe', 'probe.yaml', (_file, path, message) => {
        throw new Error(`${path}: ${message}`);
      }),
    );
  const events = [
    { build: { id: 'low', pattern: 'swing-low', side: 'sell-side' } },
    { take: { id: 'take', target: 'low' } },
    { displace: { id: 'shift', direction: 'up' } },
  ];

  it('maps htf and pick, and leaves earlier recipes unchanged by default', () => {
    const recipe = expand({
      htf: 'with',
      events: [...events, { retrace: { id: 'entry', into: 'fvg', pick: 'first' } }],
    });
    expect(recipe.htf).toBe('with');
    expect(recipe.events[3]).toMatchObject({ pick: 'first' });
    const plain = expand({ events: [...events, { retrace: { id: 'entry', into: 'fvg' } }] });
    expect(plain.htf).toBeNull();
    expect(plain.events[3]).toMatchObject({ pick: null });
  });

  it('rejects an htf value it does not know', () => {
    expect(() => expand({ htf: 'up', events })).toThrow(/htf/);
  });

  it('gives an A+ example the daily bias its recipe asks for', () => {
    const report = gradeScenario(curatedExample('a-plus-turtle-soup'), rubric)!;
    expect(report.factors.find((factor) => factor.id === 'htf-bias')).toMatchObject({ met: true });
  });
});
