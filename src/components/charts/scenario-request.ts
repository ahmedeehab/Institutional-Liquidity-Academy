/**
 * The scenario client as the app calls it: every request also forwards the worker's status into the workers store
 * (the platform layer may not import stores). Concept pages, the Learning Lab and the simulator all go through here,
 * so the store's status covers every page that generates markets.
 */

import type { ScenarioBundle } from '@/engines/scenario';
import type { ExampleCell, ScenarioInputs } from '@/engines/scenario/examples';
import { useWorkersStore } from '@/stores/workers-store';
import {
  generateScenarioOnce,
  onScenarioWorkerStatus,
  requestScenario as requestFromClient,
} from '@/workers/scenario-client';

let reporting = false;

/** Forwards the scenario worker's status into the workers store, once per page load. */
function reportWorkerStatus() {
  if (reporting) return;
  reporting = true;
  let lastError: string | null = null;
  onScenarioWorkerStatus((status) => {
    const workers = useWorkersStore.getState();
    workers.setReady('scenario', status.ready);
    if (status.error && status.error !== lastError) workers.reportError('scenario', status.error);
    lastError = status.error;
  });
}

/** Generates (or returns the cached) scenario for one example cell, in the scenario worker. */
export function requestScenario(cell: ExampleCell, inputs: ScenarioInputs): Promise<ScenarioBundle> {
  reportWorkerStatus();
  return requestFromClient(cell, inputs);
}

/** Generates a scenario in the scenario worker without caching it (playbook scans play many markets once each). */
export function requestScenarioOnce(cell: ExampleCell, inputs: ScenarioInputs): Promise<ScenarioBundle> {
  reportWorkerStatus();
  return generateScenarioOnce(cell, inputs);
}
