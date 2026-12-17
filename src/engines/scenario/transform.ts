/**
 * Recipe resolution: base recipe + condition overlay + archetype modifier → the event list the
 * realizer draws (Blueprint §8, "one example cell = base recipe + overlay + modifier + seed").
 */

import type { LiquidityPoolType, LiquiditySide, MarketCondition, PdZone, Prng, TimeframeId } from '../core';
import type { ContextPlan } from './realize';
import type {
  ArchetypeModifier,
  EngineeredEventSpec,
  LiquidityTargetRef,
  NewsEventSpec,
  ScenarioRecipe,
  TakeLiquidityEvent,
  ConditionOverlay,
} from './recipe';

export interface ResolvedScenario {
  events: EngineeredEventSpec[];
  news: NewsEventSpec[];
  mainTakeId: string | null;
  mainTimeframe: TimeframeId;
  setupDirection: 'bullish' | 'bearish';
  mirrored: boolean;
  context: ContextPlan;
  modifier: ArchetypeModifier;
  volatilityMultiplier: number;
  garch: { alpha: number; beta: number };
  correlation: { correlation: number; injectDivergence: boolean } | null;
}

export const NEUTRAL_MODIFIER: ArchetypeModifier = {
  archetype: 'clean',
  noise: { wickMultiplier: 1, bodyJitterAtr: 0.02 },
  extraInducements: 0,
  extraLiquidityTargets: 0,
  failConfirmation: false,
  trapOppositeSide: false,
  overlappingZones: false,
  timeframeDepth: 1,
};

const TIMEFRAME_LADDER: TimeframeId[] = ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'];

export function higherTimeframe(timeframe: TimeframeId, steps = 1): TimeframeId {
  const index = TIMEFRAME_LADDER.indexOf(timeframe);
  if (index < 0) return timeframe;
  return TIMEFRAME_LADDER[Math.min(TIMEFRAME_LADDER.length - 2, index + steps)]!;
}

// ---- Mirroring --------------------------------------------------------------------------------------------

const POOL_MIRROR: Partial<Record<LiquidityPoolType, LiquidityPoolType>> = {
  'swing-high': 'swing-low',
  'swing-low': 'swing-high',
  'equal-highs': 'equal-lows',
  'equal-lows': 'equal-highs',
  'double-top': 'double-bottom',
  'double-bottom': 'double-top',
  'session-high': 'session-low',
  'session-low': 'session-high',
  'previous-day-high': 'previous-day-low',
  'previous-day-low': 'previous-day-high',
  'previous-week-high': 'previous-week-low',
  'previous-week-low': 'previous-week-high',
  'previous-month-high': 'previous-month-low',
  'previous-month-low': 'previous-month-high',
  'range-high': 'range-low',
  'range-low': 'range-high',
  'opening-range-high': 'opening-range-low',
  'opening-range-low': 'opening-range-high',
  'channel-upper': 'channel-lower',
  'channel-lower': 'channel-upper',
  'candle-high': 'candle-low',
  'candle-low': 'candle-high',
};

const PART_MIRROR: Record<string, string> = { high: 'low', low: 'high', upper: 'lower', lower: 'upper' };

const flipSide = (side: LiquiditySide): LiquiditySide => (side === 'buy-side' ? 'sell-side' : 'buy-side');
const flipZone = (zone: PdZone | null): PdZone | null =>
  zone === 'premium' ? 'discount' : zone === 'discount' ? 'premium' : zone;

function flipTarget(target: LiquidityTargetRef): LiquidityTargetRef {
  if (target.type === 'event-output') {
    const [id, part] = target.eventId.split('.');
    const mirrored = part ? PART_MIRROR[part] : undefined;
    return mirrored ? { type: 'event-output', eventId: `${id}.${mirrored}` } : target;
  }
  if (target.type === 'pool') return { ...target, poolType: POOL_MIRROR[target.poolType] ?? target.poolType };
  if (target.type === 'fresh') return { ...target, side: flipSide(target.side) };
  return target;
}

const WORD_SWAPS: [string, string][] = [
  ['highs', 'lows'],
  ['high', 'low'],
  ['higher', 'lower'],
  ['upper', 'lower'],
  ['buy-side', 'sell-side'],
  ['premium', 'discount'],
  ['top', 'bottom'],
  ['tops', 'bottoms'],
  ['bullish', 'bearish'],
  ['bull', 'bear'],
  ['rising', 'falling'],
  ['ascending', 'descending'],
  ['above', 'below'],
  ['rally', 'decline'],
  ['rallies', 'declines'],
  ['up', 'down'],
  ['buyers', 'sellers'],
  ['longs', 'shorts'],
];

