/** The profile's imported market data (importing is in `import.ts`, loaded with the import form). */

import { getRepositories } from '@/db/client';
import type { DatasetRecord } from '@/db/records';
import type { ProfileId } from '@/engines/core';

export function listDatasets(profileId: ProfileId): Promise<DatasetRecord[]> {
  return getRepositories().datasets.list(profileId);
}

export function deleteDataset(id: string): Promise<void> {
  return getRepositories().datasets.remove(id);
}
