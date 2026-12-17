/**
 * Playbooks and the journal: a journal entry read as a feature snapshot (what it records; the rest is unknown), and
 * each version's statistics from the entries linked to it, by source (Blueprint §18.5).
 */

import { zoneOffsetAt } from '../core/zones';
import { newYorkMinute, NEW_YORK } from '../journal/derive';
import { checklistCompliance, isCountable, samplesOf } from '../journal/samples';
import type { JournalContext, JournalEntryData, JournalEntryLike, JournalPlan } from '../journal/types';
import { breakdown, MIN_SAMPLE } from '../statistics/analytics';
import { outcomeOf, wilson } from '../statistics/summary';
import type { TradeSample } from '../statistics/types';
import { evaluatePlaybook } from './evaluate';
import { weekdayId, windowsAt } from './clock';
import type { FeatureSnapshot, PlaybookDefinition, PlaybookEvaluation, StatSource, VersionStats } from './types';

const DAY_MS = 86_400_000;

/** The New York weekday (0 = Sunday) of an instant, with daylight saving. */
function newYorkWeekday(time: number): number {
  const local = time + zoneOffsetAt(time, NEW_YORK);
  return (((Math.floor(local / DAY_MS) + 4) % 7) + 7) % 7;
}

/** The parts of an entry the rules can read (an entry, or the editor's form as it is being filled in). */
export type JournalRuleInput = Pick<JournalEntryData, 'direction' | 'openedAt' | 'riskPercent' | 'conceptIds'> & {
  context: Pick<
    JournalContext,
    'conditions' | 'htfBias' | 'triggerClassification' | 'pdArray' | 'entryTiming' | 'stopPlacement'
  >;
  plan: Pick<JournalPlan, 'plannedR'>;
};

/** What a journal entry records, as features; what it does not record stays unknown. */
export function journalSnapshot(entry: JournalRuleInput): FeatureSnapshot {
  const { context } = entry;
  const long = entry.direction === 'long';
  const snapshot: FeatureSnapshot = {
    'trade.direction': entry.direction,
    'time.weekday': weekdayId(newYorkWeekday(entry.openedAt)),
    'entry.windows': windowsAt(newYorkMinute(entry.openedAt)),
    'condition.labels': context.conditions.length > 0 ? [...context.conditions] : null,
    'take.class': context.triggerClassification,
    'entry.pdArrays': context.pdArray ? [context.pdArray] : null,
    'risk.plannedR': entry.plan.plannedR,
    'risk.percent': entry.riskPercent,
    'setup.concepts': entry.conceptIds.length > 0 ? [...entry.conceptIds] : null,
  };
  if (context.htfBias) {
    snapshot['htf.bias'] = context.htfBias;
    snapshot['htf.withBias'] = context.htfBias === (long ? 'bullish' : 'bearish');
  }
  if (context.entryTiming) snapshot['entry.afterConfirmation'] = context.entryTiming === 'after-confirmation';
  if (context.stopPlacement === 'beyond-sweep' || context.stopPlacement === 'inside-sweep')
    snapshot['risk.stopBeyondSweep'] = context.stopPlacement === 'beyond-sweep';
  return snapshot;
}

/** An entry against its version's rules. */
export function journalEvaluation(entry: JournalRuleInput, definition: PlaybookDefinition): PlaybookEvaluation {
  return evaluatePlaybook(definition, journalSnapshot(entry));
}

/** The journal source of an entry: its kind, with ideas left out (they have no result). */
export function statSourceOf(entry: JournalEntryLike): StatSource | null {
  if (entry.kind === 'live') return 'live';
  if (entry.kind === 'backtest') return 'backtest';
  if (entry.kind === 'sim') return 'sim';
  return null;
}

function statsOf(
  versionId: string,
  source: StatSource,
  entries: readonly JournalEntryLike[],
  samples: readonly TradeSample[],
  definition: PlaybookDefinition | null,
): VersionStats {
  const closed = samples.length;
  const wins = samples.filter((sample) => outcomeOf(sample.rMultiple) === 'win').length;
  const totalR = samples.reduce((sum, sample) => sum + sample.rMultiple, 0);
  const shares = entries
    .map((entry) => checklistCompliance(entry.plan.checklist))
    .filter((share): share is number => share !== null);
  let judged = 0;
  let passed = 0;
  if (definition)
    for (const entry of entries) {
      const verdict = journalEvaluation(entry, definition).verdict;
      if (verdict === 'unknown') continue;
      judged++;
      if (verdict === 'pass') passed++;
    }
  const grouped = (dimension: 'condition' | 'session') =>
    Object.fromEntries(
      breakdown(samples, dimension, MIN_SAMPLE).rows.map((row) => [
        row.key,
        { n: row.n, winRate: row.stats ? row.stats.winRate : null },
      ]),
    );
  return {
    versionId,
    source,
    n: closed,
    winRate: closed >= MIN_SAMPLE ? wilson(wins, closed) : null,
    expectancyR: closed > 0 ? Math.round((totalR / closed) * 100) / 100 : null,
    checklist: shares.length > 0 ? Math.round(shares.reduce((sum, share) => sum + share, 0) / shares.length) : null,
    rules: judged > 0 ? Math.round((passed / judged) * 100) : null,
    byCondition: grouped('condition'),
    bySession: grouped('session'),
  };
}

/**
 * A version's figures from the journal, one row per source that has entries: trades counted once closed with a result;
 * rates shown from ten trades (MIN_SAMPLE); checklist compliance and rule compliance over every linked entry.
 */
export function versionStatsFromJournal(
  versionId: string,
  entries: readonly JournalEntryLike[],
  definition: PlaybookDefinition | null,
  timeZone: string,
): VersionStats[] {
  const linked = entries.filter((entry) => entry.plan.playbookVersionId === versionId);
  const out: VersionStats[] = [];
  for (const source of ['live', 'backtest', 'sim'] as const) {
    const group = linked.filter((entry) => statSourceOf(entry) === source);
    if (group.length === 0) continue;
    out.push(statsOf(versionId, source, group, samplesOf(group.filter(isCountable), timeZone), definition));
  }
  return out;
}
