/**
 * Synchronization across panes of a multi-timeframe workspace.
 */

import type { Price, UtcMs } from '@/engines/core';
import type { ChartController } from '../core/types';

export interface SyncOptions {
  crosshair: boolean;
  /** Visible ranges are mapped by time, because bar indexes differ per timeframe. */
  visibleRange: boolean;
  cursor: boolean;
}

export interface SyncGroup {
  id: string;
  members: { paneId: string; controller: ChartController }[];
  options: SyncOptions;
}

export interface SyncController {
  join(group: string, paneId: string, controller: ChartController): void;
  leave(group: string, paneId: string): void;
  setOptions(group: string, options: Partial<SyncOptions>): void;
  broadcastCrosshair(group: string, from: string, time: UtcMs | null, price: Price | null): void;
}
