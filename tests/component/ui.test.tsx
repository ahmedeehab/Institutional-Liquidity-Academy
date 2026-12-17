import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ClassificationBadge, TimeframeChip } from '@/components/domain/chips';
import { RMultiple } from '@/components/domain/numbers';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ThemeSwitch } from '@/components/layout/theme-toggle';
import { Button } from '@/components/ui/button';
import { href } from '@/config/route-utils';
import { useUiStore } from '@/stores/ui-store';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

describe('design system', () => {
  it('renders a button as its child link', () => {
    render(
      <Button asChild>
        <Link href={href('learn')}>Learn</Link>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Learn' });
    // next/link normalises trailing slashes from next.config; tests run without it.
    expect(link.getAttribute('href')).toMatch(/^\/learn\/?$/);
    expect(link.getAttribute('data-slot')).toBe('button');
  });

  it('shows an empty state with one action', () => {
    render(
      <EmptyState
        icon="journal"
        title="No entries yet"
        description="Record your first trade."
        action={{ label: 'New entry', href: '/journal/entry/?id=new' }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'No entries yet' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'New entry' }).getAttribute('href')).toMatch(
      /^\/journal\/entry\/?\?id=new$/,
    );
  });

  it('marks the current breadcrumb and links the rest', () => {
    render(
      <Breadcrumbs
        items={[
          { label: 'Learn', href: '/learn/' },
          { label: 'Engineered Liquidity', href: '/learn/engineered-liquidity/' },
          { label: 'Orientation', href: null },
        ]}
      />,
    );
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByText('Orientation').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Learn' }).getAttribute('href')).toMatch(/^\/learn\/?$/);
  });

  it('renders trading values with sign, colour and accessible labels', () => {
    render(
      <>
        <RMultiple value={-0.8} showSign />
        <ClassificationBadge value="sweep" confidence={0.82} ambiguous={false} size="sm" />
        <TimeframeChip timeframe="H4" active onSelect={() => undefined} />
      </>,
    );
    expect(screen.getByText('−0.80 R').className).toContain('text-bear');
    expect(screen.getByText('82%')).toBeTruthy();
    expect(screen.getByRole('button', { name: '4H' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('confirm dialog', () => {
  it('requires typing the confirmation word before running the action', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        title="Reset all data?"
        description="Everything on this device will be deleted."
        confirmLabel="Reset"
        destructive
        requireTyping="RESET"
        onConfirm={onConfirm}
        trigger={<button type="button">Open</button>}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Open' }));
    const confirm = await screen.findByRole('button', { name: 'Reset' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText(/Type RESET to confirm/), 'RESET');
    expect((confirm as HTMLButtonElement).disabled).toBe(false);
    await user.click(confirm);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });
});

describe('theme switch', () => {
  beforeEach(() => {
    document.documentElement.className = 'dark';
    useUiStore.setState({ theme: 'dark' });
  });

  it('applies the chosen theme to the document at once', async () => {
    const user = userEvent.setup();
    render(<ThemeSwitch />);
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    expect(useUiStore.getState().theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });
});
