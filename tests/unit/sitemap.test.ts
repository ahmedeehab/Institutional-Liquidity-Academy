/**
 * The sitemap lists every content page under NEXT_PUBLIC_SITE_URL, and nothing when the site URL is not set.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryIndex } from '../helpers/library';

async function loadSitemap() {
  vi.resetModules();
  return (await import('@/app/sitemap')).default();
}

afterEach(() => vi.unstubAllEnvs());

describe('sitemap', () => {
  it('is empty without a site URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(await loadSitemap()).toEqual([]);
  });

  it('lists the content pages under the site URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://academy.test/');
    const urls = (await loadSitemap()).map((entry) => entry.url);
    expect(urls).toContain('https://academy.test/price-action/');
    expect(urls).toContain('https://academy.test/concepts/quasimodo/compare/');
    expect(urls).toContain('https://academy.test/compare/triangles-vs-wedges/');
    expect(urls).toContain('https://academy.test/glossary/neckline/');
    expect(urls.some((url) => url.includes('/journal/') || url.includes('/settings/'))).toBe(false);
    expect(urls.every((url) => url.startsWith('https://academy.test/') && !url.slice(8).includes('//'))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
    // Each concept: its overview and seven tabs.
    expect(urls.filter((url) => /\/concepts\/[^/]+\//.test(url))).toHaveLength(libraryIndex.concepts.length * 8);
  });
});
