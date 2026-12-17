/**
 * Build-time data for the Learning Lab's pages, read from the compiled library index. Server components only.
 */

import { libraryIndex } from '@/content-runtime/library.server';
import { LAB_IDS, type LabId } from '@/engines/lab/types';
import type { LabConceptOption, LabGuide, LabPageData } from './types';

/** The lab catalogue with each lab's guide; null when the content has no lab definitions. */
export function labPageData(): LabPageData | null {
  const index = libraryIndex();
  const lab = index.lab;
  if (!lab) return null;
  const labs = lab.labs.map((item): LabGuide => ({
    ...item,
    instructions: index.md[`lab.${item.id}.instructions`] ?? [],
    scoring: index.md[`lab.${item.id}.scoring`] ?? [],
    tip: index.md[`lab.${item.id}.tip`] ?? [],
    conceptCount: index.concepts.filter((card) => card.labs.includes(item.id)).length,
  }));
  return {
    version: lab.version,
    labs: LAB_IDS.map((id) => labs.find((item) => item.id === id)).filter((item) => item !== undefined),
    levels: lab.levels,
    chunks: lab.chunks,
    factorRules: Object.fromEntries(
      (index.grading?.factors ?? []).map((factor) => [factor.id, index.md[`grading.factor.${factor.id}`] ?? []]),
    ),
  };
}

/** The concepts a lab can be played on, in library order. */
export function labConceptOptions(lab: LabId): LabConceptOption[] {
  return libraryIndex().concepts.flatMap((card) =>
    card.library && card.labs.includes(lab) ? [{ id: card.id, title: card.title, library: card.library }] : [],
  );
}
