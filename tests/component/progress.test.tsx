/**
 * The progress pages' views over a synthetic profile: the dashboard's streak, goal and weak spots, the mastery table
 * and matrix, weekly figures against the week before, achievements, the recognition matrices, and the practice tab
 * saving its answers to the learning record.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityDayRecord, LabRunRecord, MasteryRecord, ProgressEventRecord } from '@/db/records';
import type { QuestionItem } from '@/engines/content';
import type { ProgressConcept } from '@/engines/progress/types';
import { ConfusionTable } from '@/features/progress/components/charts';
import { AchievementsView } from '@/features/progress/components/achievements-view';
import { ActivityView } from '@/features/progress/components/activity-view';
import { MasteryView } from '@/features/progress/components/mastery-view';
import { ProgressOverview } from '@/features/progress/components/overview';
import { RecognitionView } from '@/features/progress/components/recognition-view';
import { progressModel } from '@/features/progress/lib/model';
import type { LoadedProgress } from '@/lib/progress-sources';

const recordPracticeAnswer = vi.fn(() => Promise.resolve());
const recordCardReview = vi.fn(() => Promise.resolve());
vi.mock('@/lib/progress-record', () => ({
  recordPracticeAnswer: (...args: unknown[]) => recordPracticeAnswer(...(args as [])),
  recordCardReview: (...args: unknown[]) => recordCardReview(...(args as [])),
  recordConceptView: () => Promise.resolve(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/progress/',
  useSearchParams: () => new URLSearchParams(),
}));

const NOW = Date.UTC(2026, 11, 16, 15, 0, 0);
const MINUTE = 60_000;

const concepts: ProgressConcept[] = [
  {
    id: 'liquidity-sweeps',
    title: 'Liquidity Sweeps',
    library: 'liquidity',
    domainIds: ['liquidity-engineering'],
    prerequisites: [],
    classification: 'sweep',
  },
  {
    id: 'order-blocks',
    title: 'Order Blocks',
    library: 'price-action',
    domainIds: ['market-structure'],
    prerequisites: ['liquidity-sweeps'],
    classification: 'reclaim',
  },
];

function event(fields: Partial<ProgressEventRecord> & Pick<ProgressEventRecord, 'at' | 'verb' | 'objectType'>) {
  return {
    id: `${fields.verb}-${fields.at}`,
    profileId: 'p1',
    objectId: 'q',
    conceptIds: ['liquidity-sweeps'],
    result: { score: 1, success: true, durationMs: 1000, response: { type: 'single-choice' } },
    context: { source: 'quiz', archetype: 'trap', condition: 'news', timeframe: 'M15', classification: 'sweep' },
    ...fields,
  } satisfies ProgressEventRecord;
}

function activity(day: string, minutes: number): ActivityDayRecord {
  return {
    id: `p1:${day}`,
    profileId: 'p1',
    day,
    activeMs: minutes * MINUTE,
    byArea: { lab: (minutes * MINUTE) / 2, library: (minutes * MINUTE) / 2 },
    goalMinutes: 20,
    firstAt: Date.parse(`${day}T08:00:00Z`),
    lastAt: Date.parse(`${day}T09:00:00Z`),
    updatedAt: Date.parse(`${day}T09:00:00Z`),
  };
}

const labRun: LabRunRecord = {
  id: 'run-1',
  profileId: 'p1',
  lab: 'classify',
  settings: { lab: 'classify', scope: { kind: 'all' }, level: 'foundation', condition: null, rounds: 2, seed: 7 },
  status: 'finished',
  rounds: [
    {
      cell: { conceptId: 'liquidity-sweeps', condition: 'news', archetype: 'trap', seed: 1 },
      attempt: 0,
      timeframe: 'M15',
      response: { lab: 'classify', cls: 'grab', poolId: null },
      score: 0,
      parts: [{ id: 'class', points: 0, max: 100 }],
      summary: '',
      elapsedMs: 9000,
      answeredAt: Date.UTC(2026, 11, 15, 10),
      truth: { lab: 'classify', cls: 'sweep' },
    },
    {
      cell: { conceptId: 'liquidity-sweeps', condition: 'trending', archetype: 'clean', seed: 2 },
      attempt: 0,
      timeframe: 'M15',
      response: { lab: 'classify', cls: 'sweep', poolId: null },
      score: 100,
      parts: [{ id: 'class', points: 100, max: 100 }],
      summary: '',
      elapsedMs: 9000,
      answeredAt: Date.UTC(2026, 11, 15, 11),
      truth: { lab: 'classify', cls: 'sweep' },
    },
  ],
  score: 50,
  versions: { generator: '1', lab: '1', content: '1' },
  startedAt: Date.UTC(2026, 11, 15, 10),
  finishedAt: Date.UTC(2026, 11, 15, 11),
  updatedAt: Date.UTC(2026, 11, 15, 11),
};

function loaded(overrides: Partial<LoadedProgress['sources']> = {}): LoadedProgress {
  return {
    sources: {
      statements: [
        event({ at: Date.UTC(2026, 11, 8, 9), verb: 'viewed', objectType: 'concept', conceptIds: ['order-blocks'] }),
        event({ at: Date.UTC(2026, 11, 14, 9), verb: 'answered', objectType: 'question' }),
        event({ at: Date.UTC(2026, 11, 15, 9), verb: 'answered', objectType: 'question' }),
        event({
          at: Date.UTC(2026, 11, 15, 9, 30),
          verb: 'answered',
          objectType: 'question',
          result: { score: 0, success: false, durationMs: 1000, response: { type: 'single-choice' } },
        }),
      ],
      activity: [
        activity('2026-12-08', 25),
        activity('2026-12-14', 30),
        activity('2026-12-15', 22),
        activity('2026-12-16', 8),
      ],
      trackingSince: Date.UTC(2026, 11, 8, 8),
      attempts: [],
      labRuns: [labRun],
      simSessions: [],
      journal: [],
      reviewNotes: [],
      playbookVersions: 0,
      playbookScans: 0,
      achievements: [{ achievementId: 'first-answer', unlockedAt: Date.UTC(2026, 11, 14, 9) }],
      ...overrides,
    },
    stored: [] as MasteryRecord[],
  };
}

const model = (overrides: Partial<LoadedProgress['sources']> = {}) =>
  progressModel(loaded(overrides), concepts, { now: NOW, zone: 'UTC', goalMinutes: 20 });

describe('the performance dashboard', () => {
  it('shows the streak, today against the goal, the week and what to work on', () => {
    render(<ProgressOverview model={model()} />);
    expect(screen.getByTestId('streak-days').textContent).toBe('2 days');
    expect(screen.getByRole('img', { name: /8 min of a 20-minute goal today/ })).toBeTruthy();
    expect(screen.getByText('12 min to your 20-minute goal')).toBeTruthy();
    expect(screen.getByText('1 h 00 min')).toBeTruthy();
    expect(screen.getByText(/Goal met on 2 of 7 days/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Order Blocks' }).getAttribute('href')).toMatch(
      /^\/concepts\/order-blocks\/practice\/?$/,
    );
    expect(screen.getByText('1 of 35 unlocked.')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Domain mastery: ICT concepts 0%/ })).toBeTruthy();
  });
});

describe('topic mastery', () => {
  it('lists every concept with its level and filters by name', async () => {
    render(<MasteryView model={model()} />);
    const table = screen.getAllByRole('table')[0]!;
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByText('Liquidity Sweeps')).toBeTruthy();
    expect(within(rows[1]!).getByText('Practising')).toBeTruthy();
    expect(within(rows[2]!).getByText('Introduced')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Find a concept' }), { target: { value: 'order' } });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('1 concept')).toBeTruthy();
  });

  it('switches the matrix between archetypes and conditions', () => {
    render(<MasteryView model={model()} />);
    expect(screen.getByRole('columnheader', { name: 'Trap' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Market condition' }));
    expect(screen.getByRole('columnheader', { name: 'News-driven' })).toBeTruthy();
  });
});

describe('weekly and monthly progress', () => {
  it('sets the week beside the one before and moves between weeks', () => {
    render(<ActivityView model={model()} />);
    expect(screen.getByRole('heading', { name: /Week 51: 14 Dec – 20 Dec 2026/ })).toBeTruthy();
    expect(screen.getByText('1 h 00 min')).toBeTruthy();
    expect(screen.getByText('+35 min on the week before')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByRole('heading', { name: /Week 50/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeTruthy();
    expect(screen.getByText('1 h 25 min')).toBeTruthy();
  });
});

describe('achievements', () => {
  it('groups them by category with their progress', () => {
    render(<AchievementsView model={model()} />);
    expect(screen.getByTestId('achievement-count').textContent).toMatch(/^1 of 35 unlocked/);
    const practice = screen.getByRole('region', { name: 'Practice' });
    expect(within(practice).getByText('Unlocked 14 Dec 2026')).toBeTruthy();
    expect(within(practice).getByText('3 / 100')).toBeTruthy();
  });
});

describe('pattern recognition', () => {
  it('shows each lab and what a class was taken for', () => {
    render(<RecognitionView model={model()} />);
    expect(screen.getByText('A sweep called a grab 1 time.')).toBeTruthy();
    expect(screen.getAllByText('50%').length).toBeGreaterThan(0);
    render(
      <ConfusionTable
        labels={['A', 'B']}
        counts={{ A: { A: 3, B: 1 }, B: { A: 0, B: 2 } }}
        name={(value) => value}
        caption="Test"
      />,
    );
    expect(screen.getByRole('table', { name: 'Test' })).toBeTruthy();
  });
});

describe('the practice tab', () => {
  beforeEach(() => {
    recordPracticeAnswer.mockClear();
  });

  it('saves each checked answer to the learning record', async () => {
    const { PracticePanel } = await import('@/features/concepts/components/practice-panel');
    const question = {
      id: 'q1',
      type: 'single-choice',
      status: 'published',
      version: 1,
      stem: 'Which?',
      media: null,
      options: [
        { id: 'a', text: 'Right', feedback: null },
        { id: 'b', text: 'Wrong', feedback: null },
      ],
      answer: { type: 'single-choice', optionId: 'a' },
      tolerance: null,
      explanation: '',
      revealOverlays: [],
      hints: [],
      tags: {
        conceptIds: ['liquidity-sweeps'],
        archetype: null,
        condition: null,
        timeframe: null,
        classification: null,
        difficulty: 1,
        cognitiveLevel: 'remember',
      },
      points: 1,
      timeLimitSec: null,
    } as unknown as QuestionItem;
    render(
      <PracticePanel
        conceptId="liquidity-sweeps"
        conceptTitle="Liquidity Sweeps"
        questions={[question]}
        cards={[]}
        md={{}}
        recipe={{} as never}
        inputs={{} as never}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Wrong' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(recordPracticeAnswer).toHaveBeenCalledTimes(1);
    expect(recordPracticeAnswer.mock.calls[0]).toEqual([
      expect.objectContaining({
        conceptId: 'liquidity-sweeps',
        questionId: 'q1',
        correct: false,
        response: { type: 'single-choice', optionId: 'b' },
      }),
    ]);
  });
});
