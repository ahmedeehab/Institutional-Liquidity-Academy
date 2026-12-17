/**
 * The simulator's panels on a real session state: the order ticket previews and submits the engine's own bracket
 * (and takes prices picked on the chart), the position panel moves the stop and closes, the account shows the rules
 * as gauges, the setup form saves a session and opens it, and the equity curve describes itself.
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BarColumns } from '@/engines/core';
import {
  advance,
  fillModelFor,
  initialState,
  marketFromBars,
  openMarket,
  placeOrder,
  RULE_PRESETS,
  type Market,
  type OrderIntent,
  type SimSessionConfig,
  type SimState,
} from '@/engines/execution';
import { emptyColumns } from '@/engines/scenario/bars';
import { getInstrument } from '@/engines/scenario/instruments';
import { AccountPanel } from '@/features/simulator/components/account-panel';
import { EquityChart } from '@/components/charts/equity-chart';
import { OrderTicket } from '@/features/simulator/components/order-ticket';
import { PositionPanel } from '@/features/simulator/components/position-panel';
import { SessionSetup } from '@/features/simulator/components/session-setup';
import type { PickTarget } from '@/features/simulator/components/sim-chart';
import type { SessionStorage } from '@/features/simulator/lib/storage';
import { emptyDraft, type TicketDraft } from '@/features/simulator/lib/ticket';
import type { SimulatorPageData } from '@/features/simulator/types';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/simulator/',
  useSearchParams: () => new URLSearchParams(),
}));

const OPEN = Date.UTC(2025, 0, 14, 14, 30);

function session(rules = false): { state: SimState; market: Market } {
  const rows: [number, number, number, number][] = [
    [20000, 20002, 19998, 20000],
    [20000, 20002, 19998, 20000],
    [20000, 20001, 19995, 19996],
    [19996, 19997, 19990, 19992],
    [19992, 19995, 19991, 19994],
    [19994, 19996, 19993, 19995],
  ];
  const bars: BarColumns = emptyColumns(rows.length);
  rows.forEach(([o, h, l, c], index) => {
    bars.t[index] = OPEN + index * 60_000;
    bars.o[index] = o;
    bars.h[index] = h;
    bars.l[index] = l;
    bars.c[index] = c;
  });
  const instrument = getInstrument('NAS100');
  const ref = {
    type: 'dataset' as const,
    datasetId: 'data',
    name: 'Test',
    instrument: 'NAS100',
    start: bars.t[2]!,
    end: bars.t[5]!,
  };
  const config: SimSessionConfig = {
    mode: rules ? 'challenge' : 'backtest',
    name: 'Test',
    markets: [ref],
    chartTimeframe: 'M1',
    account: { currency: 'USD', startingBalance: 100_000 },
    fillPreset: 'ideal',
    rules: rules ? RULE_PRESETS['one-step'] : null,
    defaultRiskPercent: 1,
    playback: { pausable: true, guided: false, speed: 4 },
    level: null,
    scope: null,
    condition: null,
    seed: 1,
  };
  const market = marketFromBars(0, ref, instrument, bars, 'M1', fillModelFor('ideal', instrument));
  let next = 0;
  const ctx = { market, newId: () => `id-${++next}` };
  const state = openMarket(initialState(config), ctx).state;
  return { state, market };
}

function Ticket({
  state,
  market,
  onSubmit,
  onPick,
}: {
  state: SimState;
  market: Market;
  onSubmit: (intent: OrderIntent) => string | null;
  onPick: (target: PickTarget | null) => void;
}) {
  const [draft, setDraft] = useState<TicketDraft>(() => emptyDraft(1));
  return (
    <OrderTicket
      state={state}
      market={market}
      draft={draft}
      onDraft={setDraft}
      picking={null}
      onPick={onPick}
      onSubmit={onSubmit}
      disabled={false}
    />
  );
}

beforeEach(() => {
  router.push.mockReset();
});

describe('the order ticket', () => {
  it('previews the bracket, takes picked prices and submits the intent', () => {
    const { state, market } = session();
    const onSubmit = vi.fn<(intent: OrderIntent) => string | null>(() => null);
    let pick: PickTarget | null = null;
    render(
      <Ticket
        state={state}
        market={market}
        onSubmit={onSubmit}
        onPick={(target) => {
          pick = target;
        }}
      />,
    );
    expect(screen.getByText('Set the order price.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Limit price' }), { target: { value: '19990' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Stop loss' }), { target: { value: '19980' } });
    // The target comes from the chart.
    fireEvent.click(screen.getByRole('button', { name: 'Pick target 1 on the chart' }));
    expect(pick).not.toBeNull();
    act(() => (pick as unknown as PickTarget).apply(20010));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Target 1' }).value).toBe('20010.00');
    expect(screen.getByText(/5 contracts/)).toBeTruthy();
    expect(screen.getByText(/risking \$1,000\.00 \(1\.00%\)/)).toBeTruthy();
    expect(screen.getByText('TP1 2.0 R')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Buy limit' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        side: 'buy',
        type: 'limit',
        price: 19990,
        stopLoss: 19980,
        targets: [{ price: 20010, fraction: 1 }],
      }),
    );
  });

  it('shows why an order is refused', () => {
    const { state, market } = session();
    render(<Ticket state={state} market={market} onSubmit={() => 'The market is closed.'} onPick={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Sell' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Stop loss' }), { target: { value: '20020' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Target 1' }), { target: { value: '19980' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Limit price' }), { target: { value: '19990' } });
    expect(screen.getByText(/A sell limit goes above the bid/)).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Limit price' }), { target: { value: '20010' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sell limit' }));
    expect(screen.getByRole('alert').textContent).toBe('The market is closed.');
  });
});

describe('the position panel', () => {
  it('moves the stop, goes to break-even and closes', () => {
    const start = session();
    const market = start.market;
    let state = start.state;
    let next = 100;
    const ctx = { market, newId: () => `id-${++next}` };
    state = placeOrder(state, ctx, {
      side: 'buy',
      type: 'limit',
      price: 19990,
      limitPrice: null,
      stopLoss: 19980,
      targets: [{ price: 20010, fraction: 1 }],
      sizing: { mode: 'risk-percent', riskPercent: 1 },
      tif: 'gtc',
      note: null,
    }).state;
    state = advance(state, ctx, state.revealed + 3).state;
    expect(state.position).not.toBeNull();
    const onMoveStop = vi.fn<(price: number) => string | null>(() => null);
    const onBreakEven = vi.fn<() => string | null>(() => 'The stop would fill at once.');
    const onClose = vi.fn<() => string | null>(() => null);
    render(
      <PositionPanel
        state={state}
        market={market}
        picking={null}
        onPick={() => undefined}
        onMoveStop={onMoveStop}
        onMoveTarget={() => null}
        onBreakEven={onBreakEven}
        onClose={onClose}
        onCancel={() => null}
        onEdit={() => undefined}
        scores={{}}
      />,
    );
    expect(screen.getByText('Long')).toBeTruthy();
    const stop = screen.getByRole('textbox', { name: 'Stop' });
    expect((stop as HTMLInputElement).value).toBe('19980.00');
    fireEvent.change(stop, { target: { value: '19985' } });
    fireEvent.click(within(stop.parentElement!).getByRole('button', { name: 'Move' }));
    expect(onMoveStop).toHaveBeenCalledWith(19985);
    fireEvent.click(screen.getByRole('button', { name: 'BE' }));
    expect(screen.getByRole('alert').textContent).toBe('The stop would fill at once.');
    fireEvent.click(screen.getByRole('button', { name: 'Close the position at the market' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the account panel', () => {
  it('shows each rule as a gauge', () => {
    const { state, market } = session(true);
    render(<AccountPanel state={state} market={market} />);
    expect(screen.getByRole('heading', { name: 'One-step evaluation' })).toBeTruthy();
    expect(screen.getByText('In progress')).toBeTruthy();
    for (const label of ['Daily loss', 'Trailing drawdown', 'Profit target', 'Trading days'])
      expect(screen.getByRole('progressbar', { name: new RegExp(`^${label}:`) })).toBeTruthy();
    expect(screen.getByText('At most 2% risk a trade.')).toBeTruthy();
  });
});

describe('the setup form', () => {
  const data: SimulatorPageData = {
    chunks: { inputs: '/inputs.json', libraries: {} as SimulatorPageData['chunks']['libraries'] },
    generatorVersion: '1.6.0',
    concepts: [
      { id: 'ict-2022-model', title: 'ICT 2022 model', library: 'entry-models', labs: ['map', 'plan'] },
      { id: 'liquidity-sweeps', title: 'Liquidity sweeps', library: 'liquidity', labs: ['map'] },
    ],
    levels: [
      { id: 'foundation', title: 'Foundation', summary: '' },
      { id: 'standard', title: 'Standard', summary: '' },
      { id: 'institutional', title: 'Institutional', summary: '' },
    ],
    gradingParams: null,
  };

  it('saves a challenge of concepts with setups and opens it', async () => {
    const create = vi.fn<SessionStorage['create']>(() => Promise.resolve('session-1'));
    const storage = { durable: true, create } as unknown as SessionStorage;
    render(<SessionSetup mode="challenge" data={data} storage={storage} datasets={[]} />);
    expect(screen.getByText(/Every library/).textContent).toContain('(1 concepts)');
    fireEvent.click(screen.getByRole('radio', { name: '10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/simulator/session/?id=session-1'));
    const config = create.mock.calls[0]![0];
    expect(config).toMatchObject({ mode: 'challenge', rules: { id: 'one-step' }, defaultRiskPercent: 1 });
    expect(config.markets).toHaveLength(10);
    expect(config.markets.every((ref) => ref.type === 'scenario' && ref.conceptId === 'ict-2022-model')).toBe(true);
  });

  it('asks for data before a backtest', () => {
    render(<SessionSetup mode="backtest" data={data} storage={null} datasets={[]} />);
    expect(screen.getByText(/Import a CSV of bars first/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Start' }).disabled).toBe(true);
  });
});

describe('the equity curve', () => {
  it('describes the curve for screen readers', () => {
    render(
      <EquityChart
        points={[
          { time: 1, cumulativeR: 2, cumulativePnl: 200, drawdownR: 0 },
          { time: 2, cumulativeR: 1, cumulativePnl: 100, drawdownR: 1 },
        ]}
      />,
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Equity curve over 2 trades: +1.00 R at the end, deepest drawdown 1.00 R.',
    );
  });
});
