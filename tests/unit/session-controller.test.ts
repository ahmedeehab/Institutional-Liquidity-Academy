/**
 * The session controller: a session saved as it plays resumes where it was (state, scores, the clock), each save is
 * the events with the header they lead to, and a session played on in another tab stops the tab that is behind
 * instead of overwriting the other's moves; continuing there loads the newer state.
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { LabChunkIndex } from '@/content-runtime/library-types';
import { roundToTick } from '@/engines/execution/instrument';
import { currentQuote } from '@/engines/execution/session';
import type { OrderIntent } from '@/engines/execution/types';
import { SessionController, type MarketLoader } from '@/features/simulator/lib/controller';
import { memoryStorage } from '@/features/simulator/lib/storage';
import { scenarioSession } from '../helpers/simulator';

const { market, config } = scenarioSession('ict-2022-model');
const loader: MarketLoader = { catalog: () => Promise.resolve(null), market: () => Promise.resolve(market) };
const storage = memoryStorage();
const controllers: SessionController[] = [];

function controllerFor(sessionId: string): SessionController {
  const controller = new SessionController({
    sessionId,
    storage,
    profileId: null,
    chunks: {} as LabChunkIndex,
    generatorVersion: config.markets[0]!.type === 'scenario' ? config.markets[0]!.generatorVersion : '',
    conceptLibrary: () => null,
    loader,
  });
  controllers.push(controller);
  return controller;
}

async function started(sessionId: string): Promise<SessionController> {
  const controller = controllerFor(sessionId);
  await controller.start();
  expect(controller.getView().status.kind).toBe('trading');
  return controller;
}

/** A market buy with its stop and target a few spreads away. */
function marketBuy(controller: SessionController): OrderIntent {
  const view = controller.getView();
  const { bid } = currentQuote(view.state!, view.market!);
  const { instrument } = view.market!;
  const step = bid * 0.0015;
  return {
    side: 'buy',
    type: 'market',
    price: null,
    limitPrice: null,
    stopLoss: roundToTick(bid - step, instrument),
    targets: [{ price: roundToTick(bid + 2 * step, instrument), fraction: 1 }],
    sizing: { mode: 'risk-percent', riskPercent: 1 },
    tif: 'gtc',
    note: null,
  };
}

afterEach(() => {
  for (const controller of controllers.splice(0)) controller.dispose();
});

describe('saving and resuming', () => {
  it('resumes a session where it was left: the clock, the position, the trades and their scores', async () => {
    const id = await storage.create(config);
    const first = await started(id);
    first.skipHour();
    first.skipHour();
    expect(first.submit(marketBuy(first))).toBeNull();
    first.stepBar();
    expect(first.closePosition()).toBeNull();
    const closed = first.getView().state!.trades;
    expect(closed).toHaveLength(1);
    const score = first.getView().scores[closed[0]!.id];
    expect(score === null || typeof score === 'number').toBe(true);
    expect(first.submit(marketBuy(first))).toBeNull();
    first.stepBar();
    await first.flush();
    const before = first.getView().state!;
    expect(before.position).not.toBeNull();
    first.dispose();

    const second = await started(id);
    const after = second.getView().state!;
    expect(after.revealed).toBe(before.revealed);
    expect(after.position?.id).toBe(before.position?.id);
    expect(after.trades.map((trade) => trade.id)).toEqual(before.trades.map((trade) => trade.id));
    expect(after.account.balance).toBe(before.account.balance);
    // Scores of trades closed before the reload are kept with the session.
    expect(second.getView().scores).toEqual({ [closed[0]!.id]: score });
    const stored = await storage.load(id);
    expect(stored?.record.result?.processScores).toEqual({ [closed[0]!.id]: score });
  });

  it('saves clock moves as one event per save, and each save writes the snapshot with its events', async () => {
    const id = await storage.create(config);
    const controller = await started(id);
    await controller.flush();
    const opened = (await storage.load(id))!.record.lastSeq;
    for (let step = 0; step < 30; step++) controller.stepBar();
    await controller.flush();
    const stored = (await storage.load(id))!;
    // Thirty steps of the clock are one coalesced event.
    expect(stored.record.lastSeq).toBe(opened + 1);
    expect(stored.record.snapshot?.seq).toBe(stored.record.lastSeq);
    expect(stored.record.snapshot?.state.revealed).toBe(controller.getView().state!.revealed);
    expect(stored.events).toEqual([]);
  });

  it('ends a session and opens it ended', async () => {
    const id = await storage.create(config);
    const controller = await started(id);
    controller.skipHour();
    await controller.end();
    expect(controller.getView().status.kind).toBe('ended');
    const reopened = controllerFor(id);
    await reopened.start();
    expect(reopened.getView().status.kind).toBe('ended');
    expect((await storage.load(id))?.record.status).toBe('ended');
  });
});

describe('two tabs on one session', () => {
  it('stops the tab that is behind, and continuing there takes the session over', async () => {
    const id = await storage.create(config);
    const left = await started(id);
    const right = await started(id);

    left.skipHour();
    expect(left.submit(marketBuy(left))).toBeNull();
    await left.flush();
    const saved = left.getView().state!;

    // The other tab moves the clock from the old state: its save does not follow the log, so it stops.
    right.skipHour();
    right.skipHour();
    await right.flush();
    const status = right.getView().status;
    expect(status).toMatchObject({ kind: 'error', conflict: true, canRetry: true });
    expect((await storage.load(id))!.record.snapshot?.state.revealed).toBe(saved.revealed);

    // Continuing there loads what the first tab saved, position included; then the first tab is the one behind.
    await right.retry();
    expect(right.getView().status.kind).toBe('trading');
    expect(right.getView().state!.revealed).toBe(saved.revealed);
    expect(right.getView().state!.position?.id).toBe(saved.position?.id);
    right.skipHour();
    await right.flush();
    left.skipHour();
    await left.flush();
    expect(left.getView().status).toMatchObject({ kind: 'error', conflict: true });
    expect(right.getView().status.kind).toBe('trading');
  });
});
