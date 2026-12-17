/**
 * Data feeds: where a chart gets its bars. Scenario and dataset feeds in v1; a live feed later.
 */

import type { Bar, BarColumns, DataSourceRef, InstrumentSpec, TimeRange, TimeframeId, UtcMs } from '@/engines/core';
import type { Unsubscribe } from '../core/types';

export interface FeedDescriptor {
  source: DataSourceRef;
  instrument: InstrumentSpec;
  timeframes: TimeframeId[];
  range: TimeRange;
}

export interface BarWindowRequest {
  timeframe: TimeframeId;
  range: TimeRange;
  /** Extra bars to load on each side of the visible window. */
  marginBars: number;
}

export type FeedEvent =
  | { type: 'bar'; timeframe: TimeframeId; bar: Bar; complete: boolean }
  | { type: 'reset'; timeframe: TimeframeId }
  | { type: 'end' };

export interface DataFeed {
  describe(): Promise<FeedDescriptor>;
  getBars(request: BarWindowRequest): Promise<BarColumns>;
  /** Live and replay feeds push bars; static feeds never call the handler. */
  subscribe(handler: (event: FeedEvent) => void): Unsubscribe;
  /** Time of the last bar the feed will reveal (replay cursor), or null for all data. */
  revealedUntil(): UtcMs | null;
}
