/**
 * Schema versions (Blueprint §7, Migrations). One entry per version, never edited once released:
 * tables are added and data is transformed in tested upgrade functions, never dropped.
 *
 * To add version 2: copy the stores of version 1, add or change tables, add an `upgrade` if data
 * needs transforming, and add a test that opens a version 1 database and upgrades it.
 */

import type { Transaction } from 'dexie';
import { STORES_V1, STORES_V2, STORES_V3, STORES_V4 } from '../stores';

export interface SchemaVersion {
  version: number;
  stores: Record<string, string | null>;
  /** Transforms existing data when upgrading to this version. Runs inside the upgrade transaction. */
  upgrade?: (transaction: Transaction) => Promise<void>;
  /** One line for the migration log in the `meta` table. */
  description: string;
}

export const SCHEMA_VERSIONS: SchemaVersion[] = [
  {
    version: 1,
    stores: STORES_V1,
    description: 'Initial schema: 28 tables',
  },
  {
    // A new table only: existing data needs no transforming.
    version: 2,
    stores: STORES_V2,
    description: 'Learning Lab runs: 29 tables',
  },
  {
    // A new table only: streaks before it are read from the progress events.
    version: 3,
    stores: STORES_V3,
    description: 'Daily activity: 30 tables',
  },
  {
    // New tables only: no artifact exists before this version.
    version: 4,
    stores: STORES_V4,
    description: 'Artifacts, their revisions and the export log: 33 tables',
  },
];

export const LATEST_SCHEMA_VERSION = Math.max(...SCHEMA_VERSIONS.map((entry) => entry.version));
