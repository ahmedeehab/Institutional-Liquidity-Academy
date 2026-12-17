/**
 * Pattern-recognition drills: short, focused runs of the Learning Lab with fixed settings. A drill is a link into the
 * lab player; its best score is the best finished run with the same lab, scope, level and condition.
 */

import type { LabRunRecord } from '@/db/records';
import type { MarketCondition } from '@/engines/core';
import type { LabId, LabLevel } from '@/engines/lab/types';

export interface Drill {
  id: string;
  title: string;
  summary: string;
  lab: LabId;
  scope: string;
  level: LabLevel;
  condition: MarketCondition | null;
  rounds: 5 | 10;
}

export const DRILLS: Drill[] = [
  {
    id: 'classification-sprint',
    title: 'Classification sprint',
    summary: 'Ten markets from every library: sweep, grab, reclaim, breakout or hybrid?',
    lab: 'classify',
    scope: 'all',
    level: 'standard',
    condition: null,
    rounds: 10,
  },
  {
    id: 'pool-mapper',
    title: 'Pool mapper',
    summary: 'Mark the buy-side and sell-side pools before they are run.',
    lab: 'map',
    scope: 'library:liquidity',
    level: 'foundation',
    condition: null,
    rounds: 5,
  },
  {
    id: 'structure-reader',
    title: 'Structure reader',
    summary: 'Internal and external breaks, weak and strong swings: read the take on price action charts.',
    lab: 'classify',
    scope: 'library:price-action',
    level: 'foundation',
    condition: null,
    rounds: 5,
  },
  {
    id: 'inducement-spotter',
    title: 'Inducement spotter',
    summary: 'Find the bait in front of the point of interest and call the run.',
    lab: 'classify',
    scope: 'library:inducement',
    level: 'standard',
    condition: null,
    rounds: 5,
  },
  {
    id: 'session-clock',
    title: 'Session clock',
    summary: 'Sessions, killzones, the Judas swing and SMT: call the draw after the session run.',
    lab: 'draw',
    scope: 'library:sessions',
    level: 'standard',
    condition: null,
    rounds: 5,
  },
  {
    id: 'draw-caller',
    title: 'Draw caller',
    summary: 'Ten markets: where is price going next, and where is the read wrong?',
    lab: 'draw',
    scope: 'all',
    level: 'standard',
    condition: null,
    rounds: 10,
  },
  {
    id: 'trade-planner',
    title: 'Trade planner',
    summary: 'Entry, stop and target for the entry models, scored against the generated plan.',
    lab: 'plan',
    scope: 'library:entry-models',
    level: 'standard',
    condition: null,
    rounds: 5,
  },
  {
    id: 'a-plus-grader',
    title: 'A+ grader',
    summary: 'Grade A+ setups factor by factor against the house rubric.',
    lab: 'grade',
    scope: 'library:a-plus-models',
    level: 'institutional',
    condition: null,
    rounds: 5,
  },
  {
    id: 'news-day',
    title: 'News day',
    summary: 'Read takes printed by a release: classify them once the candle has closed.',
    lab: 'classify',
    scope: 'all',
    level: 'institutional',
    condition: 'news',
    rounds: 5,
  },
  {
    id: 'volatile-tape',
    title: 'Volatile tape',
    summary: 'Map the pools in a volatile market, where wicks overlap and levels blur.',
    lab: 'map',
    scope: 'all',
    level: 'institutional',
    condition: 'volatile',
    rounds: 5,
  },
];

export function drillById(id: string | null): Drill | null {
  return DRILLS.find((drill) => drill.id === id) ?? null;
}

/** The lab player's query for a drill (a fresh seed each time). */
export function drillQuery(drill: Drill, seed: number) {
  return {
    lab: drill.lab,
    scope: drill.scope,
    level: drill.level,
    ...(drill.condition ? { condition: drill.condition } : {}),
    rounds: String(drill.rounds),
    seed: String(seed),
  };
}

/** True when a finished run was played with a drill's settings. */
export function runMatchesDrill(run: LabRunRecord, drill: Drill): boolean {
  const scope =
    run.settings.scope.kind === 'all'
      ? 'all'
      : run.settings.scope.kind === 'library'
        ? `library:${run.settings.scope.library}`
        : `concept:${run.settings.scope.concept}`;
  return (
    run.settings.lab === drill.lab &&
    scope === drill.scope &&
    run.settings.level === drill.level &&
    (run.settings.condition ?? null) === drill.condition
  );
}
