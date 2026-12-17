/**
 * Interaction modes and drawing tools.
 */

import type { ChartPoint, DrawingObject, DrawingStyle, DrawingTool } from '@/engines/core';

export const INTERACTION_MODES = ['navigate', 'draw', 'select', 'measure', 'order'] as const;
export type InteractionMode = (typeof INTERACTION_MODES)[number];

export type SnapMode = 'off' | 'ohlc' | 'close';

/** A drawing in progress: points are added by click (desktop) or tap with a loupe (touch). */
export interface DrawingSession {
  tool: DrawingTool;
  points: ChartPoint[];
  requiredPoints: number;
  style: DrawingStyle;
  snap: SnapMode;
}

export interface DrawingChange {
  type: 'created' | 'updated' | 'deleted';
  drawing: DrawingObject;
}

export interface DrawingController {
  start(tool: DrawingTool, style: DrawingStyle): void;
  cancel(): void;
  select(id: string | null): void;
  deleteSelected(): void;
  setSnap(mode: SnapMode): void;
  load(drawings: DrawingObject[]): void;
  onChange(handler: (change: DrawingChange) => void): () => void;
}
