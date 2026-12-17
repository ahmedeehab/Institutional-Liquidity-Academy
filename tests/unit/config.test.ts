import { describe, expect, it } from 'vitest';
import {
  activeNav,
  href,
  matchRoute,
  safeNextPath,
  PRIMARY_NAV,
  ROUTE_META,
  ROUTES,
  routeAncestry,
  SHORTCUTS,
  type RouteId,
} from '@/config';
import { buildBreadcrumbs, routeChain } from '@/components/layout/breadcrumbs-model';
import {
  getModule,
  getTrack,
  lessonNeighbours,
  listConcepts,
  listTracks,
  lookalikePairLabel,
  manifest,
  navManifest,
} from '@/content-runtime';

describe('routes', () => {
  it('builds links with trailing slashes, encoded params and query strings', () => {
    expect(href('dashboard')).toBe('/');
    expect(href('module', { track: 'market-mechanics-and-structure', module: 'orientation' })).toBe(
      '/learn/market-mechanics-and-structure/orientation/',
    );
    expect(href('journalEntry', undefined, { id: 'new' })).toBe('/journal/entry/?id=new');
    expect(href('search', undefined, { q: 'liquidity sweep' })).toBe('/search/?q=liquidity+sweep');
  });

  it('matches every route pattern back to its id', () => {
    const samples: Record<string, RouteId> = {
      '/': 'dashboard',
      '/learn/': 'learn',
      '/learn/t1/m1/': 'module',
      '/learn/t1/m1/l1/': 'lesson',
      '/learn/t1/m1/assessment/': 'moduleAssessment',
      '/concepts/liquidity-sweeps/examples/': 'conceptTab',
      '/price-action/': 'priceAction',
      '/compare/triangles-vs-wedges/': 'comparePair',
      '/practice/quizzes/play': 'quizPlay',
      '/settings/data/': 'settingsData',
    };
    for (const [path, id] of Object.entries(samples)) expect(matchRoute(path)?.id).toBe(id);
    expect(matchRoute('/learn/t1/m1/l1/')?.params).toEqual({ track: 't1', module: 'm1', lesson: 'l1' });
    expect(matchRoute('/nowhere/at/all/')).toBeNull();
  });

  it('continues after onboarding only to pages of this site', () => {
    expect(safeNextPath('/concepts/quasimodo/examples/?archetype=trap&seed=12')).toBe(
      '/concepts/quasimodo/examples/?archetype=trap&seed=12',
    );
    expect(safeNextPath('/price-action/#candle')).toBe('/price-action/#candle');
    for (const unsafe of [
      null,
      '',
      'concepts/',
      '//evil.example/',
      'https://evil.example/',
      '/\\evil.example',
      '/onboarding/',
      '/nowhere/at/all/',
    ])
      expect(safeNextPath(unsafe), String(unsafe)).toBeNull();
  });

  it('has metadata for every route and an acyclic breadcrumb chain', () => {
    for (const id of Object.keys(ROUTES) as RouteId[]) {
      expect(ROUTE_META[id].title.length).toBeGreaterThan(0);
      expect(routeAncestry(id).at(-1)).toBe(id);
    }
    expect(routeAncestry('lesson')).toEqual(['learn', 'track', 'module', 'lesson']);
  });
});

describe('navigation', () => {
  it('has five destinations with unique bottom-bar slots and shortcuts', () => {
    expect(PRIMARY_NAV).toHaveLength(5);
    const slots = PRIMARY_NAV.map((item) =>
      item.placement.mobile.area === 'bottom-bar' ? item.placement.mobile.slot : 0,
    );
    expect(slots).toEqual([1, 2, 3, 4, 5]);
    const keys = SHORTCUTS.filter((shortcut) => shortcut.scope === 'global').map((shortcut) => shortcut.keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('puts price action concepts under the price action library', () => {
    const match = matchRoute('/concepts/quasimodo/compare/');
    expect(match?.id).toBe('conceptTab');
    expect(buildBreadcrumbs(match).map((item) => item.label)).toEqual([
      'Learn',
      'Price action library',
      'Quasimodo (QM)',
      'Compare',
    ]);
    expect(activeNav('conceptTab', routeChain(match!))).toMatchObject({ childId: 'learn.price-action' });
    const liquidity = matchRoute('/concepts/liquidity-sweeps/')!;
    expect(activeNav('concept', routeChain(liquidity))).toMatchObject({ childId: 'learn.concepts' });
    expect(buildBreadcrumbs(matchRoute('/compare/triangles-vs-wedges/')).at(-1)?.label).toBe('Triangles vs Wedges');
    expect(lookalikePairLabel('triangles-vs-nothing')).toBeNull();
  });

  it('highlights the most specific item for nested routes', () => {
    expect(activeNav('concept')).toMatchObject({ destination: 'learn', childId: 'learn.concepts' });
    expect(activeNav('track')).toMatchObject({ destination: 'learn', childId: 'learn.tracks' });
    expect(activeNav('simulatorDebrief')).toMatchObject({ destination: 'trade-lab', childId: 'trade-lab.simulator' });
    expect(activeNav('settingsData')).toMatchObject({ destination: null, utilityId: 'settings-data' });
  });
});

describe('navigation manifest', () => {
  it('carries only what client navigation needs, for every concept, term and track', () => {
    expect(navManifest.concepts.map((concept) => concept.id).sort()).toEqual(
      manifest.concepts.map((concept) => concept.id).sort(),
    );
    expect(navManifest.terms).toHaveLength(manifest.terms.length);
    expect(navManifest.tracks).toHaveLength(manifest.tracks.length);
    for (const concept of navManifest.concepts)
      expect(Object.keys(concept).sort()).toEqual(['aliases', 'family', 'id', 'title']);
    expect(JSON.stringify(navManifest).length).toBeLessThan(JSON.stringify(manifest).length / 2);
  });
});

describe('curriculum catalog', () => {
  it('covers every curriculum track, teaches the 172 library concepts once each, and keeps the orientation lesson', () => {
    expect(listTracks()).toHaveLength(10);
    expect(listConcepts()).toHaveLength(172);
    expect(getTrack('capstone')?.level).toBe('professional');
    expect(getModule('market-mechanics-and-structure', 'orientation')?.lessonIds).toEqual(['how-the-academy-works']);
    expect(lessonNeighbours('market-mechanics-and-structure', 'orientation', 'how-the-academy-works')).toEqual({
      previous: null,
      next: null,
    });
    const conceptLessons = manifest.lessons.filter((lesson) => lesson.type === 'concept').map((lesson) => lesson.id);
    expect(new Set(conceptLessons).size).toBe(conceptLessons.length);
    expect(conceptLessons.sort()).toEqual(
      listConcepts()
        .map((concept) => concept.id)
        .sort(),
    );
    expect(manifest.lessons.filter((lesson) => lesson.type === 'case-study')).toHaveLength(14);
    for (const track of listTracks()) expect(track.moduleIds.length, track.id).toBeGreaterThan(0);
    expect(manifest.coverage.conditionCells.required).toBe(172 * 14);
  });
});
