/**
 * User drawings on charts. Pure data: the chart engine renders them, the database stores them.
 */

import type { ChartPoint } from './annotations';
import type { DrawingId } from './ids';
import type { TimeframeId } from './timeframes';

export const DRAWING_TOOLS = [
  'horizontal-line',
  'horizontal-ray',
  'trendline',
  'rectangle',
  'fib-retracement',
  'text',
  'measure',
  'long-position',
  'short-position',
] as const;
export type DrawingTool = (typeof DRAWING_TOOLS)[number];

/** Number of anchor points each tool needs. */
export const DRAWING_TOOL_POINTS: Record<DrawingTool, number> = {
  'horizontal-line': 1,
  'horizontal-ray': 1,
  trendline: 2,
  rectangle: 2,
  'fib-retracement': 2,
  text: 1,
  measure: 2,
  'long-position': 3,
  'short-position': 3,
};

export type LineStyleName = 'solid' | 'dashed' | 'dotted';

export interface DrawingStyle {
  /** CSS colour or design-token name. */
  color: string;
  lineWidth: 1 | 2 | 3 | 4;
  lineStyle: LineStyleName;
  fillOpacity: number;
  showLabel: boolean;
  fontSize: number;
}

export interface DrawingObject {
  id: DrawingId;
  tool: DrawingTool;
  points: ChartPoint[];
  style: DrawingStyle;
  text: string | null;
  locked: boolean;
  /** Timeframes the drawing shows on; all when null. */
  visibleTimeframes: TimeframeId[] | null;
  zIndex: number;
}
