/**
 * Overlay layers: groups of primitives with visibility, z-order and level of detail.
 */

import type { Annotation, OverlayLayerId, TimeframeId, UtcMs } from '@/engines/core';

export interface LayerConfig {
  id: OverlayLayerId;
  visible: boolean;
  opacity: number;
  zIndex: number;
  /** Hide minor items when more bars than this are visible. */
  minorItemsMaxVisibleBars: number | null;
  /** Timeframes the layer shows on; all when null. */
  timeframes: TimeframeId[] | null;
}

export type LevelOfDetail = 'full' | 'reduced' | 'minimal';

export interface LayerState {
  config: LayerConfig;
  itemCount: number;
  visibleCount: number;
  lod: LevelOfDetail;
}

export interface LayerRegistry {
  configure(config: LayerConfig): void;
  setVisible(id: OverlayLayerId, visible: boolean): void;
  /** Diffs against the current items and reattaches only what changed. */
  setAnnotations(id: OverlayLayerId, annotations: Annotation[]): void;
  /** Hides annotations whose `confirmedAt` is after the cursor (no look-ahead). */
  setCursor(cursor: UtcMs | null): void;
  setVisibleBarCount(count: number): void;
  state(): LayerState[];
  clear(): void;
}
