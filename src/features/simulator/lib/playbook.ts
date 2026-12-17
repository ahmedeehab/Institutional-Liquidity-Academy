/**
 * Trading by a playbook in the simulator (Blueprint §18.6, R66): the versions a session can trade by, the ticket's
 * reading of the market for the version's rules (never past the clock), and the check kept with each entry.
 */

import { getRepositories } from '@/db/client';
import type { ProfileId, Side } from '@/engines/core';
import type { SimPlaybookRef, SimState } from '@/engines/execution/events';
import type { Market } from '@/engines/execution/market';
import { currentQuote } from '@/engines/execution/session';
import type { OrderIntent } from '@/engines/execution/types';
import type { GradingParams } from '@/engines/grading/types';
import { checklistShare } from '@/engines/playbook/checklist';
import { describeCondition, describeNegated, type ConceptTitle } from '@/engines/playbook/describe';
import { evaluatePlaybook } from '@/engines/playbook/evaluate';
import { readMarket, type PlanAt } from '@/engines/playbook/reading';
import type { PlaybookDefinition, PlaybookEvaluation, PlaybookTradeCheck } from '@/engines/playbook/types';

/** The playbooks a session can trade by: the profile's live, unarchived ones with a saved version, at that version. */
export async function sessionPlaybookOptions(profileId: ProfileId): Promise<SimPlaybookRef[]> {
  const playbooks = await getRepositories().playbooks.list(profileId);
  return playbooks
    .filter((playbook) => playbook.status !== 'archived' && playbook.currentVersionId !== null)
    .map((playbook) => ({
      playbookId: playbook.id,
      versionId: playbook.currentVersionId!,
      version: playbook.currentVersion,
      name: playbook.name,
    }));
}

/** The version's definition; null when it is no longer on this device (another profile, or a restored backup). */
export async function sessionPlaybook(versionId: string): Promise<PlaybookDefinition | null> {
  return (await getRepositories().playbooks.version(versionId))?.definition ?? null;
}

/** The trade the ticket describes, at the clock: what the rules judge (missing prices are left unknown). */
export function ticketPlan(side: Side, intent: OrderIntent | null, state: SimState, market: Market): PlanAt {
  const quote = currentQuote(state, market);
  const long = side === 'buy';
  const targets = intent?.targets ?? [];
  return {
    direction: long ? 'long' : 'short',
    time: state.now,
    entry: intent?.price ?? (long ? quote.ask : quote.bid),
    stop: intent?.stopLoss ?? null,
    target: targets.length > 0 ? targets[targets.length - 1]!.price : null,
    riskPercent: intent?.sizing.mode === 'risk-percent' ? intent.sizing.riskPercent : null,
    // Trades already closed in this market (a challenge's trading day), the one being placed not counted.
    tradesToday: state.trades.filter((trade) => trade.market === state.marketIndex).length,
  };
}

/** The version's rules on the market as it stands at the clock; null when the library has no rubric to read it with. */
export function ticketEvaluation(
  definition: PlaybookDefinition,
  market: Market,
  plan: PlanAt,
  params: GradingParams | null,
): PlaybookEvaluation | null {
  if (!params) return null;
  const ref = market.ref;
  const reading = readMarket(market, plan, {
    params,
    conceptIds: ref.type === 'scenario' ? [ref.conceptId] : [],
    conditions: ref.type === 'scenario' ? [ref.condition] : null,
    hindsight: false,
  });
  return evaluatePlaybook(definition, reading.snapshot);
}

/** What the ticket keeps with an entry: the checklist as ticked and the rules' verdict at the moment. */
export function tradeCheck(input: {
  ref: SimPlaybookRef;
  definition: PlaybookDefinition;
  ticks: Readonly<Record<string, boolean>>;
  evaluation: PlaybookEvaluation | null;
  at: number;
  conceptTitle?: ConceptTitle;
}): Omit<PlaybookTradeCheck, 'orderId'> {
  const { definition, evaluation } = input;
  const ticks = Object.fromEntries(definition.checklist.map((item) => [item.id, input.ticks[item.id] === true]));
  const share = definition.checklist.length > 0 ? (checklistShare(definition.checklist, ticks) ?? 0) : null;
  const failed = (evaluation?.failures ?? []).map((leaf) =>
    leaf.section === 'invalidation'
      ? `Cancelled: ${describeCondition(leaf.condition, input.conceptTitle)}`
      : leaf.negated
        ? describeNegated(leaf.condition, input.conceptTitle)
        : describeCondition(leaf.condition, input.conceptTitle),
  );
  return {
    versionId: input.ref.versionId,
    at: input.at,
    ticks,
    checklist: share,
    verdict: evaluation?.verdict ?? 'unknown',
    failed,
    unknown: evaluation?.unknowns.length ?? 0,
    override: definition.checklist.some((item) => ticks[item.id] !== true),
  };
}
