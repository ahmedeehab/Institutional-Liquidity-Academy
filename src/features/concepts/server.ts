/**
 * Build-time helpers for the concept pages: what each client island needs, taken from the compiled
 * bundle. Server only (reads the generated content through library.server).
 */

import { conceptBundle, libraryIndex, scenarioInputs } from '@/content-runtime/library.server';
import type { GradingRubric, ModelGrading } from '@/engines/grading';
import { mainTake } from '@/engines/scenario/transform';

export function conceptPageData(conceptId: string) {
  const bundle = conceptBundle(conceptId);
  if (!bundle) return null;
  const rubric = libraryIndex().grading;
  // A+ models grade every example: the house rubric and the model's own gates and windows go to the viewer.
  const grading: { rubric: GradingRubric; model: ModelGrading } | null =
    bundle.grading && rubric
      ? {
          rubric,
          model: {
            upgrades: bundle.grading.upgrades,
            requires: bundle.grading.requires,
            windows: bundle.grading.windows,
          },
        }
      : null;
  return {
    bundle,
    inputs: scenarioInputs(),
    mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
    grading,
  };
}

export type ConceptPageData = NonNullable<ReturnType<typeof conceptPageData>>;
