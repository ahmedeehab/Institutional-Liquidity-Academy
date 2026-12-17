/**
 * Browser access to the scenario generator: one shared worker, an in-memory LRU cache and a main-thread
 * fallback where workers are unavailable. Same cell in, same chart out (see engines/scenario/examples).
 *
 * Shared by every feature that shows a generated chart (concept pages today; quizzes, drills and the simulator
 * next), so it lives in the platform layer. It reports its status through `onScenarioWorkerStatus`; the app calls it
 * through `components/charts/scenario-request.ts`, which forwards that into the workers store, since this layer may
 * not import stores.
 */

import type { ScenarioBundle } from '@/engines/scenario';
import { exampleKey, type ExampleCell, type ScenarioInputs } from '@/engines/scenario/examples';
import type { WorkerRequest, WorkerResponse } from './scenario-worker';

const CACHE_SIZE = 12;
const cache = new Map<string, Promise<ScenarioBundle>>();
let worker: Worker | null | undefined;
let nextId = 1;
const pending = new Map<number, { resolve: (bundle: ScenarioBundle) => void; reject: (error: Error) => void }>();

export interface ScenarioWorkerStatus {
  /** True while a worker is running; false before the first request and after a fallback to the main thread. */
  ready: boolean;
  /** Generation runs on the main thread because the worker could not start. */
  fallback: boolean;
  /** The last failure (worker start-up or a generation error), if any. */
  error: string | null;
}

let status: ScenarioWorkerStatus = { ready: false, fallback: false, error: null };
const listeners = new Set<(status: ScenarioWorkerStatus) => void>();

function setStatus(patch: Partial<ScenarioWorkerStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener(status);
}

/** Subscribes to worker status changes; the listener is called at once with the current status. */
export function onScenarioWorkerStatus(listener: (status: ScenarioWorkerStatus) => void): () => void {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./scenario-worker.ts', import.meta.url), {
      type: 'module',
      name: 'scenario-generator',
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const entry = pending.get(event.data.id);
      if (!entry) return;
      pending.delete(event.data.id);
      if (event.data.ok) entry.resolve(event.data.bundle);
      else entry.reject(new Error(event.data.message));
    };
    worker.onerror = () => {
      // A worker that cannot start (old browser, blocked by policy) falls back to the main thread.
      for (const entry of pending.values()) entry.reject(new Error('worker-failed'));
      pending.clear();
      worker?.terminate();
      worker = null;
      setStatus({ ready: false, fallback: true, error: 'The scenario worker could not start.' });
    };
    setStatus({ ready: true, fallback: false });
  } catch {
    worker = null;
    setStatus({ ready: false, fallback: true, error: 'Web workers are not available.' });
  }
  return worker;
}

async function generateOnMainThread(cell: ExampleCell, inputs: ScenarioInputs): Promise<ScenarioBundle> {
  const [{ generateScenario }, { exampleRequest }] = await Promise.all([
    import('@/engines/scenario/generate'),
    import('@/engines/scenario/examples'),
  ]);
  const result = generateScenario(exampleRequest(cell, inputs));
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function generate(cell: ExampleCell, inputs: ScenarioInputs): Promise<ScenarioBundle> {
  const active = getWorker();
  if (!active) return generateOnMainThread(cell, inputs);
  const id = nextId++;
  return new Promise<ScenarioBundle>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    active.postMessage({ id, cell, inputs } satisfies WorkerRequest);
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message === 'worker-failed') return generateOnMainThread(cell, inputs);
    throw error;
  });
}

/**
 * Generates a scenario without keeping it: for runs of many markets (a playbook scan), which would otherwise push the
 * page's own charts out of the cache.
 */
export function generateScenarioOnce(cell: ExampleCell, inputs: ScenarioInputs): Promise<ScenarioBundle> {
  return generate(cell, inputs);
}

/** Generates (or returns the cached) scenario for one example cell. */
export function requestScenario(cell: ExampleCell, inputs: ScenarioInputs): Promise<ScenarioBundle> {
  const cacheKey = exampleKey(cell);
  const hit = cache.get(cacheKey);
  if (hit) {
    cache.delete(cacheKey);
    cache.set(cacheKey, hit);
    return hit;
  }
  const promise = generate(cell, inputs);
  promise.catch((error: unknown) => {
    cache.delete(cacheKey);
    setStatus({ error: error instanceof Error ? error.message : String(error) });
  });
  cache.set(cacheKey, promise);
  while (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return promise;
}
