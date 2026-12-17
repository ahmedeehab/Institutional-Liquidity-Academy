/**
 * Insights (Blueprint §15.4): four comparisons that find where a trader leaks R. Each shows its figures with their
 * samples and opens the journal filtered to the trades behind it. A comparison needs the minimum sample on both sides
 * before it compares rates; until then it says how many trades it has.
 */

import { formatR } from '../core/format';
import { outcomeOf } from './summary';
import type { Insight, InsightFigure, TradeSample } from './types';

export interface InsightOptions {
  minSample?: number;
  /** Playbook versions, oldest first, with their names ("Silver Bullet v3"). */
  playbookVersions?: readonly { id: string; label: string }[];
}

const MIN = 10;
/** A leak worth naming: ten percentage points, or a fifth of an R per trade. */
const SHARE_GAP = 0.1;
const R_GAP = 0.2;
/** Process compliance below this is drift whatever the trend; a fall of this many points is drift too. */
const COMPLIANCE_FLOOR = 70;
const DRIFT_POINTS = 10;

const pct = (value: number) => `${Math.round(value * 100)}%`;
const mean = (values: readonly number[]) =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
const count = (label: string, value: number): InsightFigure => ({ label, value, kind: 'count' });
const rate = (label: string, value: number | null, n: number): InsightFigure => ({ label, value, kind: 'percent', n });
const r = (label: string, value: number | null, n: number): InsightFigure => ({ label, value, kind: 'r', n });

function sessionLeak(samples: readonly TradeSample[], min: number): Insight {
  const known = samples.filter((sample) => sample.facts?.inWindow !== null && sample.facts?.inWindow !== undefined);
  const outside = known.filter((sample) => sample.facts!.inWindow === false);
  const losses = known.filter((sample) => outcomeOf(sample.rMultiple) === 'loss');
  const outsideLosses = losses.filter((sample) => sample.facts!.inWindow === false);
  const enough = known.length >= min && losses.length >= min;
  const shareOfTrades = known.length > 0 ? outside.length / known.length : 0;
  const shareOfLosses = losses.length > 0 ? outsideLosses.length / losses.length : 0;
  const outsideR = outside.reduce((sum, sample) => sum + sample.rMultiple, 0);
  const verdict = !enough
    ? 'insufficient'
    : outside.length > 0 && shareOfLosses - shareOfTrades >= SHARE_GAP && outsideR < 0
      ? 'problem'
      : 'ok';
  return {
    id: 'session-leak',
    kind: 'session-leak',
    verdict,
    title:
      verdict === 'problem'
        ? 'Losses cluster outside your session windows'
        : verdict === 'ok'
          ? 'No session leak'
          : 'Session leak: not enough trades yet',
    detail: !enough
      ? `Needs ${min} closed trades and ${min} losses to compare; you have ${known.length} and ${losses.length}.`
      : `${pct(shareOfLosses)} of your losses came outside your session windows, which hold ${pct(shareOfTrades)} of your trades (${formatR(outsideR)} there).`,
    figures: [
      count('Trades outside your windows', outside.length),
      rate('Share of trades outside', enough ? shareOfTrades : null, known.length),
      count('Losses outside your windows', outsideLosses.length),
      rate('Share of losses outside', enough ? shareOfLosses : null, losses.length),
      r('Net result outside', outside.length > 0 ? outsideR : null, outside.length),
    ],
    sampleSize: known.length,
    filter: emptyFilter({ windows: ['outside'] }),
  };
}

function earlyEntry(samples: readonly TradeSample[], min: number): Insight {
  const before = samples.filter((sample) => sample.facts?.entryTiming === 'before-confirmation');
  const after = samples.filter((sample) => sample.facts?.entryTiming === 'after-confirmation');
  const enough = before.length >= min && after.length >= min;
  const beforeR = mean(before.map((sample) => sample.rMultiple));
  const afterR = mean(after.map((sample) => sample.rMultiple));
  const gap = afterR - beforeR;
  const verdict = !enough ? 'insufficient' : gap >= R_GAP ? 'problem' : 'ok';
  return {
    id: 'early-entry',
    kind: 'early-entry',
    verdict,
    title:
      verdict === 'problem'
        ? 'Entering before confirmation costs you'
        : verdict === 'ok'
          ? 'Early entries are not costing you'
          : 'Early entry: not enough trades yet',
    detail: !enough
      ? `Needs ${min} trades on each side, entered before and after confirmation; you have ${before.length} and ${after.length}.`
      : `Trades entered before confirmation average ${formatR(beforeR)}, against ${formatR(afterR)} after it: ${formatR(gap)} a trade.`,
    figures: [
      count('Entered before confirmation', before.length),
      r('Average before confirmation', enough || before.length > 0 ? beforeR : null, before.length),
      count('Entered after confirmation', after.length),
      r('Average after confirmation', enough || after.length > 0 ? afterR : null, after.length),
      r('Difference a trade', enough ? gap : null, before.length + after.length),
    ],
    sampleSize: before.length + after.length,
    filter: emptyFilter({ entryTimings: ['before-confirmation'] }),
  };
}

