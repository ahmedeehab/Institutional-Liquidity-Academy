/**
 * User-imported market data, stored as columnar chunks (Blueprint §7).
 */

import type { DatasetId, HexHash, IanaTimeZone, InstrumentSymbol, TimeRange, TimeframeId, UtcMs } from '@/engines/core';
import type { ProfileScoped } from './base';

export interface DatasetRecord extends ProfileScoped {
  id: DatasetId;
  name: string;
  instrument: InstrumentSymbol;
  source: 'csv' | 'bundled';
  mappingId: string | null;
  baseTimeframe: TimeframeId;
  timeZone: IanaTimeZone;
  rowCount: number;
  range: TimeRange;
  chunkCount: number;
  checksum: HexHash;
  /** Licence note for bundled data; null for the user's own imports. */
  licence: string | null;
  importedAt: UtcMs;
}

/** id = "datasetId:index"; each column is a Float64Array buffer. */
export interface DatasetChunkRecord {
  id: string;
  datasetId: DatasetId;
  index: number;
  start: UtcMs;
  end: UtcMs;
  length: number;
  t: ArrayBuffer;
  o: ArrayBuffer;
  h: ArrayBuffer;
  l: ArrayBuffer;
  c: ArrayBuffer;
  v: ArrayBuffer;
}
