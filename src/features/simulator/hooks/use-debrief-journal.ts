'use client';

/**
 * The debrief's journal capture: which of the session's trades are already in the journal (live, so a capture in
 * another tab shows), and adding one or all of them. Needs a profile: sessions kept in a tab's memory cannot be
 * journaled.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { toast } from 'sonner';
import { getRepositories } from '@/db/client';
import { dbErrorMessage, toDbError } from '@/db/errors';
import { useProfileStore } from '@/stores/profile-store';
import type { LoadedDebrief } from '../lib/debrief';
import { checkOfTrade } from '../lib/gate';

export interface DebriefJournal {
  /** False without a profile (journal entries live in a profile). */
  available: boolean;
  /** Journal entry ids by trade id. */
  captured: ReadonlyMap<string, string>;
  pending: ReadonlySet<string>;
  add: (index: number) => Promise<void>;
  addAll: () => Promise<void>;
}

export function useDebriefJournal(loaded: LoadedDebrief, sessionId: string): DebriefJournal {
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const timeZone = useProfileStore((state) => state.profile?.preferences.displayTimeZone ?? 'UTC');
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const entries = useLiveQuery(
    () => (profileId ? getRepositories().journal.bySimSession(profileId, sessionId) : Promise.resolve([])),
    [profileId, sessionId],
    [],
  );
  const captured = new Map<string, string>();
  for (const entry of entries ?? [])
    if (entry.source.type === 'simulator') captured.set(entry.source.tradeId, entry.id);

  const { state, debrief, markets, scenarioRefs } = loaded;
  const capture = async (index: number) => {
    const trade = state.trades[index];
    if (!profileId || !trade) return null;
    const ref = state.config.markets[trade.market];
    // The capture (context, snapshot, entry) loads with the first tap.
    const { journalTrade } = await import('../lib/journal');
    return journalTrade({
      profileId,
      sessionId,
      sessionName: state.config.name,
      trade,
      evaluation: debrief.evaluations[index] ?? null,
      market: markets[trade.market] ?? null,
      scenario: scenarioRefs[trade.market] ?? null,
      kind: ref?.type === 'dataset' ? 'backtest' : 'sim',
      currency: state.config.account.currency,
      timeZone,
      playbook: state.config.playbook
        ? {
            id: state.config.playbook.playbookId,
            versionId: state.config.playbook.versionId,
            checklist: checkOfTrade(loaded.record.result?.playbookChecks, trade)?.ticks ?? {},
          }
        : null,
    });
  };
  const mark = (ids: string[], on: boolean) =>
    setPending((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  return {
    available: profileId !== null,
    captured,
    pending,
    add: async (index) => {
      const trade = state.trades[index];
      if (!trade || pending.has(trade.id)) return;
      mark([trade.id], true);
      try {
        const result = await capture(index);
        if (result)
          toast.success(
            result.created ? `Trade ${index + 1} added to the journal` : `Trade ${index + 1} is already in the journal`,
          );
      } catch (cause) {
        toast.error(dbErrorMessage(toDbError(cause).code));
      } finally {
        mark([trade.id], false);
      }
    },
    addAll: async () => {
      const waiting = state.trades
        .map((trade, index) => ({ trade, index }))
        .filter(({ trade }) => !captured.has(trade.id));
      if (waiting.length === 0) return;
      mark(
        waiting.map(({ trade }) => trade.id),
        true,
      );
      let added = 0;
      try {
        for (const { index, trade } of waiting) {
          const result = await capture(index);
          if (result?.created) added++;
          mark([trade.id], false);
        }
        toast.success(`${added} ${added === 1 ? 'trade' : 'trades'} added to the journal`);
      } catch (cause) {
        toast.error(dbErrorMessage(toDbError(cause).code));
      } finally {
        mark(
          waiting.map(({ trade }) => trade.id),
          false,
        );
      }
    },
  };
}
