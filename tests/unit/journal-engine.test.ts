import { describe, expect, it } from 'vitest';
import type { TradeEvaluation } from '@/engines/evaluation/types';
import type { ClosedTrade } from '@/engines/execution/types';
import { guessJournalColumns, parseJournalCsv, readNumber } from '@/engines/importers/journal';
import { readCsv } from '@/engines/importers/ohlcv';
import type { JournalCsvMapping } from '@/engines/importers/types';
import {
  buildTaxonomy,
  checkDuplicates,
  csvCell,
  dailyTemplate,
  deriveEntry,
  deriveFigures,
  duplicateEntryData,
  entriesToCsv,
  entriesToJson,
  entryFromIdea,
  entryFromImportedRow,
  entryFromSimulatorTrade,
  evaluationFacts,
  excursionsFromBars,
  existingKeys,
  formatHolding,
  isoInZone,
  isoWeekOf,
  makeCustomTag,
  matchesJournalFilter,
  newEntryData,
  normaliseSymbol,
  parseReviewOwnerId,
  periodFigures,
  reviewOwnerId,
  reviewTitle,
  samplesOf,
  sessionOfTime,
  shiftWeek,
  sortEntries,
  splitTags,
  weekDays,
  zonedParts,
  type JournalEntryData,
  type JournalEntryLike,
  type JournalExport,
} from '@/engines/journal';
import { emptyColumns } from '@/engines/scenario/bars';

const T = Date.UTC(2026, 11, 16, 14, 30); // Wednesday 16 December 2026, 09:30 in New York

function trade(overrides: Partial<JournalEntryData> = {}): JournalEntryData {
  return {
    ...newEntryData({ instrument: 'EURUSD', currency: 'USD', at: T }),
    entries: [{ price: 1.08, quantity: 1, time: T }],
    exits: [{ price: 1.084, quantity: 1, time: T + 90 * 60_000 }],
    stopLoss: 1.078,
    targets: [1.086],
    ...overrides,
  };
}

const like = (data: JournalEntryData, id: string): JournalEntryLike => ({ ...deriveEntry(data), id });

