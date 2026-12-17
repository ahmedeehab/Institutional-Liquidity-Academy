'use client';

import { useEffect, useState } from 'react';
import type { LabRunSettings } from '@/engines/lab/types';
import { requestScenario } from '@/components/charts/scenario-request';
import { prepareRound, type LabCatalog, type PreparedRound } from '../lib/rounds';
import { scopeToParam } from '../lib/settings';

export type RoundState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; prepared: PreparedRound }
  | { status: 'error'; message: string };

const settingsKey = (settings: LabRunSettings) =>
  [settings.lab, scopeToParam(settings.scope), settings.level, settings.condition ?? '', settings.seed].join('|');

/**
 * Generates the market for round `round` and builds its task (in the scenario worker), then quietly prepares the
 * next round so it is ready when the learner gets there.
 */
export function usePreparedRound(
  settings: LabRunSettings | null,
  catalog: LabCatalog | null,
  round: number | null,
): RoundState {
  const key = settings && catalog && round !== null ? `${settingsKey(settings)}#${round}` : '';
  const [settled, setSettled] = useState<{ key: string; prepared: PreparedRound | null; error: string | null }>({
    key: '',
    prepared: null,
    error: null,
  });

  useEffect(() => {
    if (!settings || !catalog || round === null) return;
    let cancelled = false;
    prepareRound(settings, catalog, round, requestScenario)
      .then((prepared) => {
        if (cancelled) return;
        setSettled({
          key,
          prepared,
          error: prepared ? null : 'None of the markets drawn for this round could hold the exercise.',
        });
        // Warm the next round's market while this one is played.
        if (prepared && round + 1 < settings.rounds)
          void prepareRound(settings, catalog, round + 1, requestScenario).catch(() => undefined);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setSettled({ key, prepared: null, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
    // The key captures the settings, the catalog's presence and the round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key) return { status: 'idle' };
  if (settled.key !== key) return { status: 'loading' };
  if (settled.prepared) return { status: 'ready', prepared: settled.prepared };
  return { status: 'error', message: settled.error ?? 'The round could not be prepared.' };
}
