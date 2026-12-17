import { describe, expect, it } from 'vitest';
import { deriveEntry, newEntryData, samplesOf, type JournalEntryLike } from '@/engines/journal';
import {
  breakdown,
  calendarDays,
  MIN_SAMPLE,
  mistakeCosts,
  tradeAnalytics,
  tradeInsights,
  type TradeFacts,
  type TradeSample,
} from '@/engines/statistics';

const T = Date.UTC(2026, 10, 2, 14, 0);
const HOUR = 3_600_000;

let next = 0;
function sample(r: number, overrides: Partial<TradeSample> = {}, facts: Partial<TradeFacts> = {}): TradeSample {
  next++;
  return {
    id: `s${next}`,
    kind: 'live',
    openedAt: T + next * HOUR,
    closedAt: T + next * HOUR + 1_800_000,
    direction: 'long',
    rMultiple: r,
    netPnl: r * 100,
    win: r >= 0.05,
    dimensions: { session: 'London', instrument: 'EURUSD' },
    mistakes: [],
    processScore: null,
    facts: {
      inWindow: true,
      entryTiming: null,
      stopPlacement: null,
      stoppedOut: r <= -0.9,
      compliance: null,
      playbookVersionId: null,
      ...facts,
    },
    ...overrides,
  };
}

const repeat = <T>(count: number, make: (index: number) => T) =>
  Array.from({ length: count }, (_, index) => make(index));

describe('breakdowns', () => {
  it('shows counts without rates below the minimum sample, and counts a trade under each of its values', () => {
    const samples = [
      ...repeat(10, () => sample(1, { dimensions: { condition: ['trending', 'news'] } })),
      ...repeat(3, () => sample(-1, { dimensions: { condition: 'news' } })),
    ];
    const rows = breakdown(samples, 'condition', MIN_SAMPLE).rows;
    expect(rows.map((row) => [row.key, row.n])).toEqual([
      ['news', 13],
      ['trending', 10],
    ]);
    expect(rows[0]!.stats!.winRate.rate).toBeCloseTo(10 / 13);
    expect(breakdown(samples.slice(10), 'condition').rows[0]!.stats).toBeNull();
  });

  it('keeps weekdays and hours in their natural order with readable labels', () => {
    const rows = breakdown(
      [sample(1, { dimensions: { weekday: '5' } }), sample(1, { dimensions: { weekday: '1' } })],
      'weekday',
    ).rows;
    expect(rows.map((row) => row.label)).toEqual(['Monday', 'Friday']);
  });
});

describe('calendar and mistakes', () => {
  it('groups results by the local day they closed on', () => {
    const late = sample(2, { closedAt: Date.UTC(2026, 10, 2, 22, 30) });
    const early = sample(-1, { closedAt: Date.UTC(2026, 10, 2, 21, 0) });
    expect(calendarDays([late, early], 'UTC').map((day) => day.date)).toEqual(['2026-11-02']);
    const cairo = calendarDays([late, early], 'Africa/Cairo');
    expect(cairo.map((day) => [day.date, day.trades, day.netR, day.wins, day.losses])).toEqual([
      ['2026-11-02', 1, -1, 0, 1],
      ['2026-11-03', 1, 2, 1, 0],
    ]);
  });

  it('costs each mistake by the R of the trades it was tagged on, costliest first', () => {
    const costs = mistakeCosts([
      sample(-1, { mistakes: ['fomo', 'fomo'] }),
      sample(-0.5, { mistakes: ['fomo', 'oversized'] }),
      sample(2, { mistakes: ['oversized'] }),
    ]);
    expect(costs).toEqual([
      { tag: 'fomo', count: 2, costR: -1.5 },
      { tag: 'oversized', count: 2, costR: 1.5 },
    ]);
  });
});

