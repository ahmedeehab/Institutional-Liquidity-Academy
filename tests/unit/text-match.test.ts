import { describe, expect, it } from 'vitest';
import { rankSections } from '@/components/layout/palette-model';
import { matchScore, matchWords, normalizeForMatch, rankMatches } from '@/lib/text-match';

describe('text matching', () => {
  it('normalises case and accents and splits on punctuation', () => {
    expect(normalizeForMatch('Señal ÉQUAL')).toBe('senal equal');
    expect(matchWords('Change of character (CHoCH)')).toEqual(['change', 'of', 'character', 'choch']);
  });

  it('requires every query word to start a word of the title or a keyword', () => {
    const sweeps = { title: 'Liquidity Sweeps', keywords: ['concept', 'stop run'] };
    expect(matchScore('liq sw', sweeps)).toBeGreaterThan(0);
    expect(matchScore('stop', sweeps)).toBeGreaterThan(0);
    expect(matchScore('swe', sweeps)).toBeGreaterThan(0);
    expect(matchScore('weeps', sweeps)).toBe(0);
    expect(matchScore('liquidity grab', sweeps)).toBe(0);
    expect(matchScore('   ', sweeps)).toBe(0);
  });

  it('ranks title matches above keyword-only matches, and exact titles first', () => {
    const items = [
      { title: 'Home', keywords: ['see reviews and sweeps you missed'] },
      { title: 'Liquidity Sweeps Explained Again', keywords: [] },
      { title: 'Liquidity Sweeps', keywords: [] },
    ];
    expect(rankMatches('sweeps', items).map((item) => item.title)).toEqual([
      'Liquidity Sweeps',
      'Liquidity Sweeps Explained Again',
      'Home',
    ]);
    expect(rankMatches('liquidity sweeps', items)[0]?.title).toBe('Liquidity Sweeps');
    expect(rankMatches('home', items).map((item) => item.title)).toEqual(['Home']);
  });

  it('keeps the original order for ties and honours the limit', () => {
    const items = ['Alpha one', 'Alpha two', 'Alpha six'].map((title) => ({ title }));
    expect(rankMatches('alpha', items, 2).map((item) => item.title)).toEqual(['Alpha one', 'Alpha two']);
  });
});

describe('palette ranking', () => {
  const sections = [
    { id: 'pages', heading: 'Pages', entries: [{ key: 'page:home', title: 'Home', keywords: ['dashboard'] }] },
    {
      id: 'concepts',
      heading: 'Concepts',
      hideWhenIdle: true,
      limit: 1,
      entries: [
        { key: 'concept:a', title: 'Liquidity Sweeps' },
        { key: 'concept:b', title: 'Liquidity Voids' },
      ],
    },
    { id: 'commands', heading: 'Commands', entries: [{ key: 'command:light', title: 'Use light theme' }] },
  ];

  it('shows sections in order with no query, hiding the long ones', () => {
    expect(rankSections('', sections).map((section) => section.id)).toEqual(['pages', 'commands']);
  });

  it('orders sections by their best match and applies each limit', () => {
    const ranked = rankSections('liquidity', sections);
    expect(ranked.map((section) => section.id)).toEqual(['concepts']);
    expect(ranked[0]?.entries.map((entry) => entry.key)).toEqual(['concept:a']);
    expect(rankSections('light', sections).map((section) => section.id)).toEqual(['commands']);
    expect(rankSections('dash', sections).map((section) => section.id)).toEqual(['pages']);
    expect(rankSections('zzz', sections)).toEqual([]);
  });
});
