/**
 * The playbook builder's parts: the rule tree editor (rows from the registry, chips and numbers, groups, issues on
 * their rows), the checks panel and the checklist editor.
 */

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RuleCheck } from '@/components/domain/rule-check';
import { blankDefinition, withChecklist } from '@/engines/playbook/definition';
import { evaluatePlaybook } from '@/engines/playbook/evaluate';
import { leafNode } from '@/engines/playbook/tree';
import type { PlaybookRule, ValidationIssue } from '@/engines/playbook/types';
import { ChecklistEditor, ValidationPanel } from '@/features/playbooks/components/builder-panels';
import { RuleTreeEditor } from '@/features/playbooks/components/rule-tree-editor';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/playbooks/edit/',
  useSearchParams: () => new URLSearchParams(),
}));

const tree: PlaybookRule = {
  op: 'all',
  children: [
    leafNode({ feature: 'take.class', operator: 'in', value: ['sweep'] }),
    leafNode({ feature: 'take.score', operator: 'gte', value: 50 }),
  ],
};

function editor(onChange = vi.fn(), issues: ValidationIssue[] = []) {
  render(
    <RuleTreeEditor
      label="Liquidity"
      section="liquidity"
      tree={tree}
      onChange={onChange}
      groups={['liquidity']}
      concepts={[{ id: 'silver-bullet', title: 'Silver Bullet' }]}
      issues={issues}
      emptyText="No liquidity rule."
    />,
  );
  return onChange;
}

describe('the rule tree editor', () => {
  it('shows each condition as a row with its sentence', () => {
    editor();
    const rows = screen.getAllByRole('group', { name: /^Liquidity condition \d$/ });
    expect(rows).toHaveLength(2);
    expect(within(rows[1]!).getByRole('spinbutton', { name: 'Liquidity condition 2: value' })).toHaveProperty(
      'value',
      '50',
    );
    expect(within(rows[0]!).getByText(/^The take is/)).toBeTruthy();
  });

  it('edits a short list as chips and a number as a field', () => {
    const onChange = editor();
    const rows = screen.getAllByRole('group', { name: /^Liquidity condition \d$/ });
    fireEvent.click(within(rows[0]!).getByRole('button', { name: /grab/i }));
    const chips = onChange.mock.calls.at(-1)![0] as { children: { leaf: { value: string[] } }[] };
    expect(chips.children[0]!.leaf.value).toEqual(['sweep', 'grab']);
    fireEvent.change(within(rows[1]!).getByRole('spinbutton'), { target: { value: '65' } });
    const numbers = onChange.mock.calls.at(-1)![0] as { children: { leaf: { value: number } }[] };
    expect(numbers.children[1]!.leaf.value).toBe(65);
  });

  it('adds a group, and shows the validator’s issue on its row', () => {
    const onChange = editor(vi.fn(), [
      {
        severity: 'error',
        code: 'invalid-value',
        section: 'liquidity',
        path: 'liquidity/1',
        message: 'The score runs from 0 to 100.',
      },
    ]);
    const rows = screen.getAllByRole('group', { name: /^Liquidity condition \d$/ });
    expect(within(rows[1]!).getByRole('alert').textContent).toBe('The score runs from 0 to 100.');
    fireEvent.click(screen.getByRole('button', { name: 'Add a group' }));
    const next = onChange.mock.calls.at(-1)![0] as { children: PlaybookRule[] };
    expect(next.children).toHaveLength(3);
    expect(next.children[2]!.op).toBe('any');
  });

  it('says so when a section is empty', () => {
    render(
      <RuleTreeEditor
        label="Time"
        section="time"
        tree={{ op: 'all', children: [] }}
        onChange={vi.fn()}
        groups={['time']}
        concepts={[]}
        issues={[]}
        emptyText="No time rule: any hour qualifies."
      />,
    );
    expect(screen.getByText('No time rule: any hour qualifies.')).toBeTruthy();
  });
});

describe('the checks panel', () => {
  it('counts the errors and warnings and links each to its section', () => {
    render(
      <ValidationPanel
        issues={[
          { severity: 'error', code: 'missing-stop', section: 'risk', path: 'risk.stop', message: 'Choose a stop.' },
          {
            severity: 'warning',
            code: 'empty-section',
            section: 'time',
            path: 'time',
            message: 'No time rule.',
          },
        ]}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('1 error to fix before saving a version; 1 warning.');
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#section-risk', '#section-time']);
  });

  it('says when nothing blocks a version', () => {
    render(<ValidationPanel issues={[]} />);
    expect(screen.getByText(/No problems/)).toBeTruthy();
  });
});

describe('the checklist editor', () => {
  it('keeps the rules’ items and adds the trader’s own after them', () => {
    const definition = withChecklist(blankDefinition('Test'));
    const onChange = vi.fn();
    render(<ChecklistEditor items={definition.checklist} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('New item'), { target: { value: 'I have slept' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add the item' }));
    const items = onChange.mock.calls.at(-1)![0] as { source: string; text: string }[];
    expect(items.slice(0, definition.checklist.length)).toEqual(definition.checklist);
    expect(items.at(-1)).toMatchObject({ source: 'custom', text: 'I have slept' });
  });
});

describe('the rule check', () => {
  it('marks each condition met, failed or unknown, with the verdict', () => {
    const definition = withChecklist({
      ...blankDefinition('Check'),
      trigger: { op: 'all', children: [leafNode({ feature: 'smt.divergence', operator: 'is', value: true })] },
      liquidity: { op: 'all', children: [leafNode({ feature: 'take.class', operator: 'in', value: ['sweep'] })] },
    });
    const evaluation = evaluatePlaybook(definition, { 'smt.divergence': false, 'risk.plannedR': 3 });
    render(<RuleCheck evaluation={evaluation} unknownNote="The journal does not record the take." />);
    expect(screen.getByRole('status').textContent).toMatch(/^The setup breaks the rules/);
    expect(screen.getByText(/^Failed:/)).toBeTruthy();
    expect(screen.getAllByText(/^Not known:/).length).toBeGreaterThan(0);
    expect(screen.getByText('The journal does not record the take.')).toBeTruthy();
  });
});
