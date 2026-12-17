/**
 * The playbook gate's state at the ticket (R66): what is ticked, and whether the entry goes in against the plan. Kept
 * apart from the gate's component, which loads only in sessions traded by a playbook.
 */

import type { PlaybookDefinition, PlaybookTradeCheck } from '@/engines/playbook/types';

export interface GateState {
  ticks: Record<string, boolean>;
  /** Place the entry with the checklist incomplete. */
  override: boolean;
}

export const EMPTY_GATE: GateState = { ticks: {}, override: false };

/** Why the ticket refuses an entry, or null when the gate is open. */
export function gateRefusal(definition: PlaybookDefinition, gate: GateState): string | null {
  const items = definition.checklist;
  const ticked = items.filter((item) => gate.ticks[item.id] === true).length;
  if (ticked === items.length || gate.override) return null;
  return `Tick the playbook’s checklist first (${ticked} of ${items.length}), or choose to place the trade against the plan.`;
}

/** A trade's check: the one kept with the order of its first entry fill. */
export function checkOfTrade(
  checks: Readonly<Record<string, PlaybookTradeCheck>> | undefined,
  trade: { entries: readonly { orderId: string }[] },
): PlaybookTradeCheck | null {
  const orderId = trade.entries[0]?.orderId;
  return orderId === undefined ? null : (checks?.[orderId] ?? null);
}

/** Whether a check says the trade followed the plan: the checklist complete and no rule broken. */
export const followedPlan = (check: PlaybookTradeCheck) => !check.override && check.verdict !== 'fail';
