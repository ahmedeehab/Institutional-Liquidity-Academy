/**
 * Process scoring (Blueprint §14.4): each closed trade is checked for context, timing, location, stop logic, target
 * logic, risk and management against the setup its market was built around. The total is the weighted share of the
 * checks that could be made, so an imported dataset (no ground truth) is scored on risk, targets and management.
 */

import type { ClosedTrade } from '../execution/types';
import { excursion, newsNear, type Market } from '../execution/market';
import { sign } from '../execution/instrument';
import { indexAtTime } from '../scenario/bars';
import { inTradingWindow } from '../scenario/session-clock';
import type {
  KeyMoment,
  MistakeTag,
  OutcomeQuadrant,
  ProcessCheck,
  ProcessComponent,
  ProcessWeights,
  SetupFacts,
  TradeEvaluation,
} from './types';

export const DEFAULT_PROCESS_WEIGHTS: ProcessWeights = {
  context: 20,
  timing: 15,
  location: 15,
  'stop-logic': 15,
  'target-logic': 15,
  risk: 10,
  management: 10,
};

/** A trade at or above this process score followed a good process. */
export const GOOD_PROCESS = 70;

const MINUTE = 60_000;

export interface EvaluationContext {
  market: Market;
  /** The market's setup; null for imported data (or a generated market without one). */
  setup: SetupFacts | null;
  /** The session's planned risk per trade, in percent. */
  plannedRiskPercent: number;
  /** Trades closed earlier in the session, oldest first. */
  earlier: readonly ClosedTrade[];
  weights?: ProcessWeights;
}

interface Verdict {
  score: number;
  reason: string;
  mistakes?: MistakeTag[];
  annotationIds?: string[];
}

/** A check the market cannot judge, and why. */
interface Unjudged {
  unknown: string;
}
type Outcome = Verdict | Unjudged;

const NO_TRUTH: Unjudged = { unknown: 'Not judged: imported data has no ground truth.' };

function resultOf(score: number): ProcessCheck['result'] {
  return score >= 0.8 ? 'pass' : score > 0 ? 'partial' : 'fail';
}