/** Swaps directional words in a label so mirrored recipes still read correctly. */
export function mirrorLabel(label: string | null): string | null {
  if (label === null) return null;
  return label.replace(/[a-z-]+/gi, (word: string, offset: number, whole: string) => {
    const lower = word.toLowerCase();
    // "higher timeframe" names a chart, not a direction.
    if (/^\s+timeframe/i.test(whole.slice(offset + word.length))) return word;
    for (const [a, b] of WORD_SWAPS) {
      const swapped = lower === a ? b : lower === b ? a : null;
      const capitalised = word.startsWith(word.charAt(0).toUpperCase());
      if (swapped) return capitalised ? swapped.charAt(0).toUpperCase() + swapped.slice(1) : swapped;
    }
    return word;
  });
}

/** Turns a bearish recipe into its bullish mirror (and back): sides, patterns, zones and directions swap. */
export function mirrorEvents(events: EngineeredEventSpec[]): EngineeredEventSpec[] {
  return events.map((original): EngineeredEventSpec => {
    const event = { ...original, label: mirrorLabel(original.label) };
    switch (event.type) {
      case 'build-liquidity': {
        const pattern =
          event.pattern === 'equal-highs'
            ? 'equal-lows'
            : event.pattern === 'equal-lows'
              ? 'equal-highs'
              : event.pattern === 'double-top'
                ? 'double-bottom'
                : event.pattern === 'double-bottom'
                  ? 'double-top'
                  : event.pattern === 'swing-high'
                    ? 'swing-low'
                    : event.pattern === 'swing-low'
                      ? 'swing-high'
                      : event.pattern;
        return { ...event, pattern, side: flipSide(event.side), zone: flipZone(event.zone) };
      }
      case 'take-liquidity':
        return { ...event, target: flipTarget(event.target) };
      case 'deliver':
        return { ...event, target: flipTarget(event.target) };
      case 'displacement':
        return { ...event, direction: event.direction === 'up' ? 'down' : 'up' };
      case 'inducement':
        return { ...event, side: flipSide(event.side) };
      case 'smt-divergence':
        return { ...event, extreme: event.extreme === 'high' ? 'low' : 'high' };
      case 'opening-gap':
        return { ...event, direction: event.direction === 'up' ? 'down' : 'up' };
      default:
        return event;
    }
  });
}

// ---- Direction ---------------------------------------------------------------------------------------------

/** Side of the pool a take event targets, when it can be known from the recipe alone. */
export function targetSide(events: EngineeredEventSpec[], target: LiquidityTargetRef): LiquiditySide | null {
  if (target.type === 'event-output') {
    const [id, part] = target.eventId.split('.');
    if (part === 'high' || part === 'upper') return 'buy-side';
    if (part === 'low' || part === 'lower') return 'sell-side';
    const source = events.find((event) => event.id === id);
    // A neckline sits on the other side of the pattern from the liquidity it was built around.
    if (part === 'neckline' && source?.type === 'build-liquidity') return flipSide(source.side);
    if (source?.type === 'build-liquidity' || source?.type === 'inducement') return source.side;
    return null;
  }
  if (target.type === 'fresh') return target.side;
  if (target.type === 'pool') {
    const type = target.poolType;
    if (type.endsWith('high') || type === 'equal-highs' || type === 'double-top' || type === 'channel-upper')
      return 'buy-side';
    if (type.endsWith('low') || type === 'equal-lows' || type === 'double-bottom' || type === 'channel-lower')
      return 'sell-side';
  }
  return null;
}

/** The take a recipe is about: the last take before the first displacement, else the first take. */
export function mainTake(events: EngineeredEventSpec[]): TakeLiquidityEvent | null {
  const firstDisplacement = events.findIndex((event) => event.type === 'displacement');
  const takes = events
    .map((event, index) => ({ event, index }))
    .filter((entry): entry is { event: TakeLiquidityEvent; index: number } => entry.event.type === 'take-liquidity');
  const before = takes.filter((entry) => firstDisplacement < 0 || entry.index < firstDisplacement);
  return (before[before.length - 1] ?? takes[0])?.event ?? null;
}

/** The direction price should go after the main take, read from the recipe. */
export function recipeDirection(events: EngineeredEventSpec[]): 'bullish' | 'bearish' {
  const take = mainTake(events);
  if (take) {
    const side = targetSide(events, take.target);
    if (side) {
      const sequence = take.resolution === 'hybrid' ? (take.hybridSequence ?? []) : [take.resolution];
      const continues = sequence[sequence.length - 1] === 'breakout' && sequence[0] !== 'sweep';
      const up = side === 'buy-side' ? continues : !continues;
      return up ? 'bullish' : 'bearish';
    }
  }
  const displacement = events.find((event) => event.type === 'displacement');
  if (displacement?.type === 'displacement') return displacement.direction === 'up' ? 'bullish' : 'bearish';
  return 'bearish';
}

