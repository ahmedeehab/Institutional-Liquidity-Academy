'use client';

import { useEffect, useState } from 'react';
import type { ScenarioBundle } from '@/engines/scenario';
import { exampleKey, type ExampleCell, type ScenarioInputs } from '@/engines/scenario/examples';
import { requestScenario } from './scenario-request';

export type ScenarioState =
  | { status: 'loading'; bundle: ScenarioBundle | null }
  | { status: 'ready'; bundle: ScenarioBundle }
  | { status: 'error'; bundle: ScenarioBundle | null; message: string };

interface Settled {
  key: string;
  bundle: ScenarioBundle | null;
  error: string | null;
}

/**
 * Generates the scenario for one example cell. The previous chart stays on screen while the next one loads:
 * loading is derived from the cell key, so state is only set when a result arrives.
 */
export function useScenario(cell: ExampleCell | null, inputs: ScenarioInputs): ScenarioState {
  const [settled, setSettled] = useState<Settled>({ key: '', bundle: null, error: null });
  const cellKey = cell ? exampleKey(cell) : '';

  useEffect(() => {
    if (!cell) return;
    let cancelled = false;
    requestScenario(cell, inputs).then(
      (bundle) => {
        if (!cancelled) setSettled({ key: cellKey, bundle, error: null });
      },
      (error: unknown) => {
        if (!cancelled)
          setSettled((previous) => ({
            key: cellKey,
            bundle: previous.bundle,
            error: error instanceof Error ? error.message : String(error),
          }));
      },
    );
    return () => {
      cancelled = true;
    };
    // The cell key captures every input that changes the scenario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cellKey]);

  if (settled.key !== cellKey) return { status: 'loading', bundle: settled.bundle };
  if (settled.error !== null) return { status: 'error', bundle: settled.bundle, message: settled.error };
  return settled.bundle ? { status: 'ready', bundle: settled.bundle } : { status: 'loading', bundle: null };
}
