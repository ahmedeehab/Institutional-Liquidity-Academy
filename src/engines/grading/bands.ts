/**
 * Grade bands: the grade a set of met factors earns under a rubric. Kept apart from the scenario grader so the
 * pre-trade checklist can grade ticks without loading it.
 */

import type { GradeFactorId, GradeSummary, GradingRubric } from './types';

/** Grade from the factors met: the score, the gates missed and the first band the setup reaches. */
export function gradeFromFactors(
  rubric: GradingRubric,
  met: ReadonlySet<GradeFactorId>,
  extraGates: readonly GradeFactorId[] = [],
): GradeSummary {
  let score = 0;
  let maxScore = 0;
  const missedGates: GradeFactorId[] = [];
  for (const factor of rubric.factors) {
    maxScore += factor.weight;
    if (met.has(factor.id)) score += factor.weight;
    else if (factor.gate || extraGates.includes(factor.id)) missedGates.push(factor.id);
  }
  const band = rubric.grades.find((item) => score >= item.minScore && missedGates.length <= item.maxMissedGates);
  return { grade: band?.grade ?? 'C', score, maxScore, missedGates };
}
