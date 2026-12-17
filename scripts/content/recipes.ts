/**
 * The compact recipe format (content/README.md, "Recipes") expanded into a full ScenarioRecipe.
 * Used by the content compiler, and by tests and probes that need a recipe without the whole library.
 */

import type { LiquidityClass, TimeframeId } from '../../src/engines/core';
import type { EngineeredEventSpec } from '../../src/engines/scenario';
import { DEFAULT_SESSION_PROFILE } from '../../src/engines/scenario/session-clock';

type Raw = Record<string, unknown>;
type Report = (file: string, path: string, message: string) => void;
const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);
const asString = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const asRange = (value: unknown, fallback: [number, number]): [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number')
    ? [value[0]!, value[1]!]
    : fallback;

export const PENETRATION: Record<LiquidityClass, [number, number]> = {
  sweep: [0.15, 0.6],
  grab: [0.05, 0.25],
  reclaim: [0.3, 0.7],
  breakout: [0.5, 1],
  hybrid: [0.3, 0.8],
};
const CLOSES_BEYOND: Record<LiquidityClass, [number, number]> = {
  sweep: [0, 0],
  grab: [0, 0],
  reclaim: [1, 3],
  breakout: [1, 3],
  hybrid: [1, 2],
};

function anchorFrom(raw: Raw, previous: string | null, timeframe: TimeframeId): EngineeredEventSpec['anchor'] {
  const session = asString(raw.session);
  if (session) {
    const [id, offset] = session.split('+');
    return { type: 'session', sessionId: id!, offsetMinutes: Number(offset ?? 0), dayOffset: Number(raw.day ?? 0) };
  }
  const clock = asString(raw.clock);
  if (clock) {
    const [hour, minute] = clock.split(':').map(Number);
    return { type: 'clock', time: { hour: hour ?? 0, minute: minute ?? 0 }, dayOffset: Number(raw.day ?? 0) };
  }
  if (previous === null) return { type: 'focus-bar', index: 0 };
  return { type: 'after-event', eventId: previous, bars: Number(raw.wait ?? 0), timeframe };
}

function targetFrom(
  value: unknown,
  ids: Set<string>,
  timeframe: TimeframeId,
  which: 'nearest' | 'oldest' | 'strongest',
) {
  const text = asString(value);
  if (text === 'fresh-high') return { type: 'fresh' as const, side: 'buy-side' as const };
  if (text === 'fresh-low') return { type: 'fresh' as const, side: 'sell-side' as const };
  const base = text.split('.')[0] ?? '';
  if (ids.has(base)) return { type: 'event-output' as const, eventId: text };
  return { type: 'pool' as const, poolType: text as never, timeframe, which };
}

/** `news: { clock: "08:30", title: US CPI, jump: 2.5, whipsaw: true }`: a scheduled release the recipe always has. */
function newsFrom(value: unknown) {
  if (!isRecord(value)) return [];
  const [hour, minute] = asString(value.clock, '08:30').split(':').map(Number);
  return [
    {
      id: asString(value.id, 'recipe-news'),
      anchor: { type: 'clock', time: { hour: hour ?? 8, minute: minute ?? 30 }, dayOffset: Number(value.day ?? 0) },
      title: asString(value.title, 'US CPI'),
      impact: 'high',
      jumpAtr: Number(value.jump ?? 2.5),
      whipsaw: value.whipsaw !== false,
      spreadMultiplier: Number(value.spread ?? 3),
      volatilityHalfLifeBars: Number(value.halfLife ?? 20),
    },
  ];
}

/** Expands the compact recipe format (content/README.md) into a full ScenarioRecipe. */
export function expandRecipe(raw: Raw, id: string, file: string, report: Report): unknown {
  const events: EngineeredEventSpec[] = [];
  const ids = new Set<string>();
  let previous: string | null = null;
  for (const [index, entry] of (Array.isArray(raw.events) ? raw.events : []).entries()) {
    if (!isRecord(entry)) continue;
    const [kind, body] = Object.entries(entry)[0] ?? [];
    if (!kind || !isRecord(body)) {
      report(file, `events.${index}`, 'each event is `kind: { ... }`');
      continue;
    }
    const tf = asString(body.tf, 'M15') as TimeframeId;
    const eventId = asString(body.id, `${kind}-${index + 1}`);
    const base = {
      id: eventId,
      anchor: anchorFrom(body, previous, tf),
      timeframe: tf,
      label: typeof body.label === 'string' ? body.label : null,
    };
    let event: EngineeredEventSpec | null = null;
    switch (kind) {
      case 'build':
        event = {
          ...base,
          type: 'build-liquidity',
          pattern: body.pattern as never,
          side: body.side as never,
          tier: (body.tier ?? 'internal') as never,
          zone: (body.zone ?? null) as never,
          touches: Number(body.touches ?? 3),
          toleranceAtr: Number(body.tolerance ?? 0.1),
          durationBars: Number(body.bars ?? 40),
          inducement: body.idm === true,
          offsetAtr: Array.isArray(body.offset) ? asRange(body.offset, [0.8, 1.5]) : null,
          frontOf: (body.front ?? null) as never,
        };
        break;
      case 'take': {
        const hybrid = Array.isArray(body.hybrid) ? (body.hybrid as string[]) : null;
        const resolution = (hybrid ? 'hybrid' : asString(body.resolution, 'sweep')) as LiquidityClass;
        event = {
          ...base,
          type: 'take-liquidity',
          target: targetFrom(body.target, ids, tf, 'nearest'),
          resolution,
          hybridSequence: hybrid as never,
          penetrationAtr: asRange(body.penetration, PENETRATION[resolution]),
          closesBeyond: asRange(body.closes, CLOSES_BEYOND[resolution]),
          resolveWithinBars: Number(body.within ?? 3),
          candle: (body.candle ?? null) as never,
          rejectionBlock: body.block === 'rejection',
          imbalance: body.imbalance === true,
          poi: (body.poi ?? null) as never,
        };
        break;
      }
      case 'displace':
        event = {
          ...base,
          type: 'displacement',
          direction: body.direction as never,
          strengthAtr: Number(body.strength ?? 2.4),
          candles: Number(body.candles ?? 3),
          leaveFvg: body.fvg !== false,
          breakStructure: (body.break ?? 'internal') as never,
          volumeImbalance: body.vi === true,
        };
        break;
      case 'retrace':
        event = {
          ...base,
          type: 'retrace',
          into: (body.into ?? 'fvg') as never,
          depth: Number(body.depth ?? 0.5),
          respect: body.respect !== false,
          propulsion: body.propulsion === true,
          decoy: body.decoy === true,
          overlap: (body.overlap ?? null) as never,
          entryAt: (body.entry ?? null) as never,
          pick: (body.pick ?? null) as never,
        };
        break;
      case 'deliver':
        event = {
          ...base,
          type: 'deliver',
          target: targetFrom(body.target, ids, tf, (body.which ?? 'strongest') as never),
          bars: Number(body.bars ?? 24),
          efficiency: Number(body.efficiency ?? 0.7),
        };
        break;
      case 'induce':
        event = {
          ...base,
          type: 'inducement',
          count: Number(body.count ?? 2),
          side: body.side as never,
          nearArray: (body.near ?? null) as never,
        };
        break;
      case 'consolidate':
        event = { ...base, type: 'consolidate', bars: Number(body.bars ?? 24), heightAtr: Number(body.height ?? 1.5) };
        break;
      case 'smt':
        event = {
          ...base,
          type: 'smt-divergence',
          extreme: (body.extreme ?? 'high') as never,
          leader: (body.leader ?? 'primary') as never,
        };
        break;
      case 'gap':
        event = {
          ...base,
          // The daily reopen (18:00 New York) unless the recipe anchors it elsewhere.
          anchor:
            body.session || body.clock
              ? base.anchor
              : { type: 'clock', time: { hour: 18, minute: 0 }, dayOffset: Number(body.day ?? 0) },
          type: 'opening-gap',
          direction: (body.direction ?? 'up') as never,
          sizeAtr: Number(body.size ?? 0.6),
        };
        break;
      default:
        report(file, `events.${index}`, `unknown event kind "${kind}"`);
    }
    if (event) {
      events.push(event);
      ids.add(eventId);
      previous = eventId;
    }
  }
  const focus = events.find((event) => event.type === 'take-liquidity')?.timeframe ?? 'M15';
  if (raw.htf !== undefined && raw.htf !== 'with' && raw.htf !== 'against')
    report(file, 'htf', '`htf` is `with` or `against` (the daily trend against the setup direction)');
  return {
    id,
    title: asString(raw.title, id),
    version: Number(raw.version ?? 1),
    description: typeof raw.description === 'string' ? raw.description : null,
    conceptIds: Array.isArray(raw.concepts) ? raw.concepts : [id],
    orientation: raw.orientation ?? 'follow-condition',
    instrumentProfile: asString(raw.instrument, 'fx-major'),
    horizon: { contextTimeframe: 'H4', contextBars: 120, focusTimeframe: focus, focusBars: 400, focusPlacement: 'end' },
    regimeScript: [{ regime: 'range', timeframe: 'H1', bars: 48, driftAtrPerBar: null, volatilityMultiplier: null }],
    sessionProfileId: DEFAULT_SESSION_PROFILE.id,
    events,
    news: newsFrom(raw.news),
    correlated: raw.correlated === true ? { symbol: 'auto', correlation: 0.85, volatilityRatio: 1 } : null,
    constraints: [],
    labels: ['pool', 'pd-array', 'structure', 'event', 'session', 'model', 'pattern', 'path', 'note'],
    structure: raw.structure === true,
    htf: raw.htf === 'with' || raw.htf === 'against' ? raw.htf : null,
  };
}
