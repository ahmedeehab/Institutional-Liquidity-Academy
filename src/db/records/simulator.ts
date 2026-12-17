/**
 * Simulator sessions (header records) and their event logs.
 */

import type { Percent, RMultiple, SimSessionId, UtcMs } from '@/engines/core';
import type {
  ChallengeStatus,
  SimEventEnvelope,
  SimSessionConfig,
  SimSnapshot,
  SimulatorMode,
} from '@/engines/execution';
import type { PlaybookTradeCheck } from '@/engines/playbook/types';
import type { ProfileScoped } from './base';

export interface SimSessionResult {
  netR: RMultiple;
  netPnl: number;
  trades: number;
  wins: number;
  maxDrawdown: number;
  /** Mean process score of the trades scored so far (null before the first). */
  averageProcess: Percent | null;
  /**
   * Process score of each closed trade, by trade id (null: the market could not judge it), so a resumed session keeps
   * the scores of trades closed before the reload. Absent in sessions saved before v0.10.1.
   */
  processScores?: Record<string, Percent | null>;
  /**
   * With a playbook (v0.12.0): the ticket's check of each entry, by its order id, kept as the session goes so a
   * resumed session and the debrief have them. Absent without a playbook and in older sessions.
   */
  playbookChecks?: Record<string, PlaybookTradeCheck>;
  challengeStatus: ChallengeStatus | null;
  /** Markets played (opened) of the session's markets. */
  marketsPlayed: number;
  endBalance: number;
}

export interface SimSessionRecord extends ProfileScoped {
  id: SimSessionId;
  mode: SimulatorMode;
  name: string;
  config: SimSessionConfig;
  status: 'running' | 'paused' | 'ended';
  lastSeq: number;
  snapshot: SimSnapshot | null;
  result: SimSessionResult | null;
  endedAt: UtcMs | null;
}

export type SimEventRecord = SimEventEnvelope;