describe('insights', () => {
  it('names a session leak when losses cluster outside the windows', () => {
    const samples = [
      ...repeat(20, () => sample(1)),
      ...repeat(4, () => sample(-1)),
      ...repeat(8, () => sample(-1, {}, { inWindow: false })),
    ];
    const leak = tradeInsights(samples).find((insight) => insight.kind === 'session-leak')!;
    expect(leak.verdict).toBe('problem');
    expect(leak.detail).toBe(
      '67% of your losses came outside your session windows, which hold 25% of your trades (−8.00 R there).',
    );
    expect(leak.filter.windows).toEqual(['outside']);
    expect(leak.figures.find((figure) => figure.label === 'Share of losses outside')).toMatchObject({
      value: 8 / 12,
      n: 12,
    });
  });

  it('holds back rates until both sides have the minimum sample', () => {
    const insights = tradeInsights(repeat(9, () => sample(-1)));
    expect(insights.map((insight) => insight.verdict)).toEqual([
      'insufficient',
      'insufficient',
      'insufficient',
      'insufficient',
    ]);
    const leak = insights[0]!;
    expect(leak.figures.find((figure) => figure.kind === 'percent')!.value).toBeNull();
    expect(leak.detail).toContain('you have 9 and 9');
  });

  it('compares early entries, stop placement and playbook compliance', () => {
    const samples = [
      ...repeat(10, () =>
        sample(-0.6, {}, { entryTiming: 'before-confirmation', stopPlacement: 'inside-sweep', stoppedOut: true }),
      ),
      ...repeat(10, (index) =>
        sample(
          index < 3 ? -1 : 1.5,
          {},
          { entryTiming: 'after-confirmation', stopPlacement: 'beyond-sweep', stoppedOut: index < 3 },
        ),
      ),
      ...repeat(10, () => sample(1, {}, { playbookVersionId: 'v1', compliance: 90 })),
      ...repeat(10, () => sample(0.5, {}, { playbookVersionId: 'v2', compliance: 60 })),
    ];
    const insights = tradeInsights(samples, {
      playbookVersions: [
        { id: 'v1', label: 'Silver Bullet v1' },
        { id: 'v2', label: 'Silver Bullet v2' },
      ],
    });
    const byKind = Object.fromEntries(insights.map((insight) => [insight.kind, insight]));
    expect(byKind['early-entry']).toMatchObject({
      verdict: 'problem',
      filter: { entryTimings: ['before-confirmation'] },
    });
    expect(byKind['early-entry']!.detail).toBe(
      'Trades entered before confirmation average −0.60 R, against +0.75 R after it: +1.35 R a trade.',
    );
    expect(byKind['stop-placement']).toMatchObject({ verdict: 'problem' });
    expect(byKind['stop-placement']!.detail).toContain('hit 100% of the time, against 30%');
    expect(byKind['playbook-drift']).toMatchObject({ verdict: 'problem', filter: { playbookVersionIds: ['v2'] } });
    expect(byKind['playbook-drift']!.detail).toBe(
      'Silver Bullet v2: 60% of its checklist met on average over 10 trades; Silver Bullet v1 averaged 90%.',
    );
  });
});

describe('analytics over a large journal', () => {
  it('computes everything for 5,000 entries quickly', () => {
    const conditions = ['trending', 'sideways', 'news', 'session-open'] as const;
    const entries: JournalEntryLike[] = repeat(5_000, (index) => {
      const opened = T + index * 7 * HOUR;
      const win = index % 3 !== 0;
      const data = newEntryData({ instrument: index % 2 ? 'EURUSD' : 'NAS100', currency: 'USD', at: opened });
      const price = index % 2 ? 1.08 : 21000;
      const risk = index % 2 ? 0.002 : 20;
      return {
        ...deriveEntry({
          ...data,
          direction: index % 4 < 2 ? 'long' : 'short',
          entries: [{ price, quantity: 1, time: opened }],
          exits: [
            {
              price: price + (index % 4 < 2 ? 1 : -1) * (win ? 2 * risk : -risk),
              quantity: 1,
              time: opened + 2 * HOUR,
            },
          ],
          stopLoss: price - (index % 4 < 2 ? 1 : -1) * risk,
          context: {
            ...data.context,
            conditions: [conditions[index % 4]!],
            entryTiming: index % 5 === 0 ? 'before-confirmation' : 'after-confirmation',
            stopPlacement: index % 7 === 0 ? 'inside-sweep' : 'beyond-sweep',
          },
          plan: { ...data.plan, playbookVersionId: `v${1 + (index % 3)}`, checklist: { a: true, b: index % 2 === 0 } },
          mistakes: index % 6 === 0 ? ['fomo'] : [],
        }),
        id: `e${index}`,
      };
    });
    const started = performance.now();
    const samples = samplesOf(entries, 'Africa/Cairo');
    const analytics = tradeAnalytics(samples, { timeZone: 'Africa/Cairo' });
    const elapsed = performance.now() - started;
    expect(samples).toHaveLength(5_000);
    expect(analytics.summary.n).toBe(5_000);
    expect(analytics.summary.winRate.rate).toBeCloseTo(2 / 3, 2);
    expect(analytics.breakdowns.find((item) => item.dimension === 'condition')!.rows).toHaveLength(4);
    expect(analytics.equity).toHaveLength(5_000);
    expect(analytics.insights).toHaveLength(4);
    console.info(`journal analytics: 5,000 entries in ${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(1_000);
  });
});
