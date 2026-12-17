/**
 * Simulator statistics: sessions by mode and outcome from the session records, trades from the learning record (each
 * closed trade is a statement with its R and process score). Trades of deleted sessions are left out here, though
 * they still count as mastery evidence.
 */

import { outcomeOf, wilson } from '../statistics/summary';
import { dayOf, isoWeekOf } from './dates';
import type { SimSessionInput } from './inputs';
import { GOOD_PROCESS } from './periods';
import type { LearningStatement, SimStats, SimTradeFact } from './types';

const WEEKS_SHOWN = 12;

/** The simulator's trades from the learning record, oldest first. */
export function simTrades(
  statements: readonly LearningStatement[],
  sessions: ReadonlyMap<string, SimSessionInput> | null = null,
): SimTradeFact[] {
  const trades: SimTradeFact[] = [];
  for (const statement of statements) {
    if (statement.verb !== 'traded' || statement.objectType !== 'trade') continue;
    const [prefix, sessionId, tradeId] = statement.objectId.split(':');
    if (prefix !== 'sim' || !sessionId || !tradeId) continue;
    const session = sessions?.get(sessionId);
    if (sessions && !session) continue;
    const response = statement.result.response as { rMultiple?: unknown } | null;
    const r = typeof response?.rMultiple === 'number' ? response.rMultiple : 0;
    trades.push({
      sessionId,
      tradeId,
      mode: session?.mode ?? 'unknown',
      conceptIds: statement.conceptIds,
      archetype: statement.context.archetype,
      condition: statement.context.condition,
      rMultiple: r,
      process: statement.result.score === null ? null : Math.round(statement.result.score * 100),
      closedAt: statement.at,
      followedPlan: null,
    });
  }
  return trades.sort((a, b) => a.closedAt - b.closedAt);
}

/** The longest run of consecutive trades taken with a good process (trades the market could not judge are skipped). */
export function disciplineRun(trades: readonly SimTradeFact[]): number {
  let run = 0;
  let best = 0;
  for (const trade of trades) {
    if (trade.process === null) continue;
    run = trade.process >= GOOD_PROCESS ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function simulatorStats(
  sessions: readonly SimSessionInput[],
  statements: readonly LearningStatement[],
  zone: string,
): SimStats {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const trades = simTrades(statements, byId);
  const byMode: SimStats['byMode'] = {};
  for (const session of sessions) {
    const cell = (byMode[session.mode] ??= { sessions: 0, trades: 0, netR: 0 });
    cell.sessions++;
  }
  const quadrants = { earned: 0, normalLoss: 0, lucky: 0, poor: 0 };
  let wins = 0;
  let netR = 0;
  let processSum = 0;
  let processCount = 0;
  let good = 0;
  const weeks = new Map<string, { sum: number; count: number }>();
  for (const trade of trades) {
    const cell = (byMode[trade.mode] ??= { sessions: 0, trades: 0, netR: 0 });
    cell.trades++;
    cell.netR += trade.rMultiple;
    netR += trade.rMultiple;
    const win = outcomeOf(trade.rMultiple) === 'win';
    if (win) wins++;
    if (trade.process === null) continue;
    processSum += trade.process;
    processCount++;
    const goodProcess = trade.process >= GOOD_PROCESS;
    if (goodProcess) good++;
    if (goodProcess && win) quadrants.earned++;
    else if (goodProcess) quadrants.normalLoss++;
    else if (win) quadrants.lucky++;
    else quadrants.poor++;
    const week = isoWeekOf(dayOf(trade.closedAt, zone));
    const bucket = weeks.get(week) ?? { sum: 0, count: 0 };
    bucket.sum += trade.process;
    bucket.count++;
    weeks.set(week, bucket);
  }
  const processByWeek = [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-WEEKS_SHOWN)
    .map(([week, bucket]) => ({ week, average: Math.round(bucket.sum / bucket.count), trades: bucket.count }));
  return {
    sessions: sessions.length,
    endedSessions: sessions.filter((session) => session.status === 'ended').length,
    byMode,
    trades: trades.length,
    wins,
    winRate: trades.length > 0 ? wilson(wins, trades.length) : null,
    expectancyR: trades.length > 0 ? netR / trades.length : null,
    netR,
    averageProcess: processCount > 0 ? Math.round(processSum / processCount) : null,
    goodProcess: good,
    quadrants,
    bestDisciplineRun: disciplineRun(trades),
    challengesPassed: sessions.filter((session) => session.result?.challengeStatus === 'passed').length,
    challengesFailed: sessions.filter((session) => session.result?.challengeStatus === 'failed').length,
    gauntletsFinished: sessions.filter((session) => session.mode === 'gauntlet' && session.status === 'ended').length,
    playbookSessions: sessions.filter((session) => Boolean(session.config.playbook)).length,
    processByWeek,
  };
}
