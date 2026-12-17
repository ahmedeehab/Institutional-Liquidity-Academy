/**
 * Scores a learner's response against the task built from ground truth. Every score is 0 to 100 and splits into parts
 * that say what was checked and why it earned what it did. The plan lab scores the process (where the levels sit), not
 * the outcome, which it reports separately.
 */

import { gradeFromFactors } from '../grading/bands';
import type { GradeFactorId, GradingRubric } from '../grading/types';
import { formatPrice, type BarColumns, type UtcMs } from '../core';
import type { ScenarioBundle } from '../scenario/bundle';
import type {
  ClassifyTask,
  DrawTask,
  GradeTask,
  LabFeedback,
  LabPool,
  LabResponse,
  LabResult,
  LabScorePart,
  LabTask,
  MapTask,
  PlanTask,
} from './types';

const CLASS_NAMES: Record<string, string> = {
  sweep: 'sweep',
  grab: 'grab',
  reclaim: 'reclaim',
  breakout: 'breakout',
  hybrid: 'hybrid',
};

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

function result(parts: LabScorePart[], summary: string, feedback: LabFeedback, highlight: string[]): LabResult {
  return { score: clamp(parts.reduce((sum, part) => sum + part.points, 0)), parts, summary, feedback, highlight };
}

// ---- Map the liquidity ---------------------------------------------------------------------------------------------

/** Extra marks beyond the pools, up to this many, cost nothing: a map may note a level the engine did not build. */
const FREE_EXTRA_MARKS = 2;
const EXTRA_MARK_PENALTY = 8;

function scoreMap(task: MapTask, levels: number[]): LabResult {
  const weight = (pool: LabPool) => (task.keyPoolIds.includes(pool.id) ? 2 : 1);
  // Pair marks with pools, closest first, each used once.
  const pairs = task.pools
    .flatMap((pool) => levels.map((level, index) => ({ pool, index, distance: Math.abs(level - pool.price) })))
    .filter((pair) => pair.distance <= task.tolerance)
    .sort((a, b) => a.distance - b.distance);
  const usedPools = new Set<string>();
  const usedMarks = new Set<number>();
  for (const pair of pairs) {
    if (usedPools.has(pair.pool.id) || usedMarks.has(pair.index)) continue;
    usedPools.add(pair.pool.id);
    usedMarks.add(pair.index);
  }
  const found = task.pools.filter((pool) => usedPools.has(pool.id));
  const missed = task.pools.filter((pool) => !usedPools.has(pool.id));
  const extra = levels.filter((_, index) => !usedMarks.has(index));
  const total = task.pools.reduce((sum, pool) => sum + weight(pool), 0);
  const earned = found.reduce((sum, pool) => sum + weight(pool), 0);
  const keyFound = task.keyPoolIds.filter((id) => usedPools.has(id)).length;
  const penalty = Math.max(0, extra.length - FREE_EXTRA_MARKS) * EXTRA_MARK_PENALTY;
  const coverage = (100 * earned) / total;
  const parts: LabScorePart[] = [
    {
      id: 'pools',
      label: 'Pools found',
      points: Math.round(coverage),
      max: 100,
      detail: `${found.length} of ${task.pools.length} resting pools marked${
        task.keyPoolIds.length > 0
          ? `, ${keyFound} of ${task.keyPoolIds.length} key ${task.keyPoolIds.length === 1 ? 'pool' : 'pools'} (they count double)`
          : ''
      }.`,
    },
  ];
  if (extra.length > 0)
    parts.push({
      id: 'extra',
      label: 'Marks away from any pool',
      points: -Math.min(penalty, Math.round(coverage)),
      max: 0,
      detail:
        penalty > 0
          ? `${extra.length} marks match no pool; the first ${FREE_EXTRA_MARKS} are free, each one after costs ${EXTRA_MARK_PENALTY} points.`
          : `${extra.length} ${extra.length === 1 ? 'mark matches' : 'marks match'} no pool (up to ${FREE_EXTRA_MARKS} are free).`,
    });
  const summary =
    missed.length === 0
      ? 'Every resting pool is on your map.'
      : missed.length <= 2
        ? `You missed ${missed.map((pool) => `the ${pool.name} at ${formatPrice(pool.price, task.precision)}`).join(' and ')}.`
        : `You found ${found.length} of the ${task.pools.length} resting pools.`;
  return result(
    parts,
    summary,
    { lab: 'map', found: found.map((pool) => pool.id), missed: missed.map((pool) => pool.id), extra },
    task.pools.map((pool) => pool.id),
  );
}

// ---- Read the take -------------------------------------------------------------------------------------------------

