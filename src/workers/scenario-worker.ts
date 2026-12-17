/// <reference lib="webworker" />
/**
 * Generates example scenarios off the main thread. Typed-array columns are transferred back, not copied.
 */

import { exampleRequest, type ExampleCell, type ScenarioInputs } from '@/engines/scenario/examples';
import { generateScenario } from '@/engines/scenario/generate';
import type { ScenarioBundle } from '@/engines/scenario';

export interface WorkerRequest {
  id: number;
  cell: ExampleCell;
  inputs: ScenarioInputs;
}

export type WorkerResponse =
  { id: number; ok: true; bundle: ScenarioBundle } | { id: number; ok: false; message: string };

function transferables(bundle: ScenarioBundle): ArrayBuffer[] {
  const buffers: ArrayBuffer[] = [];
  const collect = (bars: ScenarioBundle['bars']) => {
    for (const columns of Object.values(bars)) {
      if (!columns) continue;
      for (const key of ['t', 'o', 'h', 'l', 'c', 'v'] as const) buffers.push(columns[key].buffer as ArrayBuffer);
    }
  };
  collect(bundle.bars);
  if (bundle.correlated) collect(bundle.correlated.bars);
  return [...new Set(buffers)];
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, cell, inputs } = event.data;
  try {
    const result = generateScenario(exampleRequest(cell, inputs));
    const response: WorkerResponse = result.ok
      ? { id, ok: true, bundle: result.value }
      : { id, ok: false, message: result.error.message };
    (self as unknown as Worker).postMessage(response, response.ok ? transferables(response.bundle) : []);
  } catch (error) {
    (self as unknown as Worker).postMessage({
      id,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    } satisfies WorkerResponse);
  }
};
