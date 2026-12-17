/**
 * The latest scan of each version, kept per profile in the key-value table so the playbook page shows it without
 * scanning again. A stored value that does not read as a scan is ignored.
 */

import { getRepositories } from '@/db/client';
import type { ProfileId } from '@/engines/core';
import type { ScanSummary } from '@/engines/playbook/types';
import { appEvents } from '@/lib/event-bus';
import { compositeId } from '@/lib/ids';

export const scanKey = (profileId: ProfileId, versionId: string) =>
  compositeId(profileId, `playbook.scan.${versionId}`);

export function readScan(value: unknown): ScanSummary | null {
  if (typeof value !== 'object' || value === null) return null;
  const summary = value as Partial<ScanSummary>;
  return Array.isArray(summary.occurrences) &&
    Array.isArray(summary.misses) &&
    typeof summary.markets === 'number' &&
    typeof summary.scannedAt === 'number' &&
    typeof summary.stats === 'object' &&
    typeof summary.baseline === 'object'
    ? (summary as ScanSummary)
    : null;
}

export async function loadScan(profileId: ProfileId, versionId: string): Promise<ScanSummary | null> {
  return readScan(await getRepositories().settings.get(scanKey(profileId, versionId)));
}

export async function saveScan(profileId: ProfileId, summary: ScanSummary): Promise<void> {
  if (!summary.versionId) return;
  await getRepositories().settings.set(scanKey(profileId, summary.versionId), summary);
  appEvents.emit('progress.dirty', { reason: 'playbook-scan' });
}
