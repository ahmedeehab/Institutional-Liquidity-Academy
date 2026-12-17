/**
 * Chart drawings and saved workspaces.
 */

import type { DataSourceRef, DrawingObject, OverlayLayerId, TimeframeId, WorkspaceId } from '@/engines/core';
import type { ChartLayout } from './profile';
import type { ProfileScoped } from './base';

/** contextKey = data source + instrument, e.g. "dataset:<id>:EURUSD" or "scenario:<recipe>:<seed>". */
export interface DrawingRecord extends ProfileScoped, DrawingObject {
  contextKey: string;
}

export interface WorkspacePaneSpec {
  id: string;
  timeframe: TimeframeId;
  overlays: OverlayLayerId[];
}

export interface WorkspaceRecord extends ProfileScoped {
  id: WorkspaceId;
  name: string;
  layout: ChartLayout;
  panes: WorkspacePaneSpec[];
  source: DataSourceRef | null;
  sync: { crosshair: boolean; visibleRange: boolean; cursor: boolean };
}