describe('derivations', () => {
  it('derives status, P&L from the point value, R from the stop, holding time and planned R', () => {
    const figures = deriveFigures(trade({ outcome: { ...trade().outcome, fees: 6 } }));
    expect(figures.status).toBe('closed');
    expect(figures.riskAmount).toBe(200);
    expect(figures.grossPnl).toBe(400);
    expect(figures.netPnl).toBe(394);
    expect(figures.rMultiple).toBe(1.97);
    expect(figures.holdingMs).toBe(90 * 60_000);
    expect(figures.plannedR).toBe(3);
    expect(formatHolding(figures.holdingMs)).toBe('1h 30m');
  });

  it('realises P&L on partial exits and leaves an open trade without a result', () => {
    const open = deriveFigures(trade({ exits: [{ price: 1.084, quantity: 0.5, time: T + 60_000 }] }));
    expect(open.status).toBe('open');
    expect(open.rMultiple).toBeNull();
    expect(open.closedAt).toBeNull();
    const scaled = deriveFigures(
      trade({
        exits: [
          { price: 1.084, quantity: 0.5, time: T + 60_000 },
          { price: 1.078, quantity: 0.5, time: T + 120_000 },
        ],
      }),
    );
    expect(scaled.status).toBe('closed');
    expect(scaled.grossPnl).toBe(100);
    expect(scaled.rMultiple).toBe(0.5);
    expect(deriveFigures(trade({ entries: [], exits: [] })).status).toBe('planned');
    expect(deriveFigures(trade({ status: 'cancelled' })).status).toBe('cancelled');
  });

  it('reads R off the prices for instruments without a point value, and pays fees from an entered risk', () => {
    const unknown = trade({
      instrument: 'BTCUSD',
      pointValue: null,
      entries: [{ price: 100, quantity: 2, time: T }],
      exits: [{ price: 104, quantity: 2, time: T + 1 }],
      stopLoss: 98,
      targets: [],
    });
    expect(deriveFigures(unknown).rMultiple).toBe(2);
    expect(deriveFigures(unknown).grossPnl).toBeNull();
    const withRisk = deriveFigures({ ...unknown, riskAmount: 50, outcome: { ...unknown.outcome, fees: 5 } });
    expect(withRisk.grossPnl).toBe(100);
    expect(withRisk.netPnl).toBe(95);
    expect(withRisk.rMultiple).toBe(1.9);
    // No stop: R from the entered risk and the point value.
    const noStop = deriveFigures(trade({ stopLoss: null, riskAmount: 100 }));
    expect(noStop.rMultiple).toBe(4);
    expect(deriveFigures(trade({ stopLoss: null })).rMultiple).toBeNull();
  });

  it('keeps derived fields and index mirrors in step on save', () => {
    const saved = deriveEntry(
      trade({
        context: { ...trade().context, triggerClassification: 'grab' },
        mistakes: ['fomo', 'fomo'],
        tags: ['a', 'a'],
      }),
    );
    expect(saved.classification).toBe('grab');
    expect(saved.mistakes).toEqual(['fomo']);
    expect(saved.tags).toEqual(['a']);
    expect(saved.outcome.rMultiple).toBe(2);
  });

  it('places sessions on the New York clock with daylight saving', () => {
    expect(sessionOfTime(T)).toBe('New York AM');
    // 07:30 in New York in July is 11:30 UTC; a fixed UTC−5 clock would put it at 06:30, between sessions.
    expect(sessionOfTime(Date.UTC(2026, 6, 15, 11, 30))).toBe('New York AM');
    expect(sessionOfTime(Date.UTC(2026, 11, 16, 8, 0))).toBe('London');
    expect(sessionOfTime(Date.UTC(2026, 11, 16, 1, 0))).toBe('Asia');
  });

  it('normalises platform symbols to the academy instruments', () => {
    expect(normaliseSymbol('eurusd.m')).toBe('EURUSD');
    expect(normaliseSymbol('EUR/USD')).toBe('EURUSD');
    expect(normaliseSymbol('US100.cash')).toBe('NAS100');
    expect(normaliseSymbol('GOLD')).toBe('XAUUSD');
    expect(normaliseSymbol(' btcusd ')).toBe('BTCUSD');
  });

  it('measures excursions from bars that cover the trade', () => {
    const bars = emptyColumns(4);
    const minute = 60_000;
    [
      [T - minute, 1.0805, 1.0795],
      [T, 1.0812, 1.079],
      [T + minute, 1.083, 1.0801],
      [T + 2 * minute, 1.0841, 1.082],
    ].forEach(([t, h, l], index) => {
      bars.t[index] = t!;
      bars.h[index] = h!;
      bars.l[index] = l!;
    });
    const result = excursionsFromBars(
      bars,
      { direction: 'long', entry: 1.08, stop: 1.078, openedAt: T + 10_000, closedAt: T + 2 * minute },
      minute,
    );
    expect(result).toEqual({ maeR: 0.5, mfeR: 2.05, bars: 3 });
    expect(
      excursionsFromBars(
        bars,
        { direction: 'long', entry: 1.08, stop: 1.078, openedAt: T + 10 * minute, closedAt: T + 11 * minute },
        minute,
      ),
    ).toBeNull();
  });
});

