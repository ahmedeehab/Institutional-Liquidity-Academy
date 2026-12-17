import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { conceptBundle, conceptCards, libraryIndex } from '@/content-runtime/library.server';
import { A_PLUS_MODEL_CONCEPT_IDS } from '@/engines/core';
import type { GradeFactorId, SetupGrade } from '@/engines/grading';
import { windowLabels } from '@/engines/scenario/session-clock';
import { PreTradeChecklist, type ChecklistModel } from '@/features/grading/components/pre-trade-checklist';

export const metadata = pageMetadata('aPlusChecklist');

export default function PreTradeChecklistPage() {
  const library = libraryIndex();
  const rubric = library.grading;
  if (!rubric) notFound();
  const titles = new Map(conceptCards().map((card) => [card.id, card.title]));
  const models: ChecklistModel[] = A_PLUS_MODEL_CONCEPT_IDS.flatMap((id) => {
    const grading = conceptBundle(id)?.grading;
    if (!grading) return [];
    return [{ id, title: titles.get(id) ?? id, requires: grading.requires, windows: windowLabels(grading.windows) }];
  });
  const rules = Object.fromEntries(
    rubric.factors.map((factor) => [factor.id, library.md[`grading.factor.${factor.id}`] ?? []]),
  ) as Record<GradeFactorId, NonNullable<(typeof library.md)[string]>>;
  const meanings = Object.fromEntries(
    rubric.grades.map((band) => [band.grade, library.md[`grading.grade.${band.grade}`] ?? []]),
  ) as Record<SetupGrade, NonNullable<(typeof library.md)[string]>>;
  const gates = rubric.factors.filter((factor) => factor.gate).length;
  const maxScore = rubric.factors.reduce((sum, factor) => sum + factor.weight, 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="checklist"
        title="Pre-trade checklist"
        description={`Tick what your setup shows before you enter. These are the ${rubric.factors.length} factors of the house A+ rubric, the same ones that grade every A+ example: ${gates} of them are gates, and the points add up to ${maxScore}. An A+ setup meets every gate and scores at least ${rubric.grades[0]?.minScore ?? maxScore}.`}
      />
      <PreTradeChecklist rubric={rubric} rules={rules} meanings={meanings} models={models} />
    </div>
  );
}
