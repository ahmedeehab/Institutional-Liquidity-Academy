/**
 * The setup grader: scores a generated scenario's trade plan against the house rubric, factor by factor, from its
 * ground truth and bars alone. It never changes a scenario, so grading cannot change an example.
 */

import {
  type Annotation,
  type BarColumns,
  type PdArrayAnnotation,
  type PoolAnnotation,
  type StructureBreakKind,
} from '../core';
import type { ScenarioBundle } from '../scenario/bundle';
import { DEFAULT_SESSION_PROFILE, inWindow, nyMinuteOfDay } from '../scenario/session-clock';
import { gradeFromFactors } from './bands';
import {
  confluenceAssessment,
  dailyBiasMove,
  drawAssessment,
  inducementAssessment,
  legRetracement,
  liquidityAssessment,
  REFERENCE_POOLS,
  shiftAssessment,
  takeAnnotations,
  takeExtremeTime,
} from './measure';
import type { FactorResult, GradeFactorId, GradingRubric, ModelGrading, SetupGradeReport } from './types';

/**
 * Version of the grading rules in this file. The content compiler keys its cached example grades on it, so bump it
 * whenever a change here could change a grade.
 */
export const GRADER_VERSION = '1.0.0';

const POOL_NAMES: Record<PoolAnnotation['poolType'], string> = {
  'swing-high': 'swing high',
  'swing-low': 'swing low',
  'equal-highs': 'equal highs',
  'equal-lows': 'equal lows',
  'double-top': 'double top',
  'double-bottom': 'double bottom',
  'session-high': 'session high',
  'session-low': 'session low',
  'previous-day-high': 'previous day’s high',
  'previous-day-low': 'previous day’s low',
  'previous-week-high': 'previous week’s high',
  'previous-week-low': 'previous week’s low',
  'previous-month-high': 'previous month’s high',
  'previous-month-low': 'previous month’s low',
  'range-high': 'range high',
  'range-low': 'range low',
  'opening-range-high': 'opening range high',
  'opening-range-low': 'opening range low',
  trendline: 'trendline',
  'channel-upper': 'channel top',
  'channel-lower': 'channel bottom',
  'round-number': 'round number',
  'candle-high': 'range candle’s high',
  'candle-low': 'range candle’s low',
  neckline: 'neckline',
};

const ARRAY_NAMES: Record<PdArrayAnnotation['arrayType'], string> = {
  fvg: 'fair value gap',
  ifvg: 'inverse fair value gap',
  bpr: 'balanced price range',
  'order-block': 'order block',
  breaker: 'breaker',
  'mitigation-block': 'mitigation block',
  'liquidity-void': 'liquidity void',
  'volume-imbalance': 'volume imbalance',
  ndog: 'new day opening gap',
  nwog: 'new week opening gap',
  'rejection-block': 'rejection block',
  'propulsion-block': 'propulsion block',
};

const BREAK_NAMES: Record<StructureBreakKind, string> = {
  bos: 'A break of structure',
  choch: 'A change of character',
  mss: 'A market structure shift',
};

const TAKE_VERBS: Record<string, string> = {
  sweep: 'swept',
  grab: 'grabbed',
  reclaim: 'reclaimed',
  breakout: 'broken',
  hybrid: 'taken',
};

function poolName(pool: PoolAnnotation): string {
  const kind = POOL_NAMES[pool.poolType];
  return REFERENCE_POOLS.has(pool.poolType) ? `the ${kind}` : `the ${pool.tier} ${kind}`;
}

/** "was" or "were": equal highs and equal lows are plural. */
const was = (pool: PoolAnnotation) => (POOL_NAMES[pool.poolType].endsWith('s') ? 'were' : 'was');

