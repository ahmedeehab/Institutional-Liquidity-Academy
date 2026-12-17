/**
 * Phase 14 components: the template gallery offers all 31 templates; the concept picker adds, removes and resets
 * concepts; the parts picker applies a depth and single parts.
 */

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { defaultSettings, DEPTH_PARTS, type ArtifactSettings } from '@/engines/artifacts/settings';
import { ConceptPicker, PartsPicker } from '@/features/artifacts/components/builder-sections';
import { TemplateGallery } from '@/features/artifacts/components/template-gallery';
import type { ArtifactConcept } from '@/features/artifacts/types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const concepts: ArtifactConcept[] = [
  { id: 'buy-side-liquidity', title: 'Buy-Side Liquidity (BSL)', library: 'liquidity' },
  { id: 'sell-side-liquidity', title: 'Sell-Side Liquidity (SSL)', library: 'liquidity' },
  { id: 'break-of-structure', title: 'Break of Structure', library: 'price-action' },
];

describe('the template gallery', () => {
  it('offers every template with a link to the builder', () => {
    render(<TemplateGallery />);
    const links = screen.getAllByRole('link', { name: /^Use the .* template$/ });
    expect(links).toHaveLength(31);
    expect(links.map((link) => link.getAttribute('href'))).toContain('/artifacts/builder/?template=liquidity-guide');
    expect(screen.getByRole('heading', { name: 'Reports' })).toBeTruthy();
  });
});

describe('the concept picker', () => {
  it('adds, removes, filters and resets concepts', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ConceptPicker
        concepts={concepts}
        selected={['buy-side-liquidity']}
        defaults={['sell-side-liquidity']}
        onChange={onChange}
      />,
    );
    const chosen = screen.getByRole('list', { name: 'Chosen concepts, in chapter order' });
    expect(within(chosen).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Buy-Side Liquidity (BSL)' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    fireEvent.click(within(screen.getByRole('list', { name: 'Concepts to choose from' })).getAllByRole('checkbox')[2]!);
    expect(onChange).toHaveBeenLastCalledWith(['buy-side-liquidity', 'break-of-structure']);
    fireEvent.click(screen.getByRole('button', { name: /Template’s set/ }));
    expect(onChange).toHaveBeenLastCalledWith(['sell-side-liquidity']);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter concepts' }), { target: { value: 'structure' } });
    rerender(<ConceptPicker concepts={concepts} selected={[]} defaults={[]} onChange={onChange} />);
    expect(within(screen.getByRole('list', { name: 'Concepts to choose from' })).getAllByRole('listitem')).toHaveLength(
      1,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add all shown' }));
    expect(onChange).toHaveBeenLastCalledWith(['break-of-structure']);
  });
});

describe('the parts picker', () => {
  it('applies a depth, then toggles single parts', () => {
    let settings: ArtifactSettings = defaultSettings('liquidity-guide', {
      now: 0,
      zone: 'UTC',
      author: '',
      conceptIds: [],
    });
    const update = (patch: Partial<ArtifactSettings>) => (settings = { ...settings, ...patch });
    const { rerender } = render(<PartsPicker settings={settings} update={update} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Complete' }));
    expect(settings.depth).toBe('complete');
    expect(settings.parts).toEqual(DEPTH_PARTS.complete);
    rerender(<PartsPicker settings={settings} update={update} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Flashcards' }));
    expect(settings.parts).not.toContain('flashcards');
    expect(settings.parts).toHaveLength(DEPTH_PARTS.complete.length - 1);
  });
});