// ---- Resolution ---------------------------------------------------------------------------------------------

function dominantRegime(overlay: ConditionOverlay | null): string | null {
  if (!overlay) return null;
  const entries = Object.entries(overlay.regimeWeights).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number',
  );
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0]?.[0] ?? null;
}

export interface ResolveOptions {
  recipe: ScenarioRecipe;
  overlay: ConditionOverlay | null;
  modifier: ArchetypeModifier | null;
  condition: MarketCondition | null;
  prng: Prng;
}

export function resolveScenario({ recipe, overlay, modifier, condition, prng }: ResolveOptions): ResolvedScenario {
  const resolvedModifier = modifier ?? NEUTRAL_MODIFIER;
  const authored = recipeDirection(recipe.events);
  const regime = dominantRegime(overlay);
  // Conditions that trend either way (trending, high volatility, session opens) pick a side per seed.
  const up = overlay?.regimeWeights['trend-up'] ?? 0;
  const down = overlay?.regimeWeights['trend-down'] ?? 0;
  let trend: 'up' | 'down' | null = regime === 'trend-up' ? 'up' : regime === 'trend-down' ? 'down' : null;
  if (up > 0 && up === down) trend = prng.next() < 0.5 ? 'up' : 'down';
  let desired: 'bullish' | 'bearish' = authored;
  if (recipe.orientation === 'follow-condition') {
    if (trend === 'up') desired = 'bullish';
    else if (trend === 'down') desired = 'bearish';
    else desired = prng.next() < 0.5 ? 'bullish' : 'bearish';
  }
  const mirrored = desired !== authored;
  let events = mirrored ? mirrorEvents(recipe.events) : recipe.events.map((event) => ({ ...event }));
  const direction = mirrored ? desired : authored;

  const take = mainTake(events);
  const mainTimeframe =
    take?.timeframe ??
    events.find((event) => event.type === 'displacement')?.timeframe ??
    recipe.horizon.focusTimeframe;
  const mainSide = take
    ? (targetSide(events, take.target) ?? (direction === 'bearish' ? 'buy-side' : 'sell-side'))
    : null;

  // Condition overlay: anchors for news and session conditions.
  const news: NewsEventSpec[] = [...recipe.news, ...(overlay?.news ?? [])];
  if (take) {
    const anchored = overlay?.news[0];
    if (anchored) {
      replace(take.id, { ...take, anchor: anchored.anchor });
    } else if (
      overlay &&
      overlay.sessionEmphasis.length > 0 &&
      (condition === 'session-open' || condition === 'session-transition')
    ) {
      const sessionId = prng.pick(overlay.sessionEmphasis);
      replace(take.id, {
        ...take,
        anchor: {
          type: 'session',
          sessionId,
          offsetMinutes: prng.int(0, condition === 'session-open' ? 20 : 45),
          dayOffset: 0,
        },
      });
    }
  }

  // Archetype modifier: rewrite the event list.
  const takeIndex = take ? events.findIndex((event) => event.id === take.id) : -1;
  if (take && takeIndex >= 0 && mainSide) {
    const inserts: EngineeredEventSpec[] = [];
    if (resolvedModifier.extraInducements > 0) {
      inserts.push({
        id: 'archetype-inducement',
        type: 'inducement',
        anchor: {
          type: 'after-event',
          eventId: events[takeIndex - 1]?.id ?? take.id,
          bars: 0,
          timeframe: take.timeframe,
        },
        timeframe: take.timeframe,
        label: null,
        count: resolvedModifier.extraInducements,
        side: mainSide,
        nearArray: null,
      });
    }
    if (resolvedModifier.trapOppositeSide) {
      const opposite = flipSide(mainSide);
      inserts.push({
        id: 'archetype-trap',
        type: 'take-liquidity',
        anchor: { type: 'after-event', eventId: take.id, bars: 0, timeframe: take.timeframe },
        timeframe: take.timeframe,
        label: 'trap',
        target: {
          type: 'pool',
          poolType: opposite === 'buy-side' ? 'swing-high' : 'swing-low',
          timeframe: take.timeframe,
          which: 'nearest',
        },
        resolution: 'hybrid',
        hybridSequence: ['breakout', 'reclaim'],
        penetrationAtr: [0.3, 0.7],
        closesBeyond: [1, 2],
        resolveWithinBars: 4,
        candle: null,
        rejectionBlock: false,
        imbalance: false,
        poi: null,
      });
    }
    if (inserts.length > 0) events = [...events.slice(0, takeIndex), ...inserts, ...events.slice(takeIndex)];
    if (resolvedModifier.failConfirmation) events = failAfterMainTake(events, take.id, mainSide);
    if (resolvedModifier.timeframeDepth >= 3) {
      events = events.map((event) =>
        event.type === 'build-liquidity' ||
        event.type === 'take-liquidity' ||
        event.type === 'inducement' ||
        event.type === 'deliver'
          ? { ...event, timeframe: higherTimeframe(event.timeframe) }
          : event,
      );
    }
  }

  const contextDrift = (() => {
    const efficiency = overlay?.trendEfficiency ? (overlay.trendEfficiency[0] + overlay.trendEfficiency[1]) / 2 : 0.35;
    if (trend === 'up') return 0.04 + 0.08 * efficiency;
    if (trend === 'down') return -(0.04 + 0.08 * efficiency);
    return 0;
  })();
  const volRamp: ContextPlan['volRamp'] =
    regime === 'compression'
      ? 'compression'
      : regime === 'expansion'
        ? 'expansion'
        : regime === 'crisis'
          ? 'crisis'
          : 'none';
  const multiplier = overlay?.volatility.multiplier ?? 1;
  const clustering = overlay?.volatility.clustering ?? 0.5;
  const crisisModifier =
    volRamp === 'crisis'
      ? { ...resolvedModifier, extraLiquidityTargets: resolvedModifier.extraLiquidityTargets + 2 }
      : resolvedModifier;
  return {
    events,
    news,
    mainTakeId: take?.id ?? null,
    mainTimeframe,
    setupDirection: direction,
    mirrored,
    context: {
      driftAtrPerBar: contextDrift,
      meanReversion: regime === 'range',
      volRamp,
      gapsPerDay: overlay?.gapsPerDay ?? 0,
      whipsaw: regime === 'range' && multiplier > 1.25,
    },
    modifier: crisisModifier,
    volatilityMultiplier: multiplier,
    garch: { alpha: 0.04 + 0.1 * clustering, beta: 0.9 - 0.1 * clustering },
    correlation:
      overlay?.correlation ??
      (recipe.correlated
        ? {
            correlation: recipe.correlated.correlation,
            injectDivergence: events.some((event) => event.type === 'smt-divergence'),
          }
        : null),
  };

  function replace(id: string, next: EngineeredEventSpec) {
    events = events.map((event) => (event.id === id ? next : event));
  }
}

