import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConceptLibrary } from '@/features/concepts/components/concept-library';
import { GlossaryIndex } from '@/features/glossary/glossary-index';
import { queryList } from '@/lib/hooks/use-query-sync';
import { libraryIndex } from '../helpers/library';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

const aPlus = libraryIndex.concepts.filter((card) => card.library === 'a-plus-models');
const status = () => screen.getByText(/ concepts$/).textContent;

afterEach(() => window.history.replaceState(null, '', '/'));

describe('library filters', () => {
  it('come back from the URL after mount, and go into it as they change', () => {
    window.history.replaceState(null, '', '/a-plus-models/?family=killzone-model&q=silver&other=kept');
    act(() => {
      render(<ConceptLibrary cards={aPlus} />);
    });
    expect(screen.getByLabelText('Search the library')).toHaveProperty('value', 'silver');
    expect(status()).toBe('1 of 20 concepts');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(status()).toBe('20 concepts');
    expect(window.location.search).toBe('?other=kept');

    const families = within(screen.getByRole('group', { name: 'Family' }));
    fireEvent.click(families.getByRole('button', { name: 'HTF reversal' }));
    expect(new URLSearchParams(window.location.search).get('family')).toBe('htf-reversal');
    expect(status()).toBe('5 of 20 concepts');
  });

  it('offer only the classes, intents and levels that occur in the library', () => {
    act(() => {
      render(<ConceptLibrary cards={aPlus} />);
    });
    const chips = within(screen.getByRole('group', { name: 'Classification' }));
    expect(chips.getByRole('button', { name: 'Sweep' })).toBeTruthy();
    expect(chips.queryByRole('button', { name: 'Grab' })).toBeNull();
    expect(chips.queryByRole('button', { name: 'Hybrid' })).toBeNull();
  });

  it('ignore values from the URL that the library does not have', () => {
    window.history.replaceState(null, '', '/a-plus-models/?class=grab,sweep&level=9&sort=sideways');
    act(() => {
      render(<ConceptLibrary cards={aPlus} />);
    });
    const sweeps = aPlus.filter((card) => card.classification === 'sweep').length;
    expect(status()).toBe(`${sweeps} of 20 concepts`);
    expect(queryList(new URLSearchParams('class=grab,sweep,x'), 'class', ['sweep', 'reclaim'] as const)).toEqual([
      'sweep',
    ]);
  });
});

describe('glossary search', () => {
  it('lives in the URL', () => {
    window.history.replaceState(null, '', '/glossary/?q=gate');
    const entries = libraryIndex.glossary.map((term) => ({
      id: term.id,
      term: term.term,
      abbreviation: term.abbreviation,
      aliases: term.aliases,
      teaser: term.definition.split('. ')[0] ?? '',
    }));
    act(() => {
      render(<GlossaryIndex entries={entries} />);
    });
    expect(screen.getByLabelText('Search the glossary')).toHaveProperty('value', 'gate');
    expect(screen.getByRole('link', { name: /^Gate/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search the glossary'), { target: { value: 'liquidity' } });
    expect(new URLSearchParams(window.location.search).get('q')).toBe('liquidity');
  });
});