describe('taxonomy', () => {
  const taxonomy = buildTaxonomy(
    [{ id: 'silver-bullet', title: 'Silver Bullet' }],
    [
      { id: 'my-setup', category: 'setup', label: 'My setup' },
      { id: 'fomo', category: 'mistake', label: 'Clashes with a system id' },
    ],
  );

  it('offers library setups, shipped tags and custom tags with unique ids', () => {
    expect(taxonomy.byCategory.setup.map((tag) => tag.id)).toEqual(['silver-bullet', 'my-setup']);
    expect(taxonomy.byId.get('fomo')!.label).toBe('Fear of missing out');
    expect(taxonomy.byId.get('stop-inside-sweep')!.category).toBe('mistake');
    expect(splitTags(taxonomy, ['silver-bullet', 'smt-divergence', 'gone'])).toEqual({
      setups: ['silver-bullet'],
      confluences: ['smt-divergence'],
      other: ['gone'],
    });
  });

  it('makes custom tags with fresh ids and refuses duplicates', () => {
    const made = makeCustomTag(taxonomy, 'mistake', '  Fomo  entry ');
    expect(made).toEqual({ ok: true, tag: { id: 'fomo-entry', category: 'mistake', label: 'Fomo entry' } });
    const clash = makeCustomTag(taxonomy, 'confluence', 'My setup');
    expect(clash.ok && clash.tag.id).toBe('my-setup-2');
    expect(makeCustomTag(taxonomy, 'emotion', 'calm').ok).toBe(false);
    expect(makeCustomTag(taxonomy, 'emotion', ' ').ok).toBe(false);
  });
});

const MT5 = [
  'Time,Position,Symbol,Type,Volume,Price,S / L,T / P,Time,Price,Commission,Swap,Profit',
  '2026.12.14 10:02:11,5001,EURUSD.m,buy,1.00,1.08000,1.07800,1.08600,2026.12.14 12:15:40,1.08400,-7.00,0.00,400.00',
  '2026.12.14 15:40:00,5002,US100.cash,sell,2,21000.5,21050.5,0,2026.12.14 16:00:00,21020.5,0,-1.50,-40.00',
  '2026.12.15 09:00:00,,,balance,,,,,,,,,1000.00',
  '2026.12.15 11:00:00,5003,GBPUSD,hold,1,1.27,0,0,2026.12.15 12:00:00,1.271,0,0,100',
].join('\n');

describe('trade import', () => {
  const table = readCsv(MT5);
  const guess = guessJournalColumns(table);
  const mapping: JournalCsvMapping = {
    id: 'mt5',
    name: 'MetaTrader 5',
    columns: guess.columns,
    timeFormat: 'auto',
    timeZone: 'Europe/Athens',
    decimalSeparator: guess.decimalSeparator,
    directionValues: guess.directionValues,
    defaultKind: 'live',
    account: 'Demo 1',
    currency: 'USD',
  };

  it('guesses a MetaTrader report’s columns, with its second Time and Price as the close', () => {
    expect(table.header).toContain('Time (2)');
    expect(guess.columns).toMatchObject({
      openTime: 'Time',
      closeTime: 'Time (2)',
      entryPrice: 'Price',
      exitPrice: 'Price (2)',
      ticket: 'Position',
      stopLoss: 'S / L',
      takeProfit: 'T / P',
      quantity: 'Volume',
      direction: 'Type',
    });
    expect(guess.directionValues).toEqual({ long: ['buy'], short: ['sell'] });
    expect(guess.unknownDirections).toEqual(['hold']);
    expect(guess.timeFormat).toBe('ymd');
  });

  it('reads trades in the broker’s zone, skips balance lines and reports rows it cannot read', () => {
    const result = parseJournalCsv(table, mapping);
    expect(result.rows).toHaveLength(2);
    expect(result.skipped).toBe(1);
    expect(result.errorCount).toBe(1);
    expect(result.errors[0]?.row).toBe(5);
    expect(result.errors[0]?.message).toContain('hold');
    const [first, second] = result.rows;
    // 10:02:11 in Athens (UTC+2 in December) is 08:02:11 UTC.
    expect(first!.openTime).toBe(Date.UTC(2026, 11, 14, 8, 2, 11));
    expect(first).toMatchObject({ externalId: '5001', direction: 'long', fees: 7, profit: 400, stopLoss: 1.078 });
    expect(second).toMatchObject({ direction: 'short', takeProfit: null, fees: 1.5, quantity: 2 });
    expect(readNumber('(1,234.50)', '.')).toBe(-1234.5);
    expect(readNumber('1.234,50 €', ',')).toBe(1234.5);
    expect(readNumber('abc', '.')).toBeNull();
  });

  it('turns rows into entries whose P&L is the platform’s profit, and finds duplicates', () => {
    const { rows } = parseJournalCsv(table, mapping);
    const options = { mappingId: 'mt5', kind: 'live' as const, account: 'Demo 1', currency: 'USD' };
    const entry = entryFromImportedRow(rows[0]!, options);
    expect(entry.instrument).toBe('EURUSD');
    expect(entry.outcome.grossPnl).toBe(400);
    expect(entry.outcome.netPnl).toBe(393);
    expect(entry.outcome.rMultiple).toBe(1.97);
    expect(entry.source).toEqual({ type: 'import', mappingId: 'mt5', externalId: '5001', account: 'Demo 1' });
    const nas = entryFromImportedRow(rows[1]!, options);
    expect(nas.instrument).toBe('NAS100');
    expect(nas.pointValue).toBeCloseTo(1);
    // −40 lost and 1.50 swap paid on 100 at risk.
    expect(nas.outcome.netPnl).toBe(-41.5);
    expect(nas.outcome.rMultiple).toBe(-0.41);

    const keys = existingKeys([entry]);
    const checked = checkDuplicates([rows[0]!, rows[1]!, rows[1]!], keys, 'Demo 1');
    expect(checked.map((item) => item.verdict)).toEqual(['in-journal', 'new', 'repeated-in-file']);
    // The same trade on another account is not a duplicate.
    expect(checkDuplicates([{ ...rows[0]!, externalId: null }], keys, 'Live 2')[0]!.verdict).toBe('new');
  });
});

