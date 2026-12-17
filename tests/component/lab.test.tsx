/**
 * The Learning Lab's rounds, driven through their accessible inputs on real tasks built from curated markets: each
 * submits the response the learner gave, and shows the scored answer in review. The chart is replaced by a stub that
 * lists the marks it is given and offers a "pick" button for chart taps.
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTaskOn,
  perfectResponse,
  roundTimeframes,
  scoreResponse,
  type LabId,
  type LabResponse,
  type LabTask,
} from '@/engines/lab';
import { mainTake } from '@/engines/scenario/transform';
import { LabRound } from '@/features/lab/components/lab-round';
import { LabSetup } from '@/features/lab/components/lab-setup';
import { RunSummary } from '@/features/lab/components/run-summary';
import type { PreparedRound } from '@/features/lab/lib/rounds';
import { formatPrice } from '@/features/lab/lib/format';
import { conceptBundle, curatedExample, libraryIndex } from '../helpers/library';

const picks = vi.hoisted(() => ({ price: 1 }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const search = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/lab/',
  useSearchParams: () => search.params,
}));

vi.mock('@/components/charts/lazy-scenario-chart', () => ({
  ScenarioChart: ({
    label,
    marks,
    onPick,
  }: {
    label: string;
    marks?: { id: string; label: string; price: number }[];
    onPick?: (pick: { price: number; time: number | null }) => void;
  }) => (
    <div role="img" aria-label={label}>
      <ul aria-label="Chart marks">
        {marks?.map((mark) => (
          <li key={mark.id}>{`${mark.label} ${mark.price}`}</li>
        ))}
      </ul>
      {onPick && (
        <button type="button" onClick={() => onPick({ price: picks.price, time: null })}>
          Tap the chart
        </button>
      )}
    </div>
  ),
}));

const rubric = libraryIndex.grading!;
const rulebook = libraryIndex.rulebook;
const rules = Object.fromEntries(
  rubric.factors.map((factor) => [factor.id, libraryIndex.md[`grading.factor.${factor.id}`] ?? []]),
);

/** The first curated market of a concept that holds the lab's task. */
function prepared(lab: LabId, conceptId: string): PreparedRound {
  const bundle = conceptBundle(conceptId);
  const timeframes = Object.fromEntries(bundle.concept.examples.map((slot) => [slot.archetype, slot.primaryTimeframe]));
  for (const slot of bundle.concept.examples) {
    const scenario = curatedExample(conceptId, slot.archetype);
    const task = buildTaskOn(lab, scenario, roundTimeframes(timeframes, slot.archetype), {
      mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
      rubric,
      model: bundle.grading ?? null,
    });
    if (task)
      return {
        cell: { conceptId, condition: slot.condition, archetype: slot.archetype, seed: slot.seeds[0]! },
        attempt: 0,
        concept: {
          id: conceptId,
          title: bundle.concept.title,
          library: 'liquidity',
          family: bundle.concept.family,
          classification: libraryIndex.concepts.find((card) => card.id === conceptId)!.classification,
          labs: [lab],
          recipe: bundle.recipe,
          mainTakeId: mainTake(bundle.recipe.events)?.id ?? null,
          timeframes,
          grading: null,
        },
        bundle: scenario,
        task,
      };
  }
  throw new Error(`${conceptId} has no ${lab} task`);
}

const concept = (lab: LabId) =>
  libraryIndex.concepts.find((card) => card.library === 'a-plus-models' && card.labs.includes(lab))!.id;

function play(round: PreparedRound) {
  const onSubmit = vi.fn<(response: LabResponse) => void>();
  const view = render(
    <LabRound prepared={round} mode="answer" onSubmit={onSubmit} rulebook={rulebook} rubric={rubric} rules={rules} />,
  );
  return { onSubmit, view };
}

function review(round: PreparedRound, response: LabResponse) {
  const result = scoreResponse(round.task, response, { bundle: round.bundle, rubric });
  render(
    <LabRound
      prepared={round}
      mode="review"
      response={response}
      result={result}
      focusResult
      rulebook={rulebook}
      rubric={rubric}
      rules={rules}
    />,
  );
  return result;
}

const price = (task: LabTask, value: number) => formatPrice(value, task.precision);

beforeEach(() => {
  router.push.mockClear();
  search.params = new URLSearchParams();
});