function stopPlacement(samples: readonly TradeSample[], min: number): Insight {
  const inside = samples.filter((sample) => sample.facts?.stopPlacement === 'inside-sweep');
  const beyond = samples.filter((sample) => sample.facts?.stopPlacement === 'beyond-sweep');
  const enough = inside.length >= min && beyond.length >= min;
  const stopped = (group: readonly TradeSample[]) => group.filter((sample) => sample.facts?.stoppedOut).length;
  const insideRate = inside.length > 0 ? stopped(inside) / inside.length : 0;
  const beyondRate = beyond.length > 0 ? stopped(beyond) / beyond.length : 0;
  const verdict = !enough ? 'insufficient' : insideRate - beyondRate >= SHARE_GAP ? 'problem' : 'ok';
  return {
    id: 'stop-placement',
    kind: 'stop-placement',
    verdict,
    title:
      verdict === 'problem'
        ? 'Stops inside the sweep get taken'
        : verdict === 'ok'
          ? 'Stop placement holds up'
          : 'Stop placement: not enough trades yet',
    detail: !enough
      ? `Needs ${min} trades with stops inside the sweep and ${min} beyond it; you have ${inside.length} and ${beyond.length}.`
      : `Stops inside the sweep were hit ${pct(insideRate)} of the time, against ${pct(beyondRate)} for stops beyond its extreme.`,
    figures: [
      count('Stops inside the sweep', inside.length),
      rate('Stopped out, inside', enough ? insideRate : null, inside.length),
      count('Stops beyond the sweep', beyond.length),
      rate('Stopped out, beyond', enough ? beyondRate : null, beyond.length),
    ],
    sampleSize: inside.length + beyond.length,
    filter: emptyFilter({ stopPlacements: ['inside-sweep'] }),
  };
}

function playbookDrift(
  samples: readonly TradeSample[],
  min: number,
  versions: readonly { id: string; label: string }[],
): Insight {
  const groups = new Map<string, TradeSample[]>();
  for (const sample of samples) {
    const id = sample.facts?.playbookVersionId;
    if (!id || sample.facts?.compliance === null || sample.facts?.compliance === undefined) continue;
    const group = groups.get(id);
    if (group) group.push(sample);
    else groups.set(id, [sample]);
  }
  const order = new Map(versions.map((version, index) => [version.id, index] as const));
  const ids = [...groups.keys()].sort(
    (a, b) =>
      (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER) ||
      groups.get(a)![0]!.closedAt - groups.get(b)![0]!.closedAt,
  );
  const label = (id: string) => versions.find((version) => version.id === id)?.label ?? 'Playbook version';
  const compliance = (group: readonly TradeSample[]) => mean(group.map((sample) => sample.facts!.compliance!));
  const eligible = ids.filter((id) => groups.get(id)!.length >= min);
  const figures: InsightFigure[] = ids.map((id) => {
    const group = groups.get(id)!;
    return rate(`${label(id)}: compliance`, group.length >= min ? compliance(group) / 100 : null, group.length);
  });
  const total = ids.reduce((sum, id) => sum + groups.get(id)!.length, 0);
  if (eligible.length === 0)
    return {
      id: 'playbook-drift',
      kind: 'playbook-drift',
      verdict: 'insufficient',
      title: 'Playbook drift: not enough trades yet',
      detail:
        total === 0
          ? 'Link trades to a playbook version and fill in its checklist to see how closely you follow it.'
          : `Needs ${min} trades with a filled checklist on one playbook version; the most on one is ${Math.max(...ids.map((id) => groups.get(id)!.length))}.`,
      figures,
      sampleSize: total,
      filter: emptyFilter({ playbookVersionIds: ids.slice(-1) }),
    };

  const latestId = eligible[eligible.length - 1]!;
  const latest = groups.get(latestId)!;
  const latestCompliance = compliance(latest);
  let drop: number;
  let comparison: string;
  if (eligible.length > 1) {
    // The latest version against the one before it.
    const previousId = eligible[eligible.length - 2]!;
    const previous = compliance(groups.get(previousId)!);
    drop = previous - latestCompliance;
    comparison = `${label(previousId)} averaged ${Math.round(previous)}%`;
  } else {
    // One version: its earlier trades against its later ones.
    const ordered = [...latest].sort((a, b) => a.closedAt - b.closedAt);
    const half = Math.floor(ordered.length / 2);
    const earlier = compliance(ordered.slice(0, half));
    const later = compliance(ordered.slice(half));
    drop = earlier - later;
    comparison = `its first ${half} trades averaged ${Math.round(earlier)}%, the last ${ordered.length - half} ${Math.round(later)}%`;
    figures.push(rate('Earlier trades', earlier / 100, half), rate('Later trades', later / 100, ordered.length - half));
  }
  const verdict = drop >= DRIFT_POINTS || latestCompliance < COMPLIANCE_FLOOR ? 'problem' : 'ok';
  return {
    id: 'playbook-drift',
    kind: 'playbook-drift',
    verdict,
    title: verdict === 'problem' ? 'You are drifting from your playbook' : 'You are following your playbook',
    detail: `${label(latestId)}: ${Math.round(latestCompliance)}% of its checklist met on average over ${latest.length} trades; ${comparison}.`,
    figures,
    sampleSize: total,
    filter: emptyFilter({ playbookVersionIds: [latestId] }),
  };
}

function emptyFilter(extra: Partial<Insight['filter']>): Insight['filter'] {
  return {
    from: null,
    to: null,
    kinds: [],
    instruments: [],
    playbookIds: [],
    sessions: [],
    classifications: [],
    conditions: [],
    directions: [],
    tags: [],
    mistakes: [],
    text: null,
    ...extra,
  };
}

/** The four insights over samples already filtered, in the blueprint's order. */
export function tradeInsights(samples: readonly TradeSample[], options: InsightOptions = {}): Insight[] {
  const min = options.minSample ?? MIN;
  return [
    sessionLeak(samples, min),
    earlyEntry(samples, min),
    stopPlacement(samples, min),
    playbookDrift(samples, min, options.playbookVersions ?? []),
  ];
}
