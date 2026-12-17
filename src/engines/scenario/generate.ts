/**
 * Scenario generator (Blueprint §14.1): recipe + condition overlay + archetype modifier + seed →
 * a deterministic ScenarioBundle with bars on all eight timeframes, ground truth and a narrative.
 */

import type { BarColumns, InstrumentSpec, Prng, Result, TimeframeId } from '../core';
import { aggregate, concatColumns, emptyColumns } from './bars';
import { PathBuilder, tfMinutes } from './builder';
import type { ScenarioBundle, TimeframeBars } from './bundle';
import type { GenerationRequest, ScenarioGenerator } from './generator';
import { buildGroundTruth } from './ground-truth';
import { INSTRUMENT_PRICE_RANGE, roundToTick } from './instruments';
import { createPrng, hashString } from './prng';
import { realize } from './realize';
import { previousTradingDay, tradingDayStart, tradingDays } from './session-clock';
import { resolveScenario } from './transform';
import { GENERATOR_VERSION } from './version';

export { GENERATOR_VERSION };

/** Window start days span mid-January to late February 2026 (New York standard time). */
const START_DAYS = tradingDays('2026-02-13', 25);
const HISTORY_DAYS = 520;
const MAX_ATTEMPTS = 4;

/** Per-minute step size from the instrument's typical 1H ATR (range of a 60-step walk ≈ 12.4σ). */
export function baseSigma(instrument: InstrumentSpec): number {
  const h1 = instrument.typicalAtr.H1 ?? 0;
  return h1 / 12.4;
}

/** ATR of a timeframe implied by the generator's volatility model. */
export function impliedAtr(sigma: number, timeframe: TimeframeId): number {
  const minutes = Math.min(tfMinutes(timeframe), 1440);
  const base = sigma * 1.6 * Math.sqrt(minutes);
  return timeframe === 'D1' ? base * 1.1 : timeframe === 'W1' ? base * 2.4 : timeframe === 'MN1' ? base * 5 : base;
}

export function scenarioKey(request: GenerationRequest): string {
  const { ref, recipe } = request;
  return hashString(
    [
      recipe.id,
      recipe.version,
      ref.seed,
      ref.condition ?? '-',
      ref.archetype ?? '-',
      request.instrument.symbol,
      GENERATOR_VERSION,
    ].join('|'),
  )
    .toString(16)
    .padStart(8, '0');
}

/** Days at the end of the daily history that an `htf` recipe trends, and the drift per day in daily deviations. */
const HTF_TREND_DAYS = 12;
const HTF_TREND_SD = 0.6;

function dailyHistory(
  prng: Prng,
  instrument: InstrumentSpec,
  endPrice: number,
  firstWindowDay: string,
  sigma: number,
  drift: number,
  /** +1 or −1 trends the last days up or down (A+ recipes with `htf`); 0 leaves the history as it was. */
  trend = 0,
): BarColumns {
  const days: string[] = [];
  let cursor = previousTradingDay(firstWindowDay);
  while (days.length < HISTORY_DAYS) {
    days.unshift(cursor);
    cursor = previousTradingDay(cursor);
  }
  const columns = emptyColumns(days.length);
  const dailySd = impliedAtr(sigma, 'D1') / 1.55;
  let price = 0;
  let variance = 1;
  const closes: number[] = [];
  const raw: { o: number; h: number; l: number; c: number }[] = [];
  for (let index = 0; index < days.length; index++) {
    const z = prng.studentT(5);
    const regimeDrift = drift * dailySd * 0.35 * (1 + 0.6 * Math.sin(index / 37));
    const open = price + prng.normal(0, dailySd * 0.05);
    let close = open + regimeDrift + dailySd * Math.sqrt(variance) * z;
    // No random draw depends on this, so a history without a trend is exactly what it was before.
    if (trend !== 0 && index >= days.length - HTF_TREND_DAYS) close += trend * dailySd * HTF_TREND_SD;
    const high = Math.max(open, close) + Math.abs(prng.normal(0, dailySd * 0.45));
    const low = Math.min(open, close) - Math.abs(prng.normal(0, dailySd * 0.45));
    variance = Math.min(6, Math.max(0.3, 0.06 + 0.08 * z * z + 0.86 * variance));
    raw.push({ o: open, h: high, l: low, c: close });
    closes.push(close);
    price = close;
  }
  // Shift the whole history so it ends exactly where the intraday window starts.
  const shift = endPrice - (closes[closes.length - 1] ?? 0);
  raw.forEach((bar, index) => {
    columns.t[index] = tradingDayStart(days[index]!);
    columns.o[index] = roundToTick(bar.o + shift, instrument.tickSize);
    columns.h[index] = roundToTick(bar.h + shift, instrument.tickSize);
    columns.l[index] = roundToTick(bar.l + shift, instrument.tickSize);
    columns.c[index] = roundToTick(bar.c + shift, instrument.tickSize);
    columns.v[index] = Math.round(100_000 * (0.7 + 0.6 * prng.next()));
  });
  return columns;
}

