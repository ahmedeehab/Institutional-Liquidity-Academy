/**
 * The journal's parts on real entries: the tag picker's chips, Markdown notes, the calendar's days, the entry list and
 * the equity curve in R and money.
 */

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EquityChart } from '@/components/charts/equity-chart';
import type { JournalEntryRecord } from '@/db/records';
import { deriveEntry } from '@/engines/journal/derive';
import { newEntryData } from '@/engines/journal/entry';
import { buildTaxonomy } from '@/engines/journal/taxonomy';
import { JournalCalendar } from '@/features/journal/components/journal-calendar';
import { JournalList } from '@/features/journal/components/journal-list';
import { MarkdownView } from '@/features/journal/components/markdown-view';
import { TagPicker } from '@/features/journal/components/tag-picker';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/journal/',
  useSearchParams: () => new URLSearchParams(),
}));

const DAY = Date.UTC(2026, 11, 16);

function record(
  id: string,
  hour: number,
  exit: number,
  overrides: Partial<JournalEntryRecord> = {},
): JournalEntryRecord {
  const at = DAY + hour * 3_600_000;
  return {
    ...deriveEntry({
      ...newEntryData({ instrument: 'EURUSD', currency: 'USD', at }),
      entries: [{ price: 1.08, quantity: 1, time: at }],
      exits: [{ price: exit, quantity: 1, time: at + 1_800_000 }],
      stopLoss: 1.078,
      tags: ['silver-bullet'],
    }),
    id,
    profileId: 'p',
    createdAt: at,
    updatedAt: at,
    rev: 1,
    deletedAt: null,
    ...overrides,
  };
}

const taxonomy = buildTaxonomy([{ id: 'silver-bullet', title: 'Silver Bullet' }], []);

describe('the tag picker', () => {
  it('shows the chosen tags as chips that can be removed', () => {
    const onChange = vi.fn();
    render(
      <TagPicker
        label="Mistakes"
        options={[
          { id: 'fomo', label: 'Fear of missing out' },
          { id: 'oversized', label: 'Oversized' },
        ]}
        value={['fomo', 'deleted-tag']}
        onChange={onChange}
        fallbackLabel={(id) => id.replace(/-/g, ' ')}
      />,
    );
    const chosen = screen.getByRole('list', { name: 'Mistakes: chosen' });
    expect(within(chosen).getByText('Fear of missing out')).toBeTruthy();
    expect(within(chosen).getByText('deleted tag')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Fear of missing out' }));
    expect(onChange).toHaveBeenCalledWith(['deleted-tag']);
    expect(screen.getByRole('button', { name: 'Edit mistakes' })).toBeTruthy();
  });
});

describe('notes in Markdown', () => {
  it('render headings, lists and safe links only', () => {
    render(<MarkdownView source={'## Plan\n\n- the [example](/concepts/x/)\n- [bad](javascript:void0)'} />);
    expect(screen.getByRole('heading', { name: 'Plan' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'example' }).getAttribute('href')).toMatch(/^\/concepts\/x\/?$/);
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
    expect(screen.getByText('bad')).toBeTruthy();
  });
});

describe('the calendar', () => {
  it('shows each day’s closed trades and net result, and opens a day', () => {
    const entries = [record('a', 9, 1.084), record('b', 14, 1.078)];
    render(<JournalCalendar entries={entries} timeZone="UTC" month="2026-12" onMonthChange={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeTruthy();
    const day = screen.getByRole('button', { name: /Wednesday 16 December: 2 closed, \+1\.00 R/ });
    fireEvent.click(day);
    expect(screen.getByRole('heading', { name: 'Wednesday 16 December 2026' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Review this day' }).getAttribute('href')).toMatch(
      /^\/journal\/review\/?\?day=2026-12-16$/,
    );
    expect(screen.getAllByRole('link', { name: /Long EURUSD/ })).toHaveLength(2);
  });
});

describe('the entry list', () => {
  it('lists entries in a table with their result, setup and review status', () => {
    const onSelect = vi.fn();
    render(
      <JournalList
        entries={[
          record('a', 9, 1.084),
          record('b', 14, 1.078, { review: { status: 'flagged', notes: '', lessonsLearned: '', reviewedAt: DAY } }),
        ]}
        taxonomy={taxonomy}
        timeZone="UTC"
        layout="table"
        selectedId={null}
        onSelect={onSelect}
      />,
    );
    const table = screen.getByRole('table');
    expect(within(table).getByText('+2.00 R')).toBeTruthy();
    expect(within(table).getByText('−1.00 R')).toBeTruthy();
    expect(within(table).getAllByText('Silver Bullet').length).toBeGreaterThan(0);
    expect(within(table).getByText('Flagged')).toBeTruthy();
    fireEvent.click(within(table).getAllByRole('button', { name: /Long EURUSD/ })[0]!);
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('the equity curve', () => {
  it('switches between R and money', () => {
    render(
      <EquityChart
        currency="USD"
        points={[
          { time: 1, cumulativeR: 2, cumulativePnl: 400, drawdownR: 0 },
          { time: 2, cumulativeR: 1, cumulativePnl: 200, drawdownR: 1 },
        ]}
      />,
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/\+1\.00 R at the end/);
    fireEvent.click(screen.getByRole('radio', { name: 'USD' }));
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/\+\$200\.00 at the end/);
  });
});
