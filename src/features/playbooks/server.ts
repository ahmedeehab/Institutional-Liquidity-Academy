/**
 * Build-time data for the playbook pages, read from the compiled library index. Server components only.
 */

import { libraryIndex } from '@/content-runtime/library.server';
import type { PlaybookConceptOption, PlaybooksPageData } from './types';

const LIBRARY_ORDER = ['entry-models', 'a-plus-models'];

/**
 * The playbook pages' content: null when the library was compiled without the house rubric. Each page asks only for
 * what it shows: every page's data is embedded in it three times over (HTML and two flight payloads) and precached.
 */
export function playbooksPageData(
  parts: { templates?: boolean; descriptions?: boolean } = {},
): PlaybooksPageData | null {
  const index = libraryIndex();
  if (!index.grading) return null;
  const concepts: PlaybookConceptOption[] = index.concepts
    .flatMap((card) =>
      card.library
        ? [{ id: card.id, title: card.title, library: card.library, tradable: card.labs.includes('plan') }]
        : [],
    )
    .sort((a, b) => {
      const rank = (concept: PlaybookConceptOption) =>
        LIBRARY_ORDER.includes(concept.library) ? 0 : concept.tradable ? 1 : 2;
      return rank(a) - rank(b) || a.title.localeCompare(b.title);
    });
  return {
    templates: parts.templates ? index.playbookTemplates : [],
    descriptions: parts.descriptions
      ? Object.fromEntries(
          index.playbookTemplates.map((template) => [
            template.id,
            index.md[`playbook-template.${template.id}.description`] ?? [],
          ]),
        )
      : {},
    concepts,
    gradingParams: index.grading.params,
    labChunks: index.lab?.chunks ?? null,
    generatorVersion: index.generatorVersion,
  };
}
