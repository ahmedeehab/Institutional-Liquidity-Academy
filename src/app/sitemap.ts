import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/config/app-config';
import { href } from '@/config/route-utils';
import { CONCEPT_TABS, LIBRARY_INDEX_ROUTES } from '@/config/routes';
import { listLessons, listModules, listTracks } from '@/content-runtime/catalog';
import { conceptCards, libraryIndex } from '@/content-runtime/library.server';
import { COMPARISON_PAIR_IDS, MARKET_CONDITIONS } from '@/engines/core';
import { LAB_IDS } from '@/engines/lab/types';

export const dynamic = 'force-static';

/**
 * Every content page: curriculum, every library with each concept’s tabs, the pre-trade checklist, the Learning Lab
 * and its five labs, comparisons, conditions and the glossary. Personal pages (journal, practice sessions, lab runs,
 * settings) hold no server data and are left out. Built only when NEXT_PUBLIC_SITE_URL is set (see docs/deployment.md); otherwise the sitemap is empty.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const library = libraryIndex();
  const paths: string[] = [
    href('dashboard'),
    href('learn'),
    ...Object.values(LIBRARY_INDEX_ROUTES).map((route) => href(route)),
    href('aPlusChecklist'),
    href('lab'),
    ...LAB_IDS.map((lab) => href('labGuide', { lab })),
    href('compare'),
    href('conditions'),
    href('glossary'),
    href('about'),
    href('disclaimer'),
  ];
  for (const track of listTracks()) {
    paths.push(href('track', { track: track.id }));
    for (const unit of listModules(track.id)) {
      paths.push(href('module', { track: track.id, module: unit.id }));
      for (const lesson of listLessons(track.id, unit.id))
        paths.push(href('lesson', { track: track.id, module: unit.id, lesson: lesson.id }));
    }
  }
  for (const card of conceptCards()) {
    paths.push(href('concept', { concept: card.id }));
    for (const tab of CONCEPT_TABS) paths.push(href('conceptTab', { concept: card.id, tab }));
  }
  for (const pair of [...COMPARISON_PAIR_IDS, ...library.lookalikes.map((item) => item.id)])
    paths.push(href('comparePair', { pair }));
  for (const condition of MARKET_CONDITIONS) paths.push(href('condition', { condition }));
  for (const term of library.glossary) paths.push(href('term', { term: term.id }));
  return paths.map((path) => ({ url: `${SITE_URL}${path}` }));
}