describe('map the liquidity', () => {
  it('marks levels typed or tapped, removes one, and submits the map', () => {
    const round = prepared('map', concept('map'));
    const task = round.task as Extract<LabTask, { lab: 'map' }>;
    const { onSubmit } = play(round);
    const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Check my map' });
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Price'), { target: { value: price(task, task.pools[0]!.price) } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark' }));
    picks.price = task.pools[1]!.price;
    fireEvent.click(screen.getByRole('button', { name: 'Tap the chart' }));
    picks.price = task.lastClose * 3;
    fireEvent.click(screen.getByRole('button', { name: 'Tap the chart' }));
    expect(screen.getByText('(3)')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Chart marks' })).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Remove mark 1 at`) }));

    fireEvent.change(screen.getByLabelText('Price'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark' }));
    expect(screen.getByText('Type a price, like 1.08520.')).toBeTruthy();

    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledWith({
      lab: 'map',
      levels: [task.pools[0]!.price, task.pools[1]!.price]
        .map((value) => Number(value.toFixed(task.precision)))
        .sort((a, b) => b - a),
    });
  });

  it('reveals the pools found and missed, and focuses the score', () => {
    const round = prepared('map', concept('map'));
    const task = round.task as Extract<LabTask, { lab: 'map' }>;
    const result = review(round, { lab: 'map', levels: [task.pools[0]!.price] });
    const score = screen.getByRole('region', { name: 'Round score' });
    expect(within(score).getByText(String(result.score))).toBeTruthy();
    expect(within(score).getByRole('heading', { name: 'On your map' })).toBeTruthy();
    if (task.pools.length > 1) expect(within(score).getByRole('heading', { name: 'Missed' })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Score');
  });
});

describe('read the take', () => {
  it('opens the answer once the take has played, then submits the class and the pool', () => {
    const round = prepared('classify', concept('classify'));
    const task = round.task as Extract<LabTask, { lab: 'classify' }>;
    const { onSubmit } = play(round);
    const sweep = screen.getByRole('radio', { name: /^Sweep/ });
    expect(sweep.closest('fieldset')?.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Show all/ }));
    expect(sweep.closest('fieldset')?.disabled).toBe(false);

    const answer = perfectResponse(task) as Extract<LabResponse, { lab: 'classify' }>;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${answer.cls}`, 'i') }));
    if (answer.poolId) {
      const pool = task.options.find((item) => item.id === answer.poolId)!;
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(price(task, pool.price)) }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Check my reading' }));
    expect(onSubmit).toHaveBeenCalledWith(answer);
  });
});

describe('call the draw', () => {
  it('lists the pools above and below price and submits the one chosen', () => {
    const round = prepared('draw', concept('draw'));
    const task = round.task as Extract<LabTask, { lab: 'draw' }>;
    const { onSubmit } = play(round);
    const target = task.options.find((pool) => pool.id === task.answer.poolId)!;
    expect(screen.getByText(target.price > task.lastClose ? 'Above price' : 'Below price')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(price(task, target.price)) }));
    fireEvent.click(screen.getByRole('button', { name: 'Call the draw' }));
    expect(onSubmit).toHaveBeenCalledWith({ lab: 'draw', poolId: target.id });
  });
});

describe('plan the trade', () => {
  it('places levels by tap and by typing, shows the reward, and submits the plan', () => {
    const round = prepared('plan', concept('plan'));
    const task = round.task as Extract<LabTask, { lab: 'plan' }>;
    const { onSubmit } = play(round);
    expect(screen.getByText(new RegExp(`plan a`))).toBeTruthy();
    picks.price = task.best.entry;
    fireEvent.click(screen.getByRole('button', { name: 'Tap the chart' }));
    expect(screen.getByLabelText<HTMLInputElement>('Entry').value).toBe(price(task, task.best.entry));
    fireEvent.change(screen.getByLabelText('Stop'), { target: { value: price(task, task.best.stop) } });
    fireEvent.change(screen.getByLabelText('Target'), { target: { value: price(task, task.best.target) } });
    expect(screen.getByText(/^Reward \d+\.\d R\.$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Check my plan' }));
    const response = onSubmit.mock.calls[0]![0] as Extract<LabResponse, { lab: 'plan' }>;
    expect(scoreResponse(task, response).score).toBeGreaterThanOrEqual(85);
  });

  it('warns when the levels are out of order for the direction', () => {
    const round = prepared('plan', concept('plan'));
    const task = round.task as Extract<LabTask, { lab: 'plan' }>;
    play(round);
    fireEvent.change(screen.getByLabelText('Entry'), { target: { value: price(task, task.best.entry) } });
    fireEvent.change(screen.getByLabelText('Stop'), { target: { value: price(task, task.best.target) } });
    fireEvent.change(screen.getByLabelText('Target'), { target: { value: price(task, task.best.stop) } });
    expect(screen.getByText(new RegExp(`^For a ${task.direction}, the stop goes`))).toBeTruthy();
  });
});

describe('grade the setup', () => {
  it('grades the ticks live and submits them in rubric order', () => {
    const round = prepared('grade', concept('grade'));
    const task = round.task as Extract<LabTask, { lab: 'grade' }>;
    const { onSubmit } = play(round);
    expect(screen.getByText(/^Your ticks grade/).textContent).toMatch(/grade C/);
    const met = task.report.factors.filter((factor) => factor.met);
    for (const factor of met) {
      const label = rubric.factors.find((spec) => spec.id === factor.id)!.label;
      fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`^${label.replace(/[()+]/g, '\\$&')}`) }));
    }
    expect(screen.getByText(/^Your ticks grade/).textContent).toContain(`grade ${task.report.grade}`);
    fireEvent.click(screen.getByRole('button', { name: 'Grade it' }));
    expect(onSubmit).toHaveBeenCalledWith(perfectResponse(task));
  });
});

describe('starting a run', () => {
  it('preselects a linked concept and starts a run with a fresh seed', () => {
    const card = libraryIndex.concepts.find((item) => item.library === 'inducement' && item.labs.includes('map'))!;
    search.params = new URLSearchParams({ concept: card.id });
    const guide = {
      id: 'map' as const,
      title: 'Map the liquidity',
      verb: 'Map',
      summary: '',
      instructions: [],
      scoring: [],
      tip: [],
      conceptCount: 1,
    };
    render(
      <LabSetup
        guide={guide}
        levels={libraryIndex.lab!.levels}
        concepts={libraryIndex.concepts
          .filter((item) => item.library && item.labs.includes('map'))
          .map((item) => ({ id: item.id, title: item.title, library: item.library! }))}
      />,
    );
    expect(screen.getByRole('radio', { name: 'One concept' }).getAttribute('aria-checked')).toBe('true');
    act(() => {
      fireEvent.click(screen.getByRole('radio', { name: /^Institutional/ }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start the run' }));
    const url = new URL(router.push.mock.calls[0]![0] as string, 'https://academy.test');
    expect(url.pathname).toBe('/lab/play/');
    expect(url.searchParams.get('scope')).toBe(`concept:${card.id}`);
    expect(url.searchParams.get('level')).toBe('institutional');
    expect(Number(url.searchParams.get('seed'))).toBeGreaterThanOrEqual(0);
  });
});

describe('the end of a run', () => {
  it('shows the mean score, a verdict and each round', () => {
    const round = prepared('map', concept('map'));
    const rounds = [80, 60].map((score, index) => ({
      cell: { ...round.cell, seed: index },
      attempt: 0,
      timeframe: round.task.timeframe,
      response: { lab: 'map' as const, levels: [] },
      score,
      parts: [],
      summary: `Round summary ${index}`,
      elapsedMs: 1000,
      answeredAt: index,
    }));
    const onPlayAgain = vi.fn();
    render(
      <RunSummary
        settings={{ lab: 'map', scope: { kind: 'all' }, level: 'standard', condition: null, rounds: 2, seed: 1 }}
        rounds={rounds}
        catalog={null}
        runId="run-1"
        onPlayAgain={onPlayAgain}
      />,
    );
    expect(screen.getByText('70')).toBeTruthy();
    expect(screen.getByText(/A solid run/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Review the rounds' }).getAttribute('href')).toMatch(
      /^\/lab\/run\/?\?id=run-1$/,
    );
    expect(screen.getAllByText(/^Round summary/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /New run/ }));
    expect(onPlayAgain).toHaveBeenCalled();
  });
});