function roundColumns(columns: BarColumns, tickSize: number) {
  for (let index = 0; index < columns.length; index++) {
    const o = roundToTick(columns.o[index]!, tickSize);
    const c = roundToTick(columns.c[index]!, tickSize);
    columns.o[index] = o;
    columns.c[index] = c;
    columns.h[index] = Math.max(roundToTick(columns.h[index]!, tickSize), o, c);
    columns.l[index] = Math.min(roundToTick(columns.l[index]!, tickSize), o, c);
  }
}

/** Correlated twin from the primary's innovations, with an optional SMT divergence at one bar. */
function correlatedTwin(
  prng: Prng,
  primary: BarColumns,
  builder: PathBuilder,
  spec: InstrumentSpec,
  primarySpec: InstrumentSpec,
  correlation: number,
  divergence: { index: number; extreme: 'high' | 'low'; window: number } | null,
): BarColumns {
  const range = INSTRUMENT_PRICE_RANGE[spec.symbol] ?? [1, 2];
  const ratio = baseSigma(spec) / Math.max(baseSigma(primarySpec), 1e-12);
  const twin = emptyColumns(primary.length);
  let price = prng.uniform(range[0], range[1]);
  const closes = new Float64Array(primary.length);
  for (let index = 0; index < primary.length; index++) {
    const primaryMove = primary.c[index]! - primary.o[index]!;
    const own = prng.normal(0, (builder.stepSigmas[index] ?? 0) * ratio);
    const move = correlation * primaryMove * ratio + Math.sqrt(1 - correlation * correlation) * own;
    twin.o[index] = price;
    price += move;
    closes[index] = price;
  }
  if (divergence) {
    // The twin fails to confirm: subtract a smooth bump so its extreme stays inside the prior one.
    const { index: at, extreme, window } = divergence;
    const from = Math.max(0, at - window * 6);
    const to = Math.min(primary.length - 1, at + window * 2);
    let prior = extreme === 'high' ? -Infinity : Infinity;
    for (let index = Math.max(0, from - window * 30); index < from; index++) {
      prior = extreme === 'high' ? Math.max(prior, closes[index]!) : Math.min(prior, closes[index]!);
    }
    let peak = extreme === 'high' ? -Infinity : Infinity;
    for (let index = from; index <= to; index++)
      peak = extreme === 'high' ? Math.max(peak, closes[index]!) : Math.min(peak, closes[index]!);
    const excess = extreme === 'high' ? peak - prior : prior - peak;
    const margin = (spec.typicalAtr.M15 ?? 0) * 0.4;
    if (Number.isFinite(excess) && excess > -margin) {
      const size = excess + margin;
      for (let index = from; index < primary.length; index++) {
        const weight =
          index <= at
            ? (index - from) / Math.max(1, at - from)
            : Math.max(0, 1 - (index - at) / Math.max(1, window * 8));
        closes[index] = closes[index]! - (extreme === 'high' ? 1 : -1) * size * weight;
      }
    }
  }
  for (let index = 0; index < primary.length; index++) {
    const open = index === 0 ? twin.o[0]! : closes[index - 1]!;
    const close = closes[index]!;
    const sigma = (builder.stepSigmas[index] ?? 0) * ratio;
    twin.t[index] = primary.t[index]!;
    twin.o[index] = open;
    twin.c[index] = close;
    twin.h[index] = Math.max(open, close) + Math.abs(prng.normal(0, sigma * 0.5));
    twin.l[index] = Math.min(open, close) - Math.abs(prng.normal(0, sigma * 0.5));
    twin.v[index] = primary.v[index]!;
  }
  roundColumns(twin, spec.tickSize);
  return twin;
}

