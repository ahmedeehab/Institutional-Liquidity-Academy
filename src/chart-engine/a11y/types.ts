/**
 * Text alternatives for canvas charts, generated from the annotation graph.
 */

import type { Annotation, IanaTimeZone, TimeRange } from '@/engines/core';

export interface ChartDescription {
  /** One-sentence overview, e.g. "Price swept the Asia low and delivered to the previous day high." */
  summary: string;
  /** Ordered events in plain language, with display-time stamps. */
  events: string[];
  range: TimeRange;
}

export interface Describer {
  describe(annotations: Annotation[], range: TimeRange, timeZone: IanaTimeZone): ChartDescription;
}
