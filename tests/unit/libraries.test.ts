/**
 * Invariants across the six libraries, so that a new library is wired in everywhere or a test says where it is
 * missing: its index route, its place under Learn in the navigation, its route metadata, the sitemap, the card and
 * lookalike helpers the pages use, and the grouping of lookalikes on the compare page.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRIMARY_NAV } from '@/config/navigation';
import { ROUTE_META } from '@/config/route-meta';
import { href } from '@/config/route-utils';
import { LIBRARY_INDEX_ROUTES } from '@/config/routes';
import { libraryCards, libraryLookalikeCount } from '@/content-runtime/library.server';
import { LIBRARY_FAMILIES, LIBRARY_IDS } from '@/engines/core';
import { windowLabels } from '@/engines/scenario/session-clock';
import { lookalikeGroups } from '@/features/compare/lookalikes.server';
import { libraryIndex as index } from '../helpers/library';

afterEach(() => vi.unstubAllEnvs());

describe('every library', () => {
  it('has an index route under Learn, in the navigation and in the sitemap', async () => {
    const learn = PRIMARY_NAV.find((item) => item.id === 'learn')!;
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://academy.test');
    vi.resetModules();
    const urls = (await import('@/app/sitemap')).default().map((entry) => entry.url);
    for (const library of LIBRARY_IDS) {
      const route = LIBRARY_INDEX_ROUTES[library];
      expect(ROUTE_META[route].parent, library).toBe('learn');
      expect(ROUTE_META[route].inPalette, library).toBe(true);
      expect(
        learn.children.some((child) => child.route === route),
        `${library} is under Learn`,
      ).toBe(true);
      expect(urls, library).toContain(`https://academy.test${href(route)}`);
    }
    expect(urls).toContain(`https://academy.test${href('aPlusChecklist')}`);
  });

  it('owns its cards, and together the libraries own every concept once', () => {
    const owned = LIBRARY_IDS.flatMap((library) => libraryCards(library).map((card) => card.id));
    expect(owned.sort()).toEqual(index.concepts.map((card) => card.id).sort());
    for (const library of LIBRARY_IDS)
      for (const card of libraryCards(library))
        expect(LIBRARY_FAMILIES[library] as readonly string[], card.id).toContain(card.family);
  });

  it('counts only the lookalikes that touch it', () => {
    expect(libraryLookalikeCount('a-plus-models')).toBe(20);
    expect(libraryLookalikeCount('price-action')).toBeLessThan(index.lookalikes.length);
    for (const library of LIBRARY_IDS)
      expect(libraryLookalikeCount(library)).toBeLessThanOrEqual(index.lookalikes.length);
  });
});

describe('lookalike groups', () => {
  it('file every pair once, under the family of its more specific concept, in library order', () => {
    const groups = lookalikeGroups();
    const ids = groups.flatMap((group) => group.items.map((item) => item.pair.id));
    expect(ids.sort()).toEqual(index.lookalikes.map((pair) => pair.id).sort());
    const order = LIBRARY_IDS.flatMap((library) => LIBRARY_FAMILIES[library] as readonly string[]);
    const positions = groups.map((group) => order.indexOf(group.family));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    const aPlus = groups.filter((group) =>
      (LIBRARY_FAMILIES['a-plus-models'] as readonly string[]).includes(group.family),
    );
    expect(aPlus.reduce((sum, group) => sum + group.items.length, 0)).toBe(20);
  });
});

describe('session windows', () => {
  it('label a model’s windows in profile order', () => {
    expect(windowLabels(['silver-bullet-am', 'london'])).toEqual(['London open killzone', 'AM silver bullet']);
    expect(windowLabels([])).toEqual([]);
  });
});
