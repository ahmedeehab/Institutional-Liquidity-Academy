/**
 * The shared scenario client (src/workers/scenario-client.ts): without Web Workers (as in Node) it reports the
 * fallback and generates on the main thread; the same cell is generated once and served from the cache.
 */

import { describe, expect, it } from 'vitest';
import { onScenarioWorkerStatus, requestScenario, type ScenarioWorkerStatus } from '@/workers/scenario-client';
import { conceptBundle, scenarioInputs } from '../helpers/library';

describe('scenario client', () => {
  it('falls back to the main thread, says so, and caches by example cell', async () => {
    const statuses: ScenarioWorkerStatus[] = [];
    const stop = onScenarioWorkerStatus((status) => statuses.push(status));
    const cell = {
      recipe: conceptBundle('liquidity-sweeps').recipe,
      condition: 'sideways' as const,
      archetype: 'clean' as const,
      seed: 7,
    };
    const first = requestScenario(cell, scenarioInputs);
    const again = requestScenario({ ...cell }, scenarioInputs);
    expect(again).toBe(first);
    const bundle = await first;
    expect(bundle.groundTruth.annotations.length).toBeGreaterThan(0);
    expect(statuses.at(-1)).toMatchObject({ ready: false, fallback: true });
    stop();
  });
});