function scoreClassify(task: ClassifyTask, cls: string | null, poolId: string | null): LabResult {
  const { answer } = task;
  const poolPart = answer.poolId !== null && task.options.length > 0;
  const classMax = poolPart ? 70 : 100;
  const exact = cls === answer.cls;
  const step = !exact && cls !== null && (answer.hybridSequence as string[] | null)?.includes(cls) === true;
  const truthName =
    answer.cls === 'hybrid' && answer.hybridSequence
      ? `hybrid (${answer.hybridSequence.map((item) => CLASS_NAMES[item]).join(' → ')})`
      : CLASS_NAMES[answer.cls]!;
  const parts: LabScorePart[] = [
    {
      id: 'class',
      label: 'Classification',
      points: exact ? classMax : step ? classMax / 2 : 0,
      max: classMax,
      detail: exact
        ? `Right: a ${truthName}.`
        : step
          ? `Half: the ${CLASS_NAMES[cls]} is one step of a ${truthName}.`
          : `It was a ${truthName}${cls ? `, not a ${CLASS_NAMES[cls]}` : ''}.`,
    },
  ];
  const poolRight = poolPart ? poolId === answer.poolId : null;
  if (poolPart) {
    const taken = task.options.find((pool) => pool.id === answer.poolId)!;
    parts.push({
      id: 'pool',
      label: 'Pool taken',
      points: poolRight ? 30 : 0,
      max: 30,
      detail: poolRight
        ? `Right: the ${taken.name} at ${formatPrice(taken.price, task.precision)}.`
        : `The take ran the ${taken.name} at ${formatPrice(taken.price, task.precision)}.`,
    });
  }
  return result(
    parts,
    exact && poolRight !== false ? 'You read the take correctly.' : `The take was a ${truthName}.`,
    { lab: 'classify', classRight: exact, poolRight },
    [task.interactionId, answer.poolId].filter((id): id is string => id !== null),
  );
}

// ---- Call the draw -------------------------------------------------------------------------------------------------

function scoreDraw(task: DrawTask, poolId: string | null): LabResult {
  const target = task.options.find((pool) => pool.id === task.answer.poolId)!;
  const chosen = task.options.find((pool) => pool.id === poolId) ?? null;
  const exact = chosen?.id === target.id;
  // Direction is read from price: a pool the take just ran sits behind price, whatever side it was.
  const above = (pool: LabPool) => pool.price > task.lastClose;
  const sideRight = chosen !== null && above(chosen) === above(target);
  const where = `the ${target.name} at ${formatPrice(target.price, task.precision)}`;
  const way = above(target) ? 'up, to liquidity above' : 'down, to liquidity below';
  const parts: LabScorePart[] = [
    {
      id: 'direction',
      label: 'Direction',
      points: sideRight ? 50 : 0,
      max: 50,
      detail: sideRight
        ? `Right: price was drawn ${way}.`
        : chosen?.taken
          ? `Price did not carry on through the pool the take ran: it was drawn ${way}.`
          : `Price was drawn ${way}.`,
    },
    {
      id: 'pool',
      label: 'The draw',
      points: exact ? 50 : 0,
      max: 50,
      detail: exact
        ? `Right: price delivered to ${where}.`
        : chosen && sideRight
          ? `Price delivered to ${where}, not the ${chosen.name}.`
          : `Price delivered to ${where}.`,
    },
  ];
  return result(
    parts,
    exact ? 'You called the draw.' : `The draw was ${where}.`,
    { lab: 'draw', chosen: chosen?.id ?? null, sideRight },
    [target.id],
  );
}

// ---- Plan the trade ------------------------------------------------------------------------------------------------

function firstIndexAfter(bars: BarColumns, time: number): number {
  for (let index = 0; index < bars.length; index++) if (bars.t[index]! > time) return index;
  return bars.length;
}

/** How a plan would have played after the cursor on M1 bars: filled at the entry, then the stop or target first. */
export function simulatePlan(
  bundle: ScenarioBundle,
  from: UtcMs,
  to: UtcMs,
  plan: { entry: number; stop: number; target: number; long: boolean },
): 'target' | 'stop' | 'not filled' | 'open' {
  const bars = bundle.bars.M1;
  if (!bars) return 'open';
  let filled = false;
  for (let index = firstIndexAfter(bars, from); index < bars.length && bars.t[index]! <= to; index++) {
    const high = bars.h[index]!;
    const low = bars.l[index]!;
    if (!filled) {
      if (plan.long ? low <= plan.entry : high >= plan.entry) filled = true;
      else continue;
    }
    if (plan.long ? low <= plan.stop : high >= plan.stop) return 'stop';
    if (plan.long ? high >= plan.target : low <= plan.target) return 'target';
  }
  return filled ? 'open' : 'not filled';
}

