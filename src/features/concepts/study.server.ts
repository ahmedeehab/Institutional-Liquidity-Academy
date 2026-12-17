/**
 * The study guide of a concept page, built at build time from the compiled bundle and its clean example (see
 * content-runtime/study-guide.ts, which the artifact guide chunks share). Server only.
 */

import type { CompiledConceptBundle } from '@/content-runtime/library-types';
import { scenarioInputs } from '@/content-runtime/library.server';
import { cleanExample, studyGuideOf } from '@/content-runtime/study-guide';
import type { StudyGuide } from './lib/study';

/** The study guide of one concept; deterministic, so every build renders the same page. */
export function studyGuide(bundle: CompiledConceptBundle): StudyGuide {
  return studyGuideOf(bundle, cleanExample(bundle, scenarioInputs()));
}