describe('capture', () => {
  const closed: ClosedTrade = {
    id: 'trade-1',
    positionId: 'position-1',
    market: 0,
    instrument: 'EURUSD',
    direction: 'short',
    entries: [
      {
        id: 'f1',
        orderId: 'o1',
        role: 'entry',
        time: T,
        price: 1.08,
        quantity: 0.5,
        side: 'sell',
        slippageTicks: 0,
        spreadTicks: 0,
        commission: 2,
      },
    ],
    exits: [
      {
        id: 'f2',
        orderId: 'o2',
        role: 'take-profit',
        time: T + 3_600_000,
        price: 1.076,
        quantity: 0.5,
        side: 'buy',
        slippageTicks: 0,
        spreadTicks: 0,
        commission: 2,
      },
    ],
    openedAt: T,
    closedAt: T + 3_600_000,
    quantity: 0.5,
    averageEntry: 1.08,
    averageExit: 1.076,
    initialStop: 1.082,
    finalStop: 1.082,
    targets: [1.076],
    grossPnl: 200,
    fees: 4,
    netPnl: 196,
    initialRiskAmount: 100,
    riskPercent: 1,
    rMultiple: 1.96,
    maeR: 0.3,
    mfeR: 2.1,
    exitReason: 'take-profit',
    stopMoves: [],
    note: 'Took the NY AM sweep.',
  };
  const evaluation = {
    tradeId: 'trade-1',
    market: 0,
    process: {
      total: 82,
      basis: 'ground-truth',
      checks: [
        { component: 'timing', result: 'partial', score: 0.5, weight: 1, reason: '', annotationIds: [], ruleRefs: [] },
        { component: 'stop-logic', result: 'pass', score: 1, weight: 1, reason: '', annotationIds: [], ruleRefs: [] },
      ],
    },
    rMultiple: 1.96,
    plannedR: 2,
    win: true,
    quadrant: 'good-process-win',
    mistakes: ['entered-before-confirmation'],
    keyMoments: [],
    conceptIds: ['silver-bullet'],
  } as unknown as TradeEvaluation;

  it('reads entry timing and stop placement off the evaluation', () => {
    expect(evaluationFacts(evaluation)).toEqual({ entryTiming: 'before-confirmation', stopPlacement: 'beyond-sweep' });
    expect(evaluationFacts({ ...evaluation, process: { ...evaluation.process, checks: [] } })).toEqual({
      entryTiming: null,
      stopPlacement: null,
    });
  });

  it('captures a simulator trade with its context, process score and the same result', () => {
    const entry = entryFromSimulatorTrade({
      sessionId: 'session-1',
      sessionName: 'Morning practice',
      trade: closed,
      kind: 'sim',
      currency: 'USD',
      evaluation,
      context: {
        session: 'New York AM',
        conditions: ['session-open'],
        htfBias: 'bearish',
        drawOnLiquidity: 'the Asian session low',
        classification: 'sweep',
        pdArray: 'fvg',
        timeframes: ['M5', 'H1'],
        conceptIds: ['engineered-buy-side-liquidity'],
        scenario: null,
      },
      playbook: null,
      attachmentIds: ['snap-1'],
    });
    expect(entry).toMatchObject({
      kind: 'sim',
      status: 'closed',
      direction: 'short',
      stopLoss: 1.082,
      riskAmount: 100,
      classification: 'sweep',
      mistakes: ['entered-before-confirmation'],
      attachmentIds: ['snap-1'],
      source: { type: 'simulator', simSessionId: 'session-1', tradeId: 'trade-1', processScore: 82 },
    });
    expect(entry.outcome).toMatchObject({
      grossPnl: 200,
      netPnl: 196,
      rMultiple: 1.96,
      maeR: 0.3,
      mfeR: 2.1,
      exitReason: 'take-profit',
    });
    expect(entry.context).toMatchObject({
      entryTiming: 'before-confirmation',
      stopPlacement: 'beyond-sweep',
      pdArray: 'fvg',
    });
    expect(entry.conceptIds).toEqual(['engineered-buy-side-liquidity', 'silver-bullet']);
    expect(entry.notes).toContain('Process score 82/100');
  });

  it('captures a chart idea as a planned entry with planned R', () => {
    const idea = entryFromIdea({
      instrument: 'XAUUSD',
      direction: 'long',
      at: T,
      currency: 'USD',
      context: {
        session: null,
        conditions: [],
        htfBias: 'bullish',
        drawOnLiquidity: null,
        classification: 'reclaim',
        pdArray: null,
        timeframes: [],
        conceptIds: [],
        scenario: null,
      },
      levels: { entry: 2000, stop: 1990, target: 2030 },
      note: '',
      attachmentIds: [],
    });
    expect(idea).toMatchObject({ kind: 'idea', status: 'planned', stopLoss: 1990, targets: [2030] });
    expect(idea.plan.plannedR).toBe(3);
  });

  it('duplicates an entry’s plan without its result', () => {
    const copy = duplicateEntryData(deriveEntry(trade({ mistakes: ['fomo'] })), T + 1);
    expect(copy).toMatchObject({
      status: 'planned',
      entries: [],
      exits: [],
      mistakes: [],
      openedAt: T + 1,
      stopLoss: 1.078,
    });
    expect(copy.outcome.rMultiple).toBeNull();
  });
});