function scorePlan(
  task: PlanTask,
  response: { entry: number | null; stop: number | null; target: number | null },
  bundle: ScenarioBundle | null,
): LabResult {
  const long = task.direction === 'long';
  const { entry, stop, target } = response;
  const sign = long ? 1 : -1;
  const p = (value: number) => formatPrice(value, task.precision);
  const parts: LabScorePart[] = [];

  // Entry: inside the array the model enters, else on the right side of the leg's midpoint.
  const midpoint = (task.leg.from + task.leg.to) / 2;
  const slack = task.atr * 0.1;
  const inZone = entry !== null && entry >= task.zone.bottom - slack && entry <= task.zone.top + slack;
  const goodHalf = entry !== null && (long ? entry <= midpoint : entry >= midpoint);
  parts.push({
    id: 'entry',
    label: 'Entry',
    points: inZone ? 35 : goodHalf ? 15 : 0,
    max: 35,
    detail:
      entry === null
        ? 'No entry placed.'
        : inZone
          ? `In the ${task.zone.label} (${p(task.zone.bottom)} to ${p(task.zone.top)}), where the model enters.`
          : goodHalf
            ? `In ${long ? 'discount' : 'premium'} (beyond the leg's midpoint at ${p(midpoint)}), but outside the ${task.zone.label} at ${p(task.zone.bottom)} to ${p(task.zone.top)}.`
            : `In ${long ? 'premium' : 'discount'} of the leg: past its midpoint at ${p(midpoint)} for a ${task.direction}.`,
  });

  // Stop: where the model protects the setup (beyond the extreme it must hold), not tighter and not much wider.
  const model = task.answer.stop;
  const wider = stop === null ? 0 : (model - stop) * sign;
  // A stop on the profit side of the entry is no stop at all.
  const wrongSide = stop !== null && entry !== null && (entry - stop) * sign <= 0;
  const stopPoints =
    stop === null || wrongSide || wider < -task.atr * 0.3
      ? 0
      : wider <= task.atr
        ? 30
        : wider <= task.atr * 2.5
          ? 15
          : 5;
  parts.push({
    id: 'stop',
    label: 'Stop',
    points: stopPoints,
    max: 30,
    detail:
      stop === null
        ? 'No stop placed.'
        : wrongSide
          ? `On the wrong side of the entry: for a ${task.direction} the stop goes ${long ? 'below' : 'above'} it, past ${p(model)} where the model protects the setup.`
          : wider < -task.atr * 0.3
            ? `Inside the move that set up the trade: the model protects it ${long ? 'below' : 'above'} ${p(model)}, and the same run can reach a stop at ${p(stop)}.`
            : wider <= task.atr
              ? `Where the setup is protected: the model's stop is at ${p(model)}.`
              : `Safe but ${(wider / task.atr).toFixed(1)} ATR beyond the model's stop at ${p(model)}: a tighter stop pays more R.`,
  });

  // Target: at liquidity in the trade's direction.
  const pool =
    target === null
      ? null
      : (task.targets
          .map((candidate) => ({ candidate, distance: Math.abs(candidate.price - target) }))
          .filter((item) => item.distance <= task.tolerance)
          .sort((a, b) => a.distance - b.distance)[0]?.candidate ?? null);
  const rightWay = target !== null && entry !== null && (target - entry) * sign > 0;
  parts.push({
    id: 'target',
    label: 'Target',
    points: pool && rightWay ? 20 : rightWay ? 8 : 0,
    max: 20,
    detail:
      target === null
        ? 'No target placed.'
        : pool && rightWay
          ? `At the ${pool.name} (${p(pool.price)}): liquidity to deliver to.`
          : rightWay
            ? `Not at a pool. The resting liquidity ${long ? 'above' : 'below'} is ${task.targets.map((item) => `the ${item.name} at ${p(item.price)}`).join(', ') || 'beyond the chart'}.`
            : `On the wrong side of the entry for a ${task.direction}.`,
  });

  // Reward: the plan's own R.
  const ordered =
    entry !== null && stop !== null && target !== null && (entry - stop) * sign > 0 && (target - entry) * sign > 0;
  const reward = ordered ? Math.abs(target - entry) / Math.abs(entry - stop) : null;
  const goal = task.rewardGoal;
  const short =
    goal < 2 ? ` This setup pays at most ${goal.toFixed(1)} R to resting liquidity: below the rubric's 2 R.` : '';
  parts.push({
    id: 'reward',
    label: 'Reward',
    points: reward === null ? 0 : reward >= goal - 1e-9 ? 15 : reward >= goal * 0.75 ? 8 : 0,
    max: 15,
    detail:
      reward === null
        ? `The levels are not in order for a ${task.direction}: the stop ${long ? 'below' : 'above'} the entry, the target ${long ? 'above' : 'below'} it.`
        : `${reward.toFixed(1)} R${reward >= goal - 1e-9 ? '.' : `: short of the ${goal.toFixed(1)} R the liquidity ahead pays.`}${short}`,
  });

  const modelReward = Math.abs(task.answer.target - task.answer.entry) / Math.abs(task.answer.entry - task.answer.stop);
  const outcome =
    ordered && bundle
      ? simulatePlan(bundle, task.cursor, task.revealTo, { entry, stop, target, long })
      : ('not filled' as const);
  const total = parts.reduce((sum, part) => sum + part.points, 0);
  return result(
    parts,
    total >= 85
      ? 'A plan the model would sign.'
      : `The model's plan: entry ${p(task.answer.entry)}, stop ${p(task.answer.stop)}, target ${p(task.answer.target)} (${modelReward.toFixed(1)} R).`,
    { lab: 'plan', reward, modelReward, outcome },
    [task.zone.id, 'plan-entry', 'plan-stop', 'plan-target'],
  );
}