export function evaluateTrade(trade: ClosedTrade, context: EvaluationContext): TradeEvaluation {
  const { market, setup } = context;
  const weights = context.weights ?? DEFAULT_PROCESS_WEIGHTS;
  const instrument = market.instrument;
  const price = (value: number) => value.toFixed(instrument.pricePrecision);
  const s = sign(trade.direction);
  const long = trade.direction === 'long';
  const entry = trade.averageEntry;
  const risk = Math.abs(entry - trade.initialStop);
  const finalTarget = trade.targets.at(-1) ?? null;
  const plannedR = finalTarget !== null && risk > 0 ? Math.abs(finalTarget - entry) / risk : null;
  const tick = instrument.tickSize;
  const minutes = (ms: number) => Math.round(ms / MINUTE);

  const checks: ProcessCheck[] = [];
  const mistakes = new Set<MistakeTag>();
  const add = (component: ProcessComponent, outcome: Outcome) => {
    if ('unknown' in outcome) {
      checks.push({
        component,
        result: 'unknown',
        score: 0,
        weight: weights[component],
        reason: outcome.unknown,
        annotationIds: [],
        ruleRefs: [],
      });
      return;
    }
    const score = Math.max(0, Math.min(1, outcome.score));
    checks.push({
      component,
      result: resultOf(score),
      score,
      weight: weights[component],
      reason: outcome.reason,
      annotationIds: outcome.annotationIds ?? [],
      ruleRefs: [],
    });
    for (const tag of outcome.mistakes ?? []) mistakes.add(tag);
  };

  const against = setup !== null && trade.direction !== setup.direction;
  const againstNote: Unjudged = {
    unknown: 'Not judged: the trade went against the setup, so its levels do not apply.',
  };

  // ---- Context: was the trade the one the market was set up for? ----
  add(
    'context',
    !setup
      ? NO_TRUTH
      : trade.direction !== setup.direction
        ? {
            score: 0,
            reason: `Against the setup: the market was built for a ${setup.direction} after price ran ${setup.take.label}.`,
            mistakes: ['against-setup'],
            annotationIds: setup.take.annotationIds,
          }
        : trade.openedAt < setup.take.startedAt
          ? {
              score: 0.5,
              reason: `In the setup’s direction, but before price ran ${setup.take.label}: there was no setup yet.`,
            }
          : setup.draw && setup.draw.at !== null && trade.openedAt >= setup.draw.at
            ? {
                score: 0.5,
                reason: `In the setup’s direction, but after price had reached ${setup.draw.label}: the move was over.`,
                mistakes: ['chased-displacement'],
              }
            : {
                score: 1,
                reason: `With the setup: a ${setup.direction} after price ran ${setup.take.label}.`,
                annotationIds: setup.take.annotationIds,
              },
  );

  // ---- Timing: after the take and the shift, in a session window, away from news. ----
  if (!setup) add('timing', NO_TRUTH);
  else {
    let verdict: Verdict;
    if (trade.openedAt < setup.take.completedAt)
      verdict = {
        score: 0,
        reason: 'Entered before the take had finished: the setup was not confirmed.',
        mistakes: ['entered-before-confirmation'],
      };
    else if (setup.shiftAt !== null && trade.openedAt < setup.shiftAt)
      verdict = {
        score: 0.5,
        reason: `After the take, but ${minutes(setup.shiftAt - trade.openedAt)} minutes before the displacement that confirmed it.`,
        mistakes: ['entered-before-confirmation'],
      };
    else
      verdict = {
        score: 1,
        reason:
          setup.shiftAt !== null ? 'After the take and the shift that confirmed it.' : 'After the take had finished.',
      };
    if (!inTradingWindow(market.clock.minuteOfDay(trade.openedAt))) {
      verdict.score *= 0.6;
      verdict.reason += ' Outside the killzones (London 02:00–05:00, New York 07:00–12:00 and 13:30–16:00).';
      verdict.mistakes = [...(verdict.mistakes ?? []), 'outside-session-window'];
    }
    if (newsNear(market, trade.openedAt, 5, 5, ['high']).length > 0) {
      verdict.score *= 0.5;
      verdict.reason += ' Within 5 minutes of a high-impact release.';
      verdict.mistakes = [...(verdict.mistakes ?? []), 'ignored-news-window'];
    }
    add('timing', verdict);
  }

  // ---- Location: where in the leg from the take's extreme the entry sat. ----
  if (!setup) add('location', NO_TRUTH);
  else if (against) add('location', againstNote);
  else if (trade.openedAt < setup.take.startedAt)
    add('location', { unknown: 'Not judged: the trade came before the take that sets the setup up.' });
  else {
    const first = Math.max(0, indexAtTime(market.base, setup.take.startedAt));
    const last = indexAtTime(market.base, trade.openedAt) - 1;
    let far = setup.take.extreme;
    for (let index = first; index <= last; index++)
      far = long ? Math.max(far, market.base.h[index]!) : Math.min(far, market.base.l[index]!);
    const leg = (far - setup.take.extreme) * s;
    const position = leg > 0 ? ((entry - setup.take.extreme) * s) / leg : null;
    const planTolerance = setup.plan ? Math.max(2 * tick, 0.1 * Math.abs(setup.plan.entry - setup.plan.stop)) : 0;
    const half = long ? 'discount' : 'premium';
    if (setup.plan && Math.abs(entry - setup.plan.entry) <= planTolerance)
      add('location', {
        score: 1,
        reason: `At the model’s entry (${price(setup.plan.entry)}).`,
        annotationIds: ['plan-entry'],
      });
    else if (position === null) add('location', { score: 1, reason: 'At the take’s extreme.' });
    else {
      const percent = Math.round(position * 100);
      add(
        'location',
        position <= 0.5
          ? { score: 1, reason: `In ${half}: ${Math.max(0, percent)}% of the way along the leg from the take.` }
          : position <= 0.75
            ? { score: 0.5, reason: `Past the leg’s midpoint (${percent}% of the way): out of ${half}.` }
            : {
                score: 0,
                reason: `${percent}% of the way along the leg: the move was chased.`,
                mistakes: ['chased-displacement'],
              },
      );
    }
  }

  // ---- Stop logic: beyond the point that proves the setup wrong. ----
  if (!setup) add('stop-logic', NO_TRUTH);
  else if (against) add('stop-logic', againstNote);
  else {
    const invalidation = setup.plan?.stop ?? setup.take.extreme;
    const name = setup.plan ? 'the model’s stop' : `the take’s ${long ? 'low' : 'high'}`;
    const need = (entry - invalidation) * s;
    const tolerance = Math.max(2 * tick, 0.1 * Math.abs(need));
    const beyond = (invalidation - trade.initialStop) * s;
    if (need <= 0)
      add('stop-logic', {
        score: 0.5,
        reason: `The entry was already past ${name} (${price(invalidation)}), so no stop could sit beyond it.`,
      });
    else if (beyond < -tolerance)
      add('stop-logic', {
        score: 0,
        reason: `Inside the setup: ${price(Math.abs(beyond))} short of ${name} at ${price(invalidation)}, where the take’s own noise can reach it.`,
        mistakes: ['stop-inside-sweep'],
      });
    else if (risk > 2.5 * need)
      add('stop-logic', {
        score: 0.6,
        reason: `Beyond ${name}, but ${(risk / need).toFixed(1)}× the distance the setup needs: the size had to shrink to pay for it.`,
      });
    else
      add('stop-logic', {
        score: 1,
        reason: `Beyond ${name} (${price(invalidation)}), where the setup is proved wrong.`,
      });
  }

  // ---- Target logic: at the liquidity the move is drawn to (imported data: the reward as planned). ----
  const draw = against ? null : (setup?.draw ?? null);
  if (finalTarget === null || plannedR === null) add('target-logic', { score: 0, reason: 'No target was set.' });
  else if (!draw) {
    add(
      'target-logic',
      plannedR >= 2
        ? { score: 1, reason: `The final target pays ${plannedR.toFixed(1)} R.` }
        : plannedR >= 1.5
          ? { score: 0.8, reason: `The final target pays ${plannedR.toFixed(1)} R.` }
          : plannedR >= 1
            ? { score: 0.5, reason: `The final target pays only ${plannedR.toFixed(1)} R.` }
            : { score: 0.2, reason: `The final target pays less than the risk (${plannedR.toFixed(1)} R).` },
    );
  } else {
    const tolerance = Math.max(2 * tick, 0.1 * Math.abs(draw.price - entry));
    const past = (finalTarget - draw.price) * s;
    add(
      'target-logic',
      Math.abs(past) <= tolerance
        ? { score: 1, reason: `At ${draw.label} (${price(draw.price)}), the liquidity the move was drawn to.` }
        : past > tolerance
          ? {
              score: 0.5,
              reason: `Past ${draw.label} at ${price(draw.price)}: the move had no draw beyond it.`,
              mistakes: ['target-past-liquidity'],
            }
          : plannedR >= 2
            ? {
                score: 0.8,
                reason: `Short of ${draw.label} at ${price(draw.price)}, but still ${plannedR.toFixed(1)} R.`,
              }
            : {
                score: 0.4,
                reason: `Short of ${draw.label} at ${price(draw.price)}, for only ${plannedR.toFixed(1)} R.`,
                mistakes: ['target-before-liquidity'],
              },
    );
  }

  // ---- Risk: the planned share of the balance, and no revenge sizing. ----
  if (trade.riskPercent === null) add('risk', { unknown: 'Not judged: the trade’s risk is unknown.' });
  else {
    const planned = context.plannedRiskPercent;
    const ratio = trade.riskPercent / planned;
    const actual = `${trade.riskPercent.toFixed(2)}%`;
    const verdict: Verdict =
      ratio <= 1.1
        ? { score: 1, reason: `${actual} of the balance, as planned.` }
        : ratio <= 2
          ? { score: 0.5, reason: `${actual} of the balance: above the plan’s ${planned}%.`, mistakes: ['oversized'] }
          : {
              score: 0,
              reason: `${actual} of the balance: ${ratio.toFixed(1)}× the plan’s ${planned}%.`,
              mistakes: ['oversized'],
            };
    const previous = context.earlier.filter((item) => item.market === trade.market).at(-1);
    if (
      previous &&
      previous.netPnl < 0 &&
      trade.openedAt - previous.closedAt <= 15 * MINUTE &&
      (trade.riskPercent ?? 0) > (previous.riskPercent ?? 0) * 1.2
    ) {
      verdict.score *= 0.5;
      verdict.reason += ` Taken ${minutes(trade.openedAt - previous.closedAt)} minutes after a loss, with more risk: a revenge trade.`;
      verdict.mistakes = [...(verdict.mistakes ?? []), 'revenge-trade'];
    }
    add('risk', verdict);
  }

  // ---- Management: the stop never widened, no choked break-even, no exit before the plan played out. ----
  const widened = trade.stopMoves.some((move) => (move.to - move.from) * s < 0);
  if (widened)
    add('management', {
      score: 0,
      reason: 'The stop was moved further away after entry: the trade’s risk grew.',
      mistakes: ['moved-stop-away'],
    });
  else if (trade.exitReason === 'rule-breach')
    add('management', { score: 0, reason: 'Closed by the account’s rules, not by the plan.' });
  else {
    const verdict: Verdict = { score: 1, reason: 'Managed as planned.' };
    const firstMove = trade.stopMoves.find(
      (move) => Math.abs(move.to - entry) <= 2 * tick || move.reason === 'break-even',
    );
    if (firstMove && risk > 0) {
      const before = excursion(market, trade.openedAt, indexAtTime(market.base, firstMove.at - 1), trade.direction);
      const reached = before ? Math.max(0, (before.favourable - entry) * s) / risk : 0;
      if (reached < 1) {
        verdict.score = 0.6;
        verdict.reason = `Moved to break-even at ${reached.toFixed(1)} R, before the trade had room to work.`;
        verdict.mistakes = ['early-break-even'];
      }
    }
    if (
      trade.exitReason === 'manual' &&
      finalTarget !== null &&
      plannedR !== null &&
      trade.rMultiple < plannedR * 0.5
    ) {
      // Hindsight check: did price go on to the target before it would have reached the stop?
      const after = indexAtTime(market.base, trade.closedAt);
      for (let index = Math.max(0, after); index <= market.endIndex; index++) {
        const hitStop = long ? market.base.l[index]! <= trade.finalStop : market.base.h[index]! >= trade.finalStop;
        const hitTarget = long ? market.base.h[index]! >= finalTarget : market.base.l[index]! <= finalTarget;
        if (hitStop) break;
        if (hitTarget) {
          verdict.score *= 0.5;
          verdict.reason = `Closed by hand at ${trade.rMultiple.toFixed(1)} R; price went on to the target at ${price(finalTarget)} without touching the stop.`;
          verdict.mistakes = [...(verdict.mistakes ?? []), 'early-exit'];
          break;
        }
      }
    }
    add('management', verdict);
  }

  const known = checks.filter((check) => check.result !== 'unknown');
  const weightSum = known.reduce((sum, check) => sum + check.weight, 0);
  const total =
    weightSum > 0
      ? Math.round((known.reduce((sum, check) => sum + check.score * check.weight, 0) * 100) / weightSum)
      : 0;
  const win = trade.netPnl > 0;
  const good = total >= GOOD_PROCESS;
  const quadrant: OutcomeQuadrant = good
    ? win
      ? 'good-process-win'
      : 'good-process-loss'
    : win
      ? 'poor-process-win'
      : 'poor-process-loss';

  return {
    tradeId: trade.id,
    market: trade.market,
    process: { total, basis: setup ? 'ground-truth' : 'account', checks },
    rMultiple: trade.rMultiple,
    plannedR,
    win,
    quadrant,
    mistakes: [...mistakes],
    keyMoments: [...(setup?.moments ?? []), ...tradeMoments(trade, price)].sort((a, b) => a.time - b.time),
    conceptIds: market.ref.type === 'scenario' ? [market.ref.conceptId] : [],
  };
}