function clock(time: number): string {
  const minute = nyMinuteOfDay(time);
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Which of the stop and the target price reached first after the entry (the stop when one bar reaches both). */
function outcomeOf(bars: BarColumns | undefined, entryTime: number, stop: number, target: number, long: boolean) {
  if (!bars) return 'open' as const;
  for (let index = 0; index < bars.length; index++) {
    if (bars.t[index]! < entryTime) continue;
    const high = bars.h[index]!;
    const low = bars.l[index]!;
    if (long ? low <= stop : high >= stop) return 'stop' as const;
    if (long ? high >= target : low <= target) return 'target' as const;
  }
  return 'open' as const;
}

/**
 * Grades a scenario's trade plan. Returns null when the scenario has no plan (nothing to grade). `model` adds an A+
 * model's own gates and session windows to the house rubric.
 */
export function gradeScenario(
  bundle: ScenarioBundle,
  rubric: GradingRubric,
  model: ModelGrading | null = null,
): SetupGradeReport | null {
  const annotations = bundle.groundTruth.annotations;
  const byId = new Map<string, Annotation>(annotations.map((annotation) => [annotation.id, annotation]));
  const level = (id: string) => {
    const annotation = byId.get(id);
    return annotation?.kind === 'note' && annotation.geometry.type === 'level' ? annotation.geometry : null;
  };
  const entryLevel = level('plan-entry');
  const stopLevel = level('plan-stop');
  const targetLevel = level('plan-target');
  if (!entryLevel || !stopLevel || !targetLevel) return null;

  const params = rubric.params;
  const entry = entryLevel.price;
  const stop = stopLevel.price;
  const target = targetLevel.price;
  const entryTime = entryLevel.from;
  const exitTime = entryLevel.to ?? Number.POSITIVE_INFINITY;
  const long = target > entry;
  const sign = long ? 1 : -1;
  const side = long ? 'low' : 'high';
  const price = (value: number) => value.toFixed(bundle.instrument.pricePrecision);
  const met = new Map<GradeFactorId, { met: boolean; evidence: string }>();
  const set = (id: GradeFactorId, ok: boolean, evidence: string) => met.set(id, { met: ok, evidence });

  // The main take: the last take before the first displacement, else the first take (as recipes define it).
  const events = bundle.groundTruth.events;
  const takes = events.filter((event) => event.type === 'take-liquidity' && event.resolution !== null);
  const firstShift = events.find((event) => event.type === 'displacement');
  const beforeShift = firstShift ? takes.filter((event) => event.startedAt < firstShift.startedAt) : [];
  const main = beforeShift.at(-1) ?? takes[0] ?? null;
  const { interaction, pool } = takeAnnotations(byId, main);
  const takeTime =
    interaction?.geometry.type === 'marker' ? interaction.geometry.point.time : (main?.completedAt ?? entryTime);
  // The clock reading of the take, to the minute, for the time factor; markers are compared at their candles' opens.
  const takeClock = (interaction ? takeExtremeTime(bundle.bars.M1, interaction) : null) ?? takeTime;
  const takeStart = main?.startedAt ?? takeTime;
  const takeClass = interaction?.classification?.class ?? main?.resolution ?? 'sweep';
  const take = takeClass === 'hybrid' ? 'take' : takeClass;

  // Daily bias: the move of the completed daily closes over the lookback, in daily ATR.
  const days = params.htfLookbackDays;
  const move = dailyBiasMove(bundle.bars.D1, entryTime, days);
  if (move === null) set('htf-bias', false, 'Not enough daily history to read a bias.');
  else {
    const aligned = move * sign >= params.htfMinMoveAtr;
    const verdict = aligned ? '' : move * sign <= -params.htfMinMoveAtr ? ': against the trade' : ': no clear bias';
    set(
      'htf-bias',
      aligned,
      `Daily closes ${move >= 0 ? 'rose' : 'fell'} ${Math.abs(move).toFixed(1)} daily ATR over the ${days} days before the entry${verdict}.`,
    );
  }

  // Draw: the plan's target is external liquidity, or a pool with session or higher-timeframe weight. The target
  // pool is the one at the plan's target price, else the pool the delivery aims for.
  const draw = drawAssessment(annotations, events, byId, entry, target, params);
  const targetPool = draw.pool;
  if (!targetPool) set('draw', false, 'No liquidity pool at the target.');
  else {
    const { resting, draws } = draw;
    set(
      'draw',
      draws,
      `The target is ${poolName(targetPool)}${
        draws
          ? resting && targetPool.tier !== 'external'
            ? `, touched ${targetPool.touches} times (liquidity score ${targetPool.score.total})`
            : ''
          : ': minor internal liquidity'
      }.`,
    );
  }

  // Time: the take falls in a killzone, or in one of the model's own windows.
  const windows = DEFAULT_SESSION_PROFILE.windows.filter((window) =>
    model && model.windows.length > 0 ? model.windows.includes(window.id) : window.kind === 'killzone',
  );
  const minute = nyMinuteOfDay(takeClock);
  // A sweep or a grab happens at its extreme; a breakout or a reclaim starts earlier, so its clock names the extreme.
  const reachedExtreme = takeClass === 'breakout' || takeClass === 'reclaim';
  const window = windows.find((candidate) => inWindow(minute, candidate.window));
  const where =
    model && model.windows.length > 0
      ? `the model’s window (${windows.map((item) => item.label).join(', ')})`
      : 'the killzones';
  set(
    'time',
    window !== undefined,
    `The ${take} ${reachedExtreme ? 'reached its extreme' : 'came'} at ${clock(takeClock)} New York time, ${window ? `in the ${window.label}` : `outside ${where}`}.`,
  );

  // Liquidity: the pool taken is external, scores well, carries session weight, or is the IDM run into a point of
  // interest (inducement engineered in front of a higher-timeframe zone).
  const liquidity = liquidityAssessment(annotations, interaction, pool, params);
  if (!pool) set('liquidity', false, 'No pool was taken before the entry.');
  else if (liquidity.kind === 'idm-poi' || liquidity.kind === 'idm-decoy')
    set(
      'liquidity',
      true,
      liquidity.kind === 'idm-poi'
        ? 'The IDM was run into the point of interest behind it.'
        : 'The IDM was run, past the decoy, toward the extreme point of interest.',
    );
  else if (liquidity.kind === 'higher-timeframe')
    set(
      'liquidity',
      true,
      `The ${pool.timeframe} ${POOL_NAMES[pool.poolType]} ${was(pool)} ${TAKE_VERBS[takeClass] ?? 'taken'} on the ${interaction?.timeframe ?? 'M15'} chart: higher-timeframe liquidity.`,
    );
  else {
    const meaningful = liquidity.meaningful;
    const name = poolName(pool);
    set(
      'liquidity',
      meaningful,
      `${name.charAt(0).toUpperCase()}${name.slice(1)} ${was(pool)} ${TAKE_VERBS[takeClass] ?? 'taken'} (liquidity score ${pool.score.total})${meaningful ? '' : ': minor liquidity'}.`,
    );
  }

  // Inducement: the take ran the IDM, or pools on the same side were taken in the day before it.
  const { idmTaken, earlier, cleared } = inducementAssessment(annotations, byId, interaction, pool, takeTime);
  const steps = long ? (earlier === 1 ? 'low was' : 'lows were') : earlier === 1 ? 'high was' : 'highs were';
  set(
    'inducement',
    cleared,
    idmTaken
      ? 'The take ran the IDM, the inducement in front of the zone.'
      : earlier > 0
        ? `${earlier} ${steps} taken before the main ${take}.`
        : `Nothing on the same side was taken before the ${take}.`,
  );

  // Shift: a structure break with displacement in the trade's direction, or strong displacement, after the take.
  const direction = long ? 'up' : 'down';
  const { structureBreak: shiftBreak, bodyAtr: shiftDisplacement } = shiftAssessment(
    annotations,
    long,
    takeStart,
    entryTime,
  );
  if (shiftBreak)
    set('shift', true, `${BREAK_NAMES[shiftBreak.breakKind]} ${direction} with displacement after the ${take}.`);
  else if (shiftDisplacement >= params.shiftMinBodyAtr)
    set('shift', true, `Displacement of ${shiftDisplacement.toFixed(1)} ATR of bodies after the ${take}.`);
  else
    set(
      'shift',
      false,
      `No break with displacement, and no ${params.shiftMinBodyAtr} ATR of bodies, after the ${take}.`,
    );

  // SMT: the correlated market refused the extreme.
  const twin = bundle.correlated?.instrument.symbol ?? null;
  if (events.some((event) => event.type === 'smt-divergence'))
    set('smt', true, `${twin ?? 'The correlated market'} did not make the same ${side}: SMT divergence.`);
  else set('smt', false, twin ? `${twin} made the same ${side}: no divergence.` : 'No correlated market to compare.');

  // Location: how far back into the leg (from the take's extreme to the displacement's) the entry sits.
  const { leg, retracement } = legRetracement(bundle.bars.M1, takeStart, entryTime, entry, long);
  if (!Number.isFinite(retracement)) set('location', false, 'The leg before the entry could not be measured.');
  else {
    const deep = retracement >= params.locationMinRetracement;
    const zone = deep === long ? 'discount' : 'premium';
    set(
      'location',
      deep,
      `The entry is ${percent(retracement)} back into the leg from ${price(long ? leg.low : leg.high)} to ${price(long ? leg.high : leg.low)}: ${deep ? zone : `${zone} of the leg`}.`,
    );
  }

  // Confluence: a second reason at the entry price.
  const { atEntry, overlap, poi, higher, inOte } = confluenceAssessment(
    annotations,
    entry,
    entryTime,
    long,
    interaction,
    retracement,
    params,
  );
  if (overlap)
    set(
      'confluence',
      true,
      `The entry zone is where a ${ARRAY_NAMES[overlap.arrayType]} and a fair value gap overlap.`,
    );
  else if (atEntry.length >= 2)
    set(
      'confluence',
      true,
      `The entry ${ARRAY_NAMES[atEntry[0]!.arrayType]} overlaps the ${ARRAY_NAMES[atEntry[1]!.arrayType]}.`,
    );
  else if (higher)
    set('confluence', true, `The entry is inside the ${higher.timeframe} ${ARRAY_NAMES[higher.arrayType]}.`);
  else if (poi) set('confluence', true, `The take tapped the point of interest, a ${ARRAY_NAMES[poi.arrayType]}.`);
  else if (inOte)
    set(
      'confluence',
      true,
      `The entry sits in the OTE band, ${percent(retracement)} back into the leg${atEntry[0] ? `, inside the ${ARRAY_NAMES[atEntry[0].arrayType]}` : ''}.`,
    );
  else
    set(
      'confluence',
      false,
      atEntry[0] ? `The entry ${ARRAY_NAMES[atEntry[0].arrayType]} stands alone.` : 'No array at the entry price.',
    );

  // Risk: reward in R, and releases while the trade is open.
  const risk = Math.abs(entry - stop);
  const rewardRisk = risk > 0 ? Math.abs(target - entry) / risk : 0;
  const reward = `The target, ${price(target)}, is ${rewardRisk.toFixed(1)} R away with the stop at ${price(stop)}.`;
  set('reward', rewardRisk >= params.minReward, reward);
  set(
    'reward-3',
    rewardRisk >= params.bonusReward,
    rewardRisk >= params.bonusReward
      ? `${rewardRisk.toFixed(1)} R: at least ${params.bonusReward} R.`
      : `${rewardRisk.toFixed(1)} R: under ${params.bonusReward} R.`,
  );
  const release = bundle.news.find((item) => item.impact === 'high' && item.time >= entryTime && item.time <= exitTime);
  set(
    'calendar',
    !release,
    release
      ? `${release.title} (high impact) at ${clock(release.time)} while the trade is open.`
      : 'No high-impact release while the trade is open.',
  );

  const extraGates = model?.requires ?? [];
  const factors: FactorResult[] = rubric.factors.map((factor) => {
    const result = met.get(factor.id) ?? { met: false, evidence: '' };
    return {
      id: factor.id,
      met: result.met,
      gate: factor.gate || extraGates.includes(factor.id),
      weight: factor.weight,
      evidence: result.evidence,
    };
  });
  const summary = gradeFromFactors(
    rubric,
    new Set(factors.filter((factor) => factor.met).map((factor) => factor.id)),
    extraGates,
  );
  return {
    ...summary,
    factors,
    direction: long ? 'long' : 'short',
    rewardRisk,
    outcome: outcomeOf(bundle.bars.M1, entryTime, stop, target, long),
  };
}
