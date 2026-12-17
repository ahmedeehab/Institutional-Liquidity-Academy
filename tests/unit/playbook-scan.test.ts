/**
 * Playbooks on markets (Blueprint §18.4–18.6): the reading of a generated market agrees with the setup grader, scans
 * are reproducible and trade the playbook's own plan, the journal's figures by version and source, and the
 * simulator's checks at the ticket (kept with the session, carried into the journal).
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { LabChunkIndex } from '@/content-runtime/library-types';
import type { ExampleArchetype } from '@/engines/core';
import { roundToTick } from '@/engines/execution/instrument';
import { marketFromScenario } from '@/engines/execution/market';
import { fillModelFor } from '@/engines/execution/presets';
import { MODE_WINDOWS } from '@/engines/execution/select';
import { currentQuote } from '@/engines/execution/session';
import type { ClosedTrade, OrderIntent } from '@/engines/execution/types';
import { gradeScenario } from '@/engines/grading/grade';
import { entryFromSimulatorTrade } from '@/engines/journal/capture';
import { newEntryData } from '@/engines/journal/entry';
import type { JournalEntryLike } from '@/engines/journal/types';
import { tidyDefinition } from '@/engines/playbook/exchange';
import { journalEvaluation, journalSnapshot, statSourceOf, versionStatsFromJournal } from '@/engines/playbook/journal';
import { readMarket } from '@/engines/playbook/reading';
import { isOccurrence, scanCells, scanMarket, scanStats, summarizeScan } from '@/engines/playbook/scan';
import { walkTrade } from '@/engines/playbook/trade';
import type { PlaybookDefinition, PlaybookTradeCheck, ScanCell } from '@/engines/playbook/types';
import { mainTake } from '@/engines/scenario/transform';
import { DEFAULT_SESSION_PROFILE } from '@/engines/scenario/session-clock';
import { SessionController, type MarketLoader } from '@/features/simulator/lib/controller';
import { checkOfTrade, EMPTY_GATE, followedPlan, gateRefusal } from '@/features/simulator/lib/gate';
import { ticketEvaluation, ticketPlan, tradeCheck } from '@/features/simulator/lib/playbook';
import { memoryStorage } from '@/features/simulator/lib/storage';
import { conceptBundle, generateCell, libraryIndex } from '../helpers/library';
import { scenarioSession } from '../helpers/simulator';

const rubric = libraryIndex.grading!;
const template = (id: string): PlaybookDefinition =>
  tidyDefinition(libraryIndex.playbookTemplates.find((item) => item.id === id)!.definition);

function marketOf(conceptId: string, archetype: ExampleArchetype, condition: ScanCell['condition'], seed: number) {
  const bundle = generateCell(conceptId, { condition, archetype, seed });
  const ref = {
    type: 'scenario' as const,
    conceptId,
    condition,
    archetype,
    seed,
    generatorVersion: bundle.meta.generatorVersion,
    window: MODE_WINDOWS['free-replay'],
  };
  const recipe = conceptBundle(conceptId).recipe;
  return {
    bundle,
    market: marketFromScenario(
      0,
      ref,
      bundle,
      fillModelFor('realistic', bundle.instrument),
      mainTake(recipe.events)?.id ?? null,
    ),
  };
}

describe('reading a market for the rules', () => {
  // The rules named like rubric factors read a finished market as the grader grades it (R59).
  const cases = [
    ['ict-2022-model', 'clean'],
    ['silver-bullet', 'clean'],
    ['a-plus-silver-bullet', 'clean'],
    ['unicorn-model', 'complex'],
    ['ny-open-model', 'failed'],
    ['london-open-model', 'trap'],
  ] as const;

  it.each(cases)('agrees with the grader on %s (%s)', (conceptId, archetype) => {
    const slot = conceptBundle(conceptId).concept.examples.find((item) => item.archetype === archetype)!;
    const { bundle, market } = marketOf(conceptId, archetype, slot.condition, slot.seeds[0]!);
    const compiled = conceptBundle(conceptId);
    const model = compiled.grading
      ? { upgrades: compiled.grading.upgrades, requires: compiled.grading.requires, windows: compiled.grading.windows }
      : null;
    const report = gradeScenario(bundle, rubric, model)!;
    expect(report).not.toBeNull();
    const level = (id: string) => {
      const annotation = bundle.groundTruth.annotations.find((item) => item.id === id);
      return annotation?.kind === 'note' && annotation.geometry.type === 'level' ? annotation.geometry : null;
    };
    const entry = level('plan-entry')!;
    const { snapshot } = readMarket(
      market,
      {
        direction: report.direction,
        time: entry.from,
        entry: entry.price,
        stop: level('plan-stop')!.price,
        target: level('plan-target')!.price,
        riskPercent: 1,
        tradesToday: 0,
      },
      { params: rubric.params, conceptIds: [conceptId], conditions: [slot.condition], hindsight: true },
    );
    const windows =
      model && model.windows.length > 0
        ? model.windows
        : DEFAULT_SESSION_PROFILE.windows.filter((window) => window.kind === 'killzone').map((window) => window.id);
    const reading: Record<string, boolean> = {
      'htf-bias': snapshot['htf.withBias'] === true,
      draw: snapshot['draw.real'] === true,
      time: ((snapshot['take.windows'] as string[] | undefined) ?? []).some((window) => windows.includes(window)),
      liquidity: snapshot['take.meaningful'] === true,
      inducement: snapshot['take.inducementCleared'] === true,
      shift: snapshot['shift.confirmed'] === true,
      smt: snapshot['smt.divergence'] === true,
      location: snapshot['entry.inDiscount'] === true,
      confluence: snapshot['entry.confluence'] === true,
      reward: (snapshot['risk.plannedR'] as number) >= rubric.params.minReward - 1e-9,
    };
    for (const factor of report.factors)
      if (factor.id in reading) expect(reading[factor.id], `${factor.id}: ${factor.evidence}`).toBe(factor.met);
  });

  it('never looks past the moment when reading live', () => {
    const { market } = scenarioSession('ict-2022-model');
    const early = market.base.t[market.startIndex + 5]!;
    const plan = {
      direction: 'long' as const,
      time: early,
      entry: market.base.c[market.startIndex + 5]!,
      stop: null,
      target: null,
      riskPercent: 1,
      tradesToday: 0,
    };
    const live = readMarket(market, plan, {
      params: rubric.params,
      conceptIds: [],
      conditions: null,
      hindsight: false,
    });
    // Before the take there is no take to read, and no confirmation.
    expect(live.take).toBeNull();
    expect(live.snapshot['shift.confirmed']).toBe(false);
    expect(live.snapshot['risk.plannedR']).toBeNull();
  });
});

describe('scanning', () => {
  it('draws the same markets from the same seed, every archetype and the chosen condition', () => {
    const draw = {
      conceptIds: ['silver-bullet', 'ict-2022-model'],
      count: 24,
      seed: 7,
      generatorVersion: '1.6.0',
      condition: null,
    };
    const cells = scanCells(draw);
    expect(cells).toHaveLength(24);
    expect(scanCells(draw)).toEqual(cells);
    expect(scanCells({ ...draw, seed: 8 })).not.toEqual(cells);
    expect(new Set(cells.map((cell) => cell.conceptId))).toEqual(new Set(draw.conceptIds));
    expect(new Set(cells.map((cell) => cell.archetype)).size).toBeGreaterThan(4);
    expect(scanCells({ ...draw, condition: 'trending' }).every((cell) => cell.condition === 'trending')).toBe(true);
    expect(scanCells({ ...draw, conceptIds: [] })).toEqual([]);
  });

  it('trades the playbook’s own plan on each market, the same way each time', () => {
    const definition = template('silver-bullet-fvg');
    const cells = scanCells({
      conceptIds: ['silver-bullet'],
      count: 6,
      seed: 3,
      generatorVersion: '1.6.0',
      condition: null,
    });
    const results = cells.map((cell) => {
      const { market } = marketOf(cell.conceptId, cell.archetype, cell.condition, cell.seed);
      return scanMarket(market, cell, definition, rubric.params);
    });
    const again = cells.map((cell) => {
      const { market } = marketOf(cell.conceptId, cell.archetype, cell.condition, cell.seed);
      return scanMarket(market, cell, definition, rubric.params);
    });
    expect(again).toEqual(results);
    for (const result of results) {
      if (isOccurrence(result)) {
        const { trade } = result;
        const long = trade.direction === 'long';
        expect(long ? trade.stop < trade.entry : trade.stop > trade.entry).toBe(true);
        expect(trade.targets.every((target) => (long ? target.price > trade.entry : target.price < trade.entry))).toBe(
          true,
        );
        expect(['win', 'loss', 'scratch', 'open']).toContain(trade.outcome);
        expect(result.session.length).toBeGreaterThan(0);
      } else {
        expect(['no-setup', 'no-entry', 'rules', 'invalidated', 'no-target']).toContain(result.reason);
        expect(result.detail.length).toBeGreaterThan(5);
      }
    }
    const summary = summarizeScan(results, { versionId: null, scannedAt: 1, generatorVersion: '1.6.0', seed: 3 });
    expect(summary.markets).toBe(6);
    expect(summary.stats.n).toBe(results.filter(isOccurrence).length);
    // The baseline trades every setup, rules or not.
    expect(summary.baseline.n).toBeGreaterThanOrEqual(summary.stats.n);
    expect(summary.setups).toBe(summary.baseline.n);
  });

  it('walks a trade conservatively: the stop first when one bar reaches both', () => {
    const { market } = scenarioSession('ict-2022-model');
    const index = market.startIndex + 30;
    const time = market.base.t[index]!;
    const high = market.base.h[index + 1]!;
    const low = market.base.l[index + 1]!;
    const entry = { price: (high + low) / 2, time, index, array: null, at: 'test' };
    // A stop and a target both inside the next bar's range.
    const trade = walkTrade(market, 'long', entry, low, [{ price: high, fraction: 1 }], []);
    expect(trade).toMatchObject({ exitReason: 'stop', outcome: 'loss' });
    expect(trade.rMultiple).toBeCloseTo(-1, 5);
  });

  it('sums a scan’s trades', () => {
    const trade = (rMultiple: number, outcome: 'win' | 'loss' | 'open') =>
      ({ rMultiple, outcome }) as Parameters<typeof scanStats>[0][number];
    const stats = scanStats([trade(2, 'win'), trade(-1, 'loss'), trade(0.5, 'open')]);
    expect(stats).toMatchObject({ n: 3, wins: 1, losses: 1, open: 1, totalR: 1.5, expectancyR: 0.5 });
    expect(stats.winRate?.rate).toBeCloseTo(0.5, 5);
  });
});

describe('the journal’s figures by version', () => {
  const definition = template('london-sweep-ny-reversal');
  function entry(
    kind: 'live' | 'sim' | 'idea',
    r: number | null,
    overrides: Partial<JournalEntryLike> = {},
  ): JournalEntryLike {
    const base = newEntryData({
      kind,
      instrument: 'EURUSD',
      at: Date.UTC(2026, 11, 15, 14, 30),
      currency: 'USD',
    });
    return {
      ...base,
      id: `entry-${Math.random()}`,
      status: r === null ? 'planned' : 'closed',
      closedAt: r === null ? null : base.openedAt + 3_600_000,
      plan: { ...base.plan, playbookVersionId: 'v1', checklist: { a: true, b: false }, plannedR: 2 },
      outcome: { ...base.outcome, rMultiple: r },
      ...overrides,
    };
  }

  it('reads what an entry records, and leaves the rest unknown', () => {
    const snapshot = journalSnapshot(entry('live', 1));
    expect(snapshot['trade.direction']).toBe('long');
    expect(snapshot['risk.plannedR']).toBe(2);
    expect(snapshot['take.meaningful']).toBeUndefined();
    expect(journalEvaluation(entry('live', 1), definition).verdict).not.toBe('pass');
    expect(statSourceOf(entry('idea', null))).toBeNull();
  });

  it('counts each source apart, with rates from ten trades', () => {
    const entries = [
      ...Array.from({ length: 12 }, (_, index) => entry('live', index % 3 === 0 ? -1 : 2)),
      entry('sim', 1),
      entry('idea', null),
      entry('live', 3, { plan: { ...entry('live', 3).plan, playbookVersionId: 'other' } }),
    ];
    const rows = versionStatsFromJournal('v1', entries, definition, 'UTC');
    expect(rows.map((row) => row.source)).toEqual(['live', 'sim']);
    const live = rows[0]!;
    expect(live.n).toBe(12);
    expect(live.winRate?.rate).toBeCloseTo(8 / 12, 5);
    expect(live.expectancyR).toBe(1);
    expect(live.checklist).toBe(50);
    expect(rows[1]).toMatchObject({ n: 1, winRate: null, expectancyR: 1 });
  });
});

describe('a playbook in the simulator', () => {
  const definition = template('silver-bullet-fvg');
  const ref = { playbookId: 'p1', versionId: 'v1', version: 1, name: 'Silver Bullet' };

  it('gates the entry on the checklist, unless placed against the plan', () => {
    expect(gateRefusal(definition, EMPTY_GATE)).toMatch(/^Tick the playbook’s checklist first \(0 of \d+\)/);
    const ticks = Object.fromEntries(definition.checklist.map((item) => [item.id, true]));
    expect(gateRefusal(definition, { ticks, override: false })).toBeNull();
    expect(gateRefusal(definition, { ticks: {}, override: true })).toBeNull();
  });

  it('records the check: the ticks, their share, and the rules read at the clock', () => {
    const { market, config } = scenarioSession('silver-bullet');
    const state = { now: market.base.t[market.endIndex]!, trades: [], marketIndex: 0 } as never;
    const plan = ticketPlan('buy', null, { ...(state as object), config, revealed: market.endIndex } as never, market);
    expect(plan).toMatchObject({ direction: 'long', stop: null, target: null, tradesToday: 0 });
    const evaluation = ticketEvaluation(definition, market, plan, rubric.params);
    expect(evaluation).not.toBeNull();
    const first = definition.checklist[0]!.id;
    const check = tradeCheck({ ref, definition, ticks: { [first]: true }, evaluation, at: 5 });
    expect(check).toMatchObject({ versionId: 'v1', at: 5, override: true });
    expect(check.checklist).toBe(Math.round(100 / definition.checklist.length));
    expect(Object.keys(check.ticks)).toHaveLength(definition.checklist.length);
    expect(followedPlan({ ...check, orderId: 'o1' })).toBe(false);
    expect(ticketEvaluation(definition, market, plan, null)).toBeNull();
  });

  it('finds a trade’s check through its first entry fill', () => {
    const check = { orderId: 'o1' } as PlaybookTradeCheck;
    const trade = { entries: [{ orderId: 'o1' }] };
    expect(checkOfTrade({ o1: check }, trade)).toBe(check);
    expect(checkOfTrade({ o1: check }, { entries: [] })).toBeNull();
    expect(checkOfTrade(undefined, trade)).toBeNull();
  });

  it('carries the version and the ticked checklist into the journal capture', () => {
    const trade = {
      id: 't1',
      positionId: 'p',
      market: 0,
      instrument: 'EURUSD',
      direction: 'long',
      entries: [{ id: 'f1', orderId: 'o1', role: 'entry', time: 1, price: 1.1, quantity: 1, fee: 0 }],
      exits: [{ id: 'f2', orderId: 'o2', role: 'take-profit', time: 2, price: 1.12, quantity: 1, fee: 0 }],
      openedAt: 1,
      closedAt: 2,
      quantity: 1,
      averageEntry: 1.1,
      averageExit: 1.12,
      initialStop: 1.09,
      finalStop: 1.09,
      targets: [1.12],
      grossPnl: 2000,
      fees: 0,
      netPnl: 2000,
      initialRiskAmount: 1000,
      riskPercent: 1,
      rMultiple: 2,
      maeR: -0.2,
      mfeR: 2,
      exitReason: 'take-profit',
      stopMoves: [],
      note: null,
    } as unknown as ClosedTrade;
    const data = entryFromSimulatorTrade({
      sessionId: 's1',
      sessionName: 'Session',
      trade,
      kind: 'sim',
      currency: 'USD',
      evaluation: null,
      context: {
        session: null,
        conditions: [],
        htfBias: null,
        drawOnLiquidity: null,
        classification: null,
        pdArray: null,
        timeframes: [],
        conceptIds: [],
        scenario: null,
      },
      playbook: { id: 'p1', versionId: 'v1', checklist: { a: true, b: false } },
      attachmentIds: [],
    });
    expect(data.plan).toMatchObject({ playbookVersionId: 'v1', checklist: { a: true, b: false } });
    expect(data.playbookId).toBe('p1');
  });

  describe('the session controller', () => {
    const { market, config } = scenarioSession('ict-2022-model', { config: { playbook: ref } });
    const loader: MarketLoader = { catalog: () => Promise.resolve(null), market: () => Promise.resolve(market) };
    const storage = memoryStorage();
    const controllers: SessionController[] = [];
    afterEach(() => {
      for (const controller of controllers.splice(0)) controller.dispose();
    });
    const start = async (sessionId: string) => {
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
      await controller.start();
      return controller;
    };
    const buy = (controller: SessionController): OrderIntent => {
      const view = controller.getView();
      const { bid } = currentQuote(view.state!, view.market!);
      const step = bid * 0.0015;
      return {
        side: 'buy',
        type: 'market',
        price: null,
        limitPrice: null,
        stopLoss: roundToTick(bid - step, market.instrument),
        targets: [{ price: roundToTick(bid + 2 * step, market.instrument), fraction: 1 }],
        sizing: { mode: 'risk-percent', riskPercent: 1 },
        tif: 'gtc',
        note: null,
      };
    };

    it('keeps each entry’s check with the session and finds it again after a reload', async () => {
      const id = await storage.create(config);
      const controller = await start(id);
      controller.skipHour();
      const check: Omit<PlaybookTradeCheck, 'orderId'> = {
        versionId: 'v1',
        at: 1,
        ticks: { a: true },
        checklist: 100,
        verdict: 'pass',
        failed: [],
        unknown: 0,
        override: false,
      };
      expect(controller.submit(buy(controller), check)).toBeNull();
      controller.stepBar();
      expect(controller.closePosition()).toBeNull();
      const trade = controller.getView().state!.trades[0]!;
      await controller.flush();
      const stored = (await storage.load(id))!;
      const kept = checkOfTrade(stored.record.result?.playbookChecks, trade);
      expect(kept).toMatchObject({ ...check, orderId: trade.entries[0]!.orderId });
      controller.dispose();

      // After a reload the next save still carries it.
      const again = await start(id);
      again.skipHour();
      await again.flush();
      expect(checkOfTrade((await storage.load(id))!.record.result?.playbookChecks, trade)).toEqual(kept);
    });
  });
});
