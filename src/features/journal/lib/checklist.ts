/** The plan's checklist: which items are in use, what is stored, and the rubric's grade for it. */

import { gradeFromFactors } from '@/engines/grading/bands';
import type { GradeFactorId, GradeSummary, GradingRubric } from '@/engines/grading/types';
import type { PlaybookVersionOption } from '../hooks/use-journal';

/** The rubric's verdict on a checklist (rubric factors only); null when nothing is ticked. */
export function rubricGrade(rubric: GradingRubric, checklist: Record<string, boolean>): GradeSummary | null {
  const known = new Set(rubric.factors.map((factor) => factor.id));
  const met = new Set(
    Object.entries(checklist)
      .filter(([id, value]) => value && known.has(id as GradeFactorId))
      .map(([id]) => id as GradeFactorId),
  );
  if (met.size === 0) return null;
  return gradeFromFactors(rubric, met);
}

/** The ids of the checklist in use: the playbook version's items, or the rubric's factors. */
export function checklistIds(rubric: GradingRubric, version: PlaybookVersionOption | null): string[] {
  return version ? version.definition.checklist.map((item) => item.id) : rubric.factors.map((factor) => factor.id);
}

/** A checklist kept to the items in use, each true or false (so the share met counts them all). */
export function prunedChecklist(checklist: Record<string, boolean>, ids: readonly string[]): Record<string, boolean> {
  const anyTicked = ids.some((id) => checklist[id] === true);
  // An untouched checklist stays empty: no compliance is claimed for a trade whose checklist was not filled in.
  return anyTicked ? Object.fromEntries(ids.map((id) => [id, checklist[id] === true])) : {};
}