/**
 * Failed archetype: the main take happens, but the reaction is weak, the array does not hold and
 * price accepts beyond the swept extreme, delivering to liquidity on the other side instead.
 */
function failAfterMainTake(
  events: EngineeredEventSpec[],
  takeId: string,
  mainSide: LiquiditySide,
): EngineeredEventSpec[] {
  const index = events.findIndex((event) => event.id === takeId);
  const before = events.slice(0, index + 1);
  const after = events.slice(index + 1);
  const take = events[index] as TakeLiquidityEvent;
  const displacement = after.find((event) => event.type === 'displacement');
  const timeframe = displacement?.timeframe ?? take.timeframe;
  const awayFromPool = mainSide === 'buy-side' ? 'down' : 'up';
  const rewritten: EngineeredEventSpec[] = [
    {
      id: displacement?.id ?? 'failed-reaction',
      type: 'displacement',
      anchor: { type: 'after-event', eventId: takeId, bars: 0, timeframe },
      timeframe,
      label: displacement?.label ?? null,
      direction: awayFromPool,
      strengthAtr: 1,
      candles: 2,
      leaveFvg: true,
      breakStructure: 'none',
      volumeImbalance: false,
    },
    {
      id: 'failed-retrace',
      type: 'retrace',
      anchor: { type: 'after-event', eventId: displacement?.id ?? 'failed-reaction', bars: 0, timeframe },
      timeframe,
      label: null,
      into: 'fvg',
      depth: 0.6,
      respect: false,
      propulsion: false,
      decoy: false,
      overlap: null,
      entryAt: null,
      pick: null,
    },
    {
      id: 'failed-delivery',
      type: 'deliver',
      anchor: { type: 'after-event', eventId: 'failed-retrace', bars: 0, timeframe },
      timeframe,
      label: null,
      target: {
        type: 'pool',
        poolType: mainSide === 'buy-side' ? 'swing-high' : 'swing-low',
        timeframe,
        which: 'nearest',
      },
      bars: 16,
      efficiency: 0.6,
    },
  ];
  // Keep any divergence marks; drop the rest of the success path.
  return [...before, ...rewritten, ...after.filter((event) => event.type === 'smt-divergence')];
}
