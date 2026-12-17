import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GradeFactorId } from '@/engines/grading';
import { SetupScorecard } from '@/features/concepts/components/setup-scorecard';
import { PreTradeChecklist } from '@/features/grading/components/pre-trade-checklist';
import { conceptBundle, curatedExample, libraryIndex as index } from '../helpers/library';

const rubric = index.grading!;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

describe('setup scorecard', () => {
  it('grades an A+ example factor by factor, with what the chart shows', () => {
    const bundle = conceptBundle('a-plus-smt-reversal');
    render(<SetupScorecard bundle={curatedExample('a-plus-smt-reversal')} rubric={rubric} model={bundle.grading!} />);
    const card = screen.getByRole('region', { name: 'Setup grade' });
    expect(within(card).getByTitle('Grade A+')).toBeTruthy();
    expect(within(card).getByText('Every gate met')).toBeTruthy();
    const factors = within(card).getAllByRole('listitem');
    expect(factors).toHaveLength(12);
    const smt = factors.find((item) => item.textContent?.includes('SMT confirms the take'))!;
    expect(smt.textContent).toMatch(/^Met: SMT confirms the take\s*Gate/);
    expect(screen.getByText(/an A\+ setup can still lose/)).toBeTruthy();
  });

  it('names the gates a plain entry model misses', () => {
    render(<SetupScorecard bundle={curatedExample('ict-2022-model')} rubric={rubric} model={null} />);
    expect(screen.queryByText('Every gate met')).toBeNull();
    expect(screen.getByText(/^Gates? missed: /)).toBeTruthy();
    expect(screen.getAllByText(/^Gate missed:/).length).toBeGreaterThan(0);
  });

  it('shows only the grade line in overview mode', () => {
    render(
      <SetupScorecard
        bundle={curatedExample('a-plus-turtle-soup')}
        rubric={rubric}
        model={conceptBundle('a-plus-turtle-soup').grading!}
        compact
      />,
    );
    expect(screen.getByTitle('Grade A+')).toBeTruthy();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});

describe('pre-trade checklist', () => {
  const rules = Object.fromEntries(
    rubric.factors.map((factor) => [factor.id, index.md[`grading.factor.${factor.id}`] ?? []]),
  );
  const meanings = Object.fromEntries(
    rubric.grades.map((band) => [band.grade, index.md[`grading.grade.${band.grade}`] ?? []]),
  );
  const models = [
    { id: 'a-plus-smt-reversal', title: 'A+ SMT Reversal', requires: ['smt'] as GradeFactorId[], windows: [] },
  ];
  const renderChecklist = () =>
    render(<PreTradeChecklist rubric={rubric} rules={rules} meanings={meanings} models={models} />);
  const label = (id: GradeFactorId) => rubric.factors.find((factor) => factor.id === id)!.label;
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tick = (id: GradeFactorId) =>
    fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`^${escape(label(id))}`) }));
  const aside = () => within(screen.getByRole('complementary', { name: 'Your grade' }));
  const grade = () =>
    within(screen.getByRole('complementary', { name: 'Your grade' })).getByTitle(/^Grade/).textContent;

  it('starts at C and climbs to A+ as the gates and extras are ticked', () => {
    renderChecklist();
    expect(screen.getAllByRole('checkbox')).toHaveLength(12);
    expect(grade()).toBe('C');
    expect(aside().getByText('0 of 13 points')).toBeTruthy();
    for (const id of ['htf-bias', 'draw', 'time', 'liquidity', 'shift', 'location'] as const) tick(id);
    expect(grade()).toBe('B');
    expect(aside().getByText('Gate still missing')).toBeTruthy();
    tick('reward');
    expect(grade()).toBe('B');
    expect(screen.queryByText('Gate still missing')).toBeNull();
    tick('inducement');
    tick('smt');
    expect(grade()).toBe('A');
    tick('confluence');
    expect(grade()).toBe('A+');
    expect(aside().getByText('11 of 13 points')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(grade()).toBe('C');
  });

  it('adds a model’s own gates when the model is chosen', () => {
    renderChecklist();
    for (const id of [
      'htf-bias',
      'draw',
      'time',
      'liquidity',
      'shift',
      'location',
      'reward',
      'inducement',
      'confluence',
      'reward-3',
    ] as const)
      tick(id);
    expect(grade()).toBe('A+');
    fireEvent.change(screen.getByLabelText('Grading for'), { target: { value: 'a-plus-smt-reversal' } });
    expect(grade()).toBe('B');
    expect(screen.getByText('A+ SMT Reversal has its own gate: SMT confirms the take.')).toBeTruthy();
    tick('smt');
    expect(grade()).toBe('A+');
  });
});