function allTimeframes(m1: BarColumns, daily: BarColumns): TimeframeBars {
  const d1 = concatColumns(daily, aggregate(m1, 'D1'));
  return {
    M1: m1,
    M5: aggregate(m1, 'M5'),
    M15: aggregate(m1, 'M15'),
    H1: aggregate(m1, 'H1'),
    H4: aggregate(m1, 'H4'),
    D1: d1,
    W1: aggregate(d1, 'W1'),
    MN1: aggregate(d1, 'MN1'),
  };
}

function attempt(request: GenerationRequest, attemptIndex: number): ScenarioBundle {
  const started = Date.now();
  const { ref, recipe, instrument } = request;
  const seed = ref.seed + attemptIndex * 7919;
  const root = createPrng(seed, `${recipe.id}|${ref.condition ?? ''}|${ref.archetype ?? ''}`);
  const resolved = resolveScenario({
    recipe,
    overlay: request.overlay,
    modifier: request.modifier,
    condition: ref.condition,
    prng: root.fork('resolve'),
  });
  const startDay = START_DAYS[root.fork('dates').int(0, START_DAYS.length - 1)]!;
  const range = INSTRUMENT_PRICE_RANGE[instrument.symbol] ?? [1, 2];
  const startPrice = root.fork('price').uniform(range[0], range[1]);
  const sigma = baseSigma(instrument) * resolved.volatilityMultiplier;
  const atr = (timeframe: TimeframeId) => impliedAtr(sigma, timeframe);
  const builder = new PathBuilder(
    {
      startDay,
      startPrice,
      sigma,
      wickMultiplier: resolved.modifier.noise.wickMultiplier,
      bodyJitter: resolved.modifier.noise.bodyJitterAtr,
      garch: resolved.garch,
      degreesOfFreedom: 5,
      tickSize: instrument.tickSize,
    },
    root.fork('noise'),
  );
  const realization = realize({
    builder,
    prng: root.fork('events'),
    events: resolved.events,
    news: resolved.news,
    mainTakeId: resolved.mainTakeId,
    mainTimeframe: resolved.mainTimeframe,
    atr,
    context: resolved.context,
    modifier: resolved.modifier,
    fvgMinGapAtr: request.rulebook.detection.fvg.minGapAtr,
    setupDirection: resolved.setupDirection,
    structure: recipe.structure,
  });
  const m1 = builder.finish();
  roundColumns(m1, instrument.tickSize);
  // An A+ recipe's daily bias: the history trends with (or against) the direction the setup ended up taking.
  const htfTrend =
    (resolved.setupDirection === 'bearish' ? -1 : 1) * (recipe.htf === 'with' ? 1 : recipe.htf === 'against' ? -1 : 0);
  const daily = dailyHistory(
    root.fork('daily'),
    instrument,
    m1.o[0]!,
    startDay,
    sigma,
    resolved.context.driftAtrPerBar * 3,
    htfTrend,
  );
  const bars = allTimeframes(m1, daily);

  let correlated: ScenarioBundle['correlated'] = null;
  const correlatedSpec = request.correlatedInstrument;
  if (resolved.correlation && correlatedSpec) {
    const main = realization.interactions.find((interaction) => interaction.id === realization.mainInteractionId);
    const divergence =
      resolved.correlation.injectDivergence && main
        ? {
            index: main.extremeIndex,
            extreme:
              realization.pools.find((pool) => pool.id === main.poolId)?.side === 'buy-side'
                ? ('high' as const)
                : ('low' as const),
            window: tfMinutes(main.timeframe),
          }
        : null;
    if (divergence && !realization.smt && main)
      realization.smt = { interactionId: main.id, extreme: divergence.extreme, leader: 'primary' };
    const twinM1 = correlatedTwin(
      root.fork('correlated'),
      m1,
      builder,
      correlatedSpec,
      instrument,
      resolved.correlation.correlation,
      divergence,
    );
    const twinDaily = dailyHistory(
      root.fork('correlated-daily'),
      correlatedSpec,
      twinM1.o[0]!,
      startDay,
      baseSigma(correlatedSpec) * resolved.volatilityMultiplier,
      resolved.context.driftAtrPerBar * 3,
      htfTrend * (Math.sign(resolved.correlation.correlation) || 1),
    );
    correlated = { instrument: correlatedSpec, bars: allTimeframes(twinM1, twinDaily) };
  }
  if (realization.smt && !realization.events.some((event) => event.type === 'smt-divergence')) {
    realization.events.push({
      specId: 'condition-smt',
      type: 'smt-divergence',
      label: null,
      timeframe: resolved.mainTimeframe,
      startIndex:
        realization.interactions.find((interaction) => interaction.id === realization.smt?.interactionId)
          ?.extremeIndex ?? 0,
      endIndex:
        realization.interactions.find((interaction) => interaction.id === realization.smt?.interactionId)
          ?.extremeIndex ?? 0,
      refs: [realization.smt.interactionId],
      resolution: null,
      detail: { extreme: realization.smt.extreme, leader: realization.smt.leader },
    });
  }

  const focusSpecIds = new Set(
    resolved.events.filter((event) => event.label !== null && event.label !== 'trap').map((event) => event.id),
  );
  if (resolved.mainTakeId) focusSpecIds.add(resolved.mainTakeId);
  const truth = buildGroundTruth({
    m1,
    realization,
    instrument,
    correlated: correlated?.instrument ?? null,
    atr,
    conceptIds: recipe.conceptIds,
    focusSpecIds,
    scoreWeights: request.rulebook.liquidityScore,
    condition: ref.condition,
    swingAtr: request.rulebook.detection.zigzagAtr.intermediate,
  });
  const focusFrom = m1.t[Math.min(m1.length - 1, realization.focus.from)]!;
  const focusTo = m1.t[m1.length - 1]!;
  return {
    meta: {
      ref,
      key: scenarioKey(request),
      generatorVersion: GENERATOR_VERSION,
      rulebookVersion: request.rulebook.version,
      instrument: instrument.symbol,
      condition: ref.condition,
      archetype: ref.archetype,
      contextRange: { from: bars.D1?.t[0] ?? focusFrom, to: focusTo },
      focusRange: { from: focusFrom, to: focusTo },
      mirrored: resolved.mirrored,
      generatedAt: started,
      generationMs: Date.now() - started,
    },
    instrument,
    bars,
    correlated,
    groundTruth: { annotations: truth.annotations, events: truth.events, narrative: truth.narrative },
    news: realization.news.map((news) => ({
      id: news.id,
      time: m1.t[news.index]!,
      title: news.title,
      impact: news.impact,
    })),
    qa: truth.qa,
  };
}

/** Generates a bundle; retries with derived seeds until the QA self-check passes (bounded). */
export function generateScenario(request: GenerationRequest): Result<ScenarioBundle> {
  let last: ScenarioBundle | null = null;
  for (let attemptIndex = 0; attemptIndex < MAX_ATTEMPTS; attemptIndex++) {
    try {
      last = attempt(request, attemptIndex);
      if (last.qa.passed) return { ok: true, value: last };
    } catch (error) {
      if (attemptIndex === MAX_ATTEMPTS - 1 && !last) {
        return {
          ok: false,
          error: {
            code: 'internal',
            message: error instanceof Error ? error.message : String(error),
            details: { recipe: request.recipe.id },
          },
        };
      }
    }
  }
  return last
    ? { ok: true, value: last }
    : {
        ok: false,
        error: {
          code: 'constraint-unsatisfied',
          message: 'No attempt produced a scenario',
          details: { recipe: request.recipe.id },
        },
      };
}

export const scenarioGenerator: ScenarioGenerator = {
  version: GENERATOR_VERSION,
  generate: (request) => generateScenario(request),
};