const EXIT_LABELS: Record<ClosedTrade['exitReason'], string> = {
  'stop-loss': 'Stopped out',
  'take-profit': 'Final target filled',
  manual: 'Closed by hand',
  'time-stop': 'Closed on time',
  'break-even': 'Stopped at break-even',
  'trailing-stop': 'Trailing stop filled',
  'rule-breach': 'Closed by the account’s rules',
  'session-end': 'Closed at the end of the market',
};

function tradeMoments(trade: ClosedTrade, price: (value: number) => string): KeyMoment[] {
  const moments: KeyMoment[] = [
    {
      time: trade.openedAt,
      label: `Your ${trade.direction} at ${price(trade.averageEntry)}, stop ${price(trade.initialStop)}.`,
      annotationIds: [],
      price: trade.averageEntry,
      kind: 'trade',
    },
  ];
  for (const move of trade.stopMoves)
    moments.push({
      time: move.at,
      label: `${move.reason === 'break-even' ? 'Stop to break-even' : 'Stop moved'}: ${price(move.from)} → ${price(move.to)}.`,
      annotationIds: [],
      price: move.to,
      kind: 'trade',
    });
  trade.exits.forEach((fill, index) => {
    const last = index === trade.exits.length - 1;
    moments.push({
      time: fill.time,
      label: last
        ? `${EXIT_LABELS[trade.exitReason]} at ${price(fill.price)}: ${trade.rMultiple >= 0 ? '+' : ''}${trade.rMultiple.toFixed(2)} R.`
        : `Target ${index + 1} filled at ${price(fill.price)}.`,
      annotationIds: [],
      price: fill.price,
      kind: 'trade',
    });
  });
  return moments;
}