// ---- Grade the setup -----------------------------------------------------------------------------------------------

function scoreGrade(task: GradeTask, met: GradeFactorId[], rubric: GradingRubric): LabResult {
  const ticked = new Set(met);
  const factors = task.report.factors.map((factor) => ({
    id: factor.id,
    learner: ticked.has(factor.id),
    grader: factor.met,
    weight: factor.weight,
    evidence: factor.evidence,
  }));
  const total = factors.reduce((sum, factor) => sum + factor.weight, 0);
  const agreed = factors.filter((factor) => factor.learner === factor.grader);
  const agreedWeight = agreed.reduce((sum, factor) => sum + factor.weight, 0);
  const extraGates = task.report.factors
    .filter((factor) => factor.gate && !rubric.factors.find((spec) => spec.id === factor.id)?.gate)
    .map((factor) => factor.id);
  const learnerGrade = gradeFromFactors(rubric, ticked, extraGates).grade;
  const disagreed = factors.filter((factor) => factor.learner !== factor.grader);
  const label = (id: GradeFactorId) => rubric.factors.find((spec) => spec.id === id)?.label ?? id;
  return result(
    [
      {
        id: 'factors',
        label: 'Factors read like the rubric',
        points: Math.round((100 * agreedWeight) / total),
        max: 100,
        detail:
          disagreed.length === 0
            ? `All ${factors.length} factors match.`
            : `${agreed.length} of ${factors.length} match. You ${disagreed
                .map((factor) => `${factor.learner ? 'ticked' : 'missed'} “${label(factor.id)}”`)
                .join(', ')}.`,
      },
    ],
    learnerGrade === task.report.grade
      ? `Same grade as the rubric: ${task.report.grade}.`
      : `Your ticks grade ${learnerGrade}; the rubric grades ${task.report.grade}.`,
    { lab: 'grade', factors, learnerGrade, graderGrade: task.report.grade },
    ['plan-entry', 'plan-stop', 'plan-target'],
  );
}

/**
 * Scores a response. `bundle` lets the plan lab report how the learner's plan would have played out; `rubric` is
 * needed for the grade lab.
 */
export function scoreResponse(
  task: LabTask,
  response: LabResponse,
  options: { bundle?: ScenarioBundle | null; rubric?: GradingRubric | null } = {},
): LabResult {
  if (response.lab !== task.lab) throw new Error(`A ${response.lab} response cannot answer a ${task.lab} task.`);
  switch (task.lab) {
    case 'map':
      return scoreMap(task, response.lab === 'map' ? response.levels : []);
    case 'classify':
      return response.lab === 'classify'
        ? scoreClassify(task, response.cls, response.poolId)
        : scoreClassify(task, null, null);
    case 'draw':
      return scoreDraw(task, response.lab === 'draw' ? response.poolId : null);
    case 'plan':
      return scorePlan(
        task,
        response.lab === 'plan' ? response : { entry: null, stop: null, target: null },
        options.bundle ?? null,
      );
    case 'grade': {
      if (!options.rubric) throw new Error('Grading needs the rubric.');
      return scoreGrade(task, response.lab === 'grade' ? response.met : [], options.rubric);
    }
  }
}

/** The response that scores 100: what the ground truth says. */
export function perfectResponse(task: LabTask): LabResponse {
  switch (task.lab) {
    case 'map':
      return { lab: 'map', levels: task.pools.map((pool) => pool.price) };
    case 'classify':
      return { lab: 'classify', cls: task.answer.cls, poolId: task.answer.poolId };
    case 'draw':
      return { lab: 'draw', poolId: task.answer.poolId };
    case 'plan':
      return { lab: 'plan', ...task.best };
    case 'grade':
      return { lab: 'grade', met: task.report.factors.filter((factor) => factor.met).map((factor) => factor.id) };
  }
}