describe('samples and filters', () => {
  const entries = [
    like(trade({ context: { ...trade().context, conditions: ['trending', 'news'] }, mistakes: ['fomo'] }), 'a'),
    like(
      trade({
        direction: 'short',
        entries: [{ price: 1.08, quantity: 1, time: Date.UTC(2026, 11, 16, 2, 0) }],
        exits: [{ price: 1.082, quantity: 1, time: Date.UTC(2026, 11, 16, 3, 0) }],
        stopLoss: 1.082,
        notes: 'Asia range raid',
      }),
      'b',
    ),
    like(trade({ exits: [] }), 'c'),
  ];

  it('makes samples of closed trades only, with local weekday and hour and every condition', () => {
    const samples = samplesOf(entries, 'Africa/Cairo');
    expect(samples.map((sample) => sample.id)).toEqual(['b', 'a']);
    const a = samples.find((sample) => sample.id === 'a')!;
    // 14:30 UTC is 16:30 in Cairo (UTC+2).
    expect(a.dimensions).toMatchObject({
      weekday: '3',
      hour: '16',
      session: 'New York AM',
      condition: ['trending', 'news'],
    });
    expect(a.facts).toMatchObject({ inWindow: true, stoppedOut: false });
    const b = samples.find((sample) => sample.id === 'b')!;
    expect(b.facts).toMatchObject({ inWindow: false, stoppedOut: true });
    expect(zonedParts(Date.UTC(2026, 11, 13, 23, 30), 'Africa/Cairo')).toEqual({
      date: '2026-12-14',
      weekday: 1,
      hour: 1,
    });
  });

  it('filters by window, outcome, status, text and tags', () => {
    const ids = (filter: Parameters<typeof matchesJournalFilter>[1]) =>
      entries.filter((entry) => matchesJournalFilter(entry, filter)).map((entry) => entry.id);
    expect(ids({ windows: ['outside'] })).toEqual(['b']);
    expect(ids({ outcomes: ['loss'] })).toEqual(['b']);
    expect(ids({ statuses: ['open'] })).toEqual(['c']);
    expect(ids({ text: 'asia RAID' })).toEqual(['b']);
    expect(ids({ mistakes: ['fomo'] })).toEqual(['a']);
    expect(ids({ conditions: ['news'] })).toEqual(['a']);
    expect(ids({ sessions: ['Asia'] })).toEqual(['b']);
    expect(sortEntries(entries, 'best-r').map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    expect(sortEntries(entries, 'oldest').map((entry) => entry.id)[0]).toBe('b');
  });
});

describe('reviews', () => {
  it('keys days and ISO weeks', () => {
    expect(isoWeekOf('2026-12-16')).toBe('2026-W51');
    expect(isoWeekOf('2027-01-01')).toBe('2026-W53');
    expect(isoWeekOf('2026-01-01')).toBe('2026-W01');
    expect(weekDays('2026-W51')).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(weekDays('2025-W53')).toEqual([]);
    expect(shiftWeek('2026-W53', 1)).toBe('2027-W01');
    expect(reviewOwnerId({ period: 'week', value: '2026-W51' })).toBe('week:2026-W51');
    expect(parseReviewOwnerId('day:2026-12-16')).toEqual({ period: 'day', value: '2026-12-16' });
    expect(parseReviewOwnerId('day:2026-13-01')).toBeNull();
    expect(reviewTitle({ period: 'week', value: '2026-W51' }, 'en-GB')).toBe('Week 51 · 14–20 December 2026');
  });

  it('opens a daily review with the day’s figures and the liquidity questions', () => {
    const entries = [like(trade({ mistakes: ['fomo'] }), 'a')];
    const text = dailyTemplate(periodFigures(entries, samplesOf(entries, 'UTC')), (id) =>
      id === 'fomo' ? 'FOMO' : id,
    );
    expect(text).toContain('Which pool was targeted?');
    expect(text).toContain('Was it engineered?');
    expect(text).toContain('Where was the trap?');
    expect(text).toContain('FOMO ×1');
    expect(text).toContain('+2.00 R');
  });
});

describe('exports', () => {
  it('defuses formula-like text and quotes delimiters', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-moved stop')).toBe("'-moved stop");
    expect(csvCell(-1.5)).toBe('-1.5');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell(null)).toBe('');
  });

  it('writes one CSV row per entry and a versioned JSON document', () => {
    const entries = [like(trade(), 'a'), like(trade({ exits: [] }), 'b')];
    const csv = entriesToCsv(entries, { timeZone: 'Africa/Cairo' });
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]!.split(',')).toContain('r_multiple');
    expect(lines[1]).toContain('2026-12-16T16:30:00+02:00');
    const json = JSON.parse(entriesToJson(entries, { timeZone: 'UTC', exportedAt: T })) as JournalExport;
    expect(json).toMatchObject({ format: 'ila-journal', version: 1, timeZone: 'UTC' });
    expect(json.entries).toHaveLength(2);
    expect(isoInZone(Date.UTC(2026, 6, 1, 12), 'America/New_York')).toBe('2026-07-01T08:00:00-04:00');
  });
});
