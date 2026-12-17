import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModelCard } from '@/features/concepts/components/concept-sections';
import { conceptBundle } from '../helpers/library';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

describe('model card', () => {
  it('shows the window, the timeframes, the entry type, the checklist, the stop and the target', () => {
    render(<ModelCard bundle={conceptBundle('unicorn-model')} />);
    expect(screen.getByText('Model card')).toBeTruthy();
    expect(screen.getByText('The New York AM or London killzone.')).toBeTruthy();
    for (const [role, timeframe] of [
      ['Bias', 'H1'],
      ['Setup', 'M15'],
      ['Entry', 'M5'],
    ])
      expect(screen.getByText(timeframe!).parentElement?.textContent).toBe(`${role} ${timeframe}`);
    expect(screen.getByText('Limit order in the zone')).toBeTruthy();
    expect(screen.getByText('2 to 5 R')).toBeTruthy();
    const checklist = screen.getByRole('list');
    expect(within(checklist).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText("Above the sweep's high.")).toBeTruthy();
  });

  it('renders nothing for a concept that is not an entry model', () => {
    const { container } = render(<ModelCard bundle={conceptBundle('liquidity-sweeps')} />);
    expect(container.innerHTML).toBe('');
  });
});
