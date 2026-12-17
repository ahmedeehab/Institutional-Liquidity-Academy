/**
 * Chart annotation placement. Lightweight Charts converts whole bar indexes only; an annotation time
 * inside a bar must still land between its neighbours, not at the left edge of the pane.
 */

import { describe, expect, it } from 'vitest';
import { coordinateAt } from '@/chart-engine/primitives/annotation-layer';

// Behaves like ITimeScaleApi.logicalToCoordinate: 10 px per bar, and 0 for a fractional index.
const convert = (logical: number) => (Number.isInteger(logical) ? 100 + logical * 10 : 0);

describe('annotation layer coordinates', () => {
  it('uses the chart coordinate for a whole bar index', () => {
    expect(coordinateAt(5, convert)).toBe(150);
    expect(coordinateAt(-2, convert)).toBe(80);
  });

  it('interpolates inside a bar instead of falling back to the pane edge', () => {
    expect(coordinateAt(267.5, convert)).toBeCloseTo(2775);
    expect(coordinateAt(205.25, convert)).toBeCloseTo(2152.5);
    expect(coordinateAt(-0.5, convert)).toBeCloseTo(95);
  });

  it('returns null when the chart has no coordinate for the bar', () => {
    expect(coordinateAt(3.5, () => null)).toBeNull();
  });
});
